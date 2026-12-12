// The canonical browser SDK registers only its synchronous primary-session
// storage here. MFA handoffs fail closed for other storage configurations.
const publications = new WeakMap();

export function accountSessionChanged() {
  return Object.assign(new Error('account_session_changed'), {code:'account_session_changed'});
}

export function sessionOwner(session) {
  try {
    if (typeof session?.user?.id !== 'string' || !session.user.id
      || typeof session.access_token !== 'string') return null;
    const part = session.access_token.split('.')[1];
    if (!part) return null;
    const normal = part.replace(/-/g,'+').replace(/_/g,'/');
    const bytes = Uint8Array.from(atob(normal.padEnd(Math.ceil(normal.length/4)*4,'=')), c=>c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    // Identity comparison only. Auth.getUser independently verifies the token.
    if (claims.sub !== session.user.id || typeof claims.session_id !== 'string' || !claims.session_id) return null;
    return {actorId:session.user.id, sessionId:claims.session_id};
  } catch { return null; }
}

const sameOwner = (a,b) => a && b && a.actorId === b.actorId && a.sessionId === b.sessionId;

export function createAuthPublicationStorage(storageKey, rawStorage, locks) {
  const guards = new Map();
  const supported = typeof locks?.request === 'function';
  const read = () => {
    const value = rawStorage.getItem(storageKey);
    if (value === null) return null;
    if (typeof value !== 'string') throw accountSessionChanged();
    return JSON.parse(value);
  };
  const permitted = guard => {
    try { return guard.isCurrent() === true && sameOwner(sessionOwner(read()), guard.owner); }
    catch { return false; }
  };
  const coordinate = work => supported
    ? locks.request('haiedu:auth-session:' + storageKey, {mode:'exclusive'}, work)
    : work();
  const storage = {
    getItem: key => rawStorage.getItem(key),
    setItem(key, value) {
      if (key !== storageKey) return rawStorage.setItem(key,value);
      return coordinate(() => {
        const candidate = JSON.parse(value);
        const guard = guards.get(candidate?.access_token);
        // This test and the actual synchronous write execute inside the same
        // short cross-tab lock. No network or subscriber runs while it is held.
        if (guard && (!permitted(guard) || !sameOwner(sessionOwner(candidate),guard.owner))) throw accountSessionChanged();
        return rawStorage.setItem(key,value);
      });
    },
    removeItem(key) {
      return key === storageKey ? coordinate(()=>rawStorage.removeItem(key)) : rawStorage.removeItem(key);
    },
  };
  const metadata = {read, guards, permitted, supported, coordinate};
  return Object.freeze({storage, supported, attach(auth) {publications.set(auth,metadata);}});
}

// Called by the version-pinned SDK transform before broadcast and immediately
// before every subscriber, including the SDK's own Realtime listener.
export function canPublishAuthEvent(auth, event, session) {
  const metadata = publications.get(auth);
  if (!metadata) return true;
  try {
    const stored = metadata.read();
    if (!session) return stored === null;
    if (!stored || stored.access_token !== session.access_token) return false;
    const guard = metadata.guards.get(session.access_token);
    return !guard || metadata.permitted(guard);
  } catch { return false; }
}

export function supportsMfaSessionHandoff(auth) {
  return publications.get(auth)?.supported === true;
}

export async function assertMfaSessionHandoff(auth, sourceSession, isCurrent) {
  const metadata=publications.get(auth);
  if (!metadata?.supported) throw Object.assign(new Error('mfa_session_handoff_unavailable'),{code:'mfa_session_handoff_unavailable'});
  const guard={owner:sessionOwner(sourceSession),isCurrent};
  if (!guard.owner || typeof isCurrent !== 'function') throw accountSessionChanged();
  // Exercise coordination before starting any MFA mutation, not only when its
  // resulting session is ready to adopt.
  await metadata.coordinate(()=>{if(!metadata.permitted(guard)) throw accountSessionChanged();});
}

export async function publishMfaSession(auth, candidate, {sourceSession,isCurrent}) {
  const metadata = publications.get(auth);
  if (!metadata?.supported) throw Object.assign(new Error('mfa_session_handoff_unavailable'),{code:'mfa_session_handoff_unavailable'});
  const owner = sessionOwner(sourceSession);
  if (typeof isCurrent !== 'function' || !owner || !sameOwner(owner,sessionOwner(candidate))
    || typeof candidate.refresh_token !== 'string' || !candidate.refresh_token) throw accountSessionChanged();
  const guard = {owner,isCurrent};
  if (!metadata.permitted(guard)) throw accountSessionChanged();
  // Never let setSession turn an expired MFA result into an implicit refresh.
  try {
    const part=candidate.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    const claims=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'=')));
    if (!Number.isFinite(claims.exp) || claims.exp <= Date.now()/1000) throw accountSessionChanged();
  } catch { throw accountSessionChanged(); }
  if (metadata.guards.has(candidate.access_token)) throw accountSessionChanged();
  metadata.guards.set(candidate.access_token,guard);
  try {
    const result=await auth.setSession({access_token:candidate.access_token,refresh_token:candidate.refresh_token});
    if (!metadata.permitted(guard)) throw accountSessionChanged();
    if (result?.error) throw result.error;
    if (!sameOwner(owner,sessionOwner(result?.data?.session))) throw accountSessionChanged();
    return result.data.session;
  } finally {
    metadata.guards.delete(candidate.access_token);
  }
}

function primaryStorage() {
  try {
    const storage=globalThis.localStorage;
    if (storage) {
      const probe='haiedu:auth-storage-probe:'+crypto.randomUUID();
      storage.setItem(probe,'1');storage.removeItem(probe);
      return {storage,persistent:true};
    }
  } catch { /* Match Auth's existing memory fallback when storage is unavailable. */ }
  const values=new Map();
  return {storage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value);},removeItem:key=>{values.delete(key);}},persistent:false};
}

export function configureAuthSessionPublication(url, authOptions={}) {
  if (authOptions.persistSession === false || authOptions.storage || authOptions.userStorage) {
    return {authOptions,attach() {}};
  }
  const storageKey=authOptions.storageKey ?? 'sb-'+new URL(url).hostname.split('.')[0]+'-auth-token';
  const primary=primaryStorage();
  const adapter=createAuthPublicationStorage(storageKey,primary.storage,primary.persistent ? globalThis.navigator?.locks : undefined);
  return {authOptions:{...authOptions,storage:adapter.storage,storageKey},attach:adapter.attach};
}
