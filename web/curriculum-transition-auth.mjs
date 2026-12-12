// Presentation gate only. The transition API independently rechecks live Auth,
// role, MFA and transaction authority. This module never changes an Auth session.
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  && value !== '00000000-0000-0000-0000-000000000000';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const sessionIdentity = session => uuid(session?.user?.id) && typeof session.access_token === 'string'
  && session.access_token.length > 0 ? { actorId: session.user.id, token: session.access_token } : null;

function verifiedClaims(token, actorId, now) {
  // Parsing happens only after Auth.getUser has verified this exact token.
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts.every(Boolean)) return null;
    const part = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')), char => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return object(claims) && claims.sub === actorId && uuid(claims.session_id)
      && ['aal1', 'aal2'].includes(claims.aal) && Number.isFinite(claims.exp)
      && claims.exp > now() / 1000 ? claims : null;
  } catch { return null; }
}

export function createTransitionAuthority({ client, createClient, url, key, onState, now = Date.now } = {}) {
  let destroyed = false, revision = 0, epoch = 0, owner = null, observedToken = null;
  let state = Object.freeze({ status: 'loading', epoch });
  let queued = false, subscription, subscriptionReady = false;
  const listeners = new Set();
  if (typeof onState === 'function') listeners.add(onState);
  const publish = (status, role) => {
    if (destroyed) return;
    state = Object.freeze({ status, epoch, ...(owner ? { actorId: owner } : {}), ...(role ? { role } : {}) });
    for (const callback of listeners) { try { callback(state); } catch { /* An observer cannot grant authority. */ } }
  };
  const observe = (session, explicitSignOut = false) => {
    const identity = explicitSignOut ? null : sessionIdentity(session);
    if ((identity?.actorId ?? null) !== owner || explicitSignOut) epoch += 1;
    owner = identity?.actorId ?? null;
    observedToken = identity?.token ?? null;
    return identity;
  };
  const current = (mine, identity) => !destroyed && mine === revision
    && identity.actorId === owner && identity.token === observedToken;
  const scheduleRead = () => {
    if (destroyed || queued) return;
    queued = true;
    // Do not await Auth calls from inside an onAuthStateChange callback.
    queueMicrotask(() => { queued = false; if (!destroyed) void read(); });
  };

  async function read() {
    if (destroyed) return null;
    if (!subscriptionReady) { publish('unavailable'); return null; }
    const mine = ++revision;
    try {
      const sessionResult = await client.auth.getSession();
      if (destroyed || mine !== revision) return null;
      if (sessionResult.error) { publish('unavailable'); return null; }
      const identity = observe(sessionResult.data?.session);
      if (!identity) { publish('signed_out'); return null; }
      publish('loading');
      const verified = await client.auth.getUser(identity.token);
      if (!current(mine, identity)) return null;
      if (verified.error || verified.data?.user?.id !== identity.actorId) { publish('forbidden'); return null; }
      const claims = verifiedClaims(identity.token, identity.actorId, now);
      if (!claims) { publish('forbidden'); return null; }
      if (typeof createClient !== 'function' || !url || !key) { publish('unavailable'); return null; }
      // The injected lightweight PostgREST factory creates no Auth or Realtime
      // client, reporter, storage or lifecycle listeners. Its RLS read cannot
      // borrow a later mutable shared-client account.
      const reader = createClient(url, key, {
        accessToken: async () => identity.token,
      });
      const profileResult = await reader.from('profiles').select('id,role,account_status').eq('id', identity.actorId).maybeSingle();
      if (!current(mine, identity)) return null;
      // Check the shared account again after all asynchronous entry reads.
      const latest = await client.auth.getSession();
      if (!current(mine, identity)) return null;
      const latestIdentity = sessionIdentity(latest.data?.session);
      if (latest.error || !latestIdentity) {
        observe(null); publish(latest.error ? 'unavailable' : 'signed_out'); return null;
      }
      if (latestIdentity.actorId !== identity.actorId || latestIdentity.token !== identity.token) {
        observe(latest.data.session); publish('loading'); scheduleRead(); return null;
      }
      const profile = profileResult.data;
      if (profileResult.error) { publish('unavailable'); return null; }
      if (claims.exp <= now() / 1000) { publish('forbidden'); return null; }
      if (profile?.id !== identity.actorId || profile.account_status !== 'active'
        || !['admin', 'content_admin'].includes(profile.role)) { publish('forbidden'); return null; }
      if (claims.aal !== 'aal2') { publish('mfa_required', profile.role); return null; }
      publish('ready', profile.role);
      return Object.freeze({ actorId: identity.actorId, token: identity.token, role: profile.role, epoch });
    } catch {
      if (!destroyed && mine === revision) publish('unavailable');
      return null;
    }
  }

  try {
    const candidate = client.auth.onAuthStateChange((event, session) => {
      if (destroyed || !subscriptionReady) return;
      revision += 1;
      observe(session, event === 'SIGNED_OUT');
      publish(owner ? 'loading' : 'signed_out');
      if (owner) scheduleRead();
    })?.data?.subscription;
    if (typeof candidate?.unsubscribe !== 'function') throw Error('auth_subscription_required');
    subscription = candidate;
    subscriptionReady = true;
  } catch { publish('unavailable'); }

  return Object.freeze({
    read,
    async verify() { await read(); },
    subscribe(callback) {
      if (typeof callback !== 'function' || destroyed) return () => {};
      listeners.add(callback); callback(state);
      return () => listeners.delete(callback);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true; subscriptionReady = false; revision += 1;
      owner = null; observedToken = null;
      subscription?.unsubscribe(); listeners.clear();
    },
  });
}
