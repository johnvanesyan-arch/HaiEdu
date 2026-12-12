// Browser-only dependency boundary. The exact SDK and transitive dependencies
// come from package-lock.json; all roles load the same generated local module.
import {createClient as createSdkClient} from '@supabase/supabase-js';
import {PostgrestClient} from '@supabase/postgrest-js';
import {AuthClient} from '@supabase/auth-js';
import {installClientFailureReporter} from './client-failure-reporter.mjs';
import {configureAuthSessionPublication,supportsMfaSessionHandoff,assertMfaSessionHandoff,publishMfaSession,accountSessionChanged,sessionOwner} from './auth-session-publication.mjs';
const mfaConfigurations=new WeakMap();
export {sessionOwner as accountSessionIdentity};
export function createClient(url, key, options) {
  const publication=typeof options?.accessToken === 'function' ? null : configureAuthSessionPublication(url,options?.auth);
  const client = createSdkClient(url, key, publication ? {...options,auth:publication.authOptions} : options);
  if (publication) {
    publication.attach(client.auth);
    mfaConfigurations.set(client,{url,key,headers:options?.global?.headers,fetch:options?.global?.fetch});
  }
  // Custom-token readers have no Auth client/session to observe. Retaining a
  // reporter would also retain their captured token after the read completes.
  if (typeof options?.accessToken !== 'function') installClientFailureReporter(client, url, key);
  return client;
}

// An MFA request keeps its original JWT even when the shared account changes.
// Only the guarded handoff may adopt the resulting session in primary storage.
export async function createAccountMfaScope(client, session, {isCurrent}={}) {
  const config=mfaConfigurations.get(client);
  if (!config || !supportsMfaSessionHandoff(client.auth)) {
    throw Object.assign(new Error('mfa_session_handoff_unavailable'),{code:'mfa_session_handoff_unavailable'});
  }
  const snapshot=Object.freeze({access_token:session?.access_token,refresh_token:session?.refresh_token,user:{id:session?.user?.id}});
  if (!sessionOwner(snapshot) || typeof snapshot.refresh_token !== 'string' || !snapshot.refresh_token
    || typeof isCurrent !== 'function') throw accountSessionChanged();
  let disposed=false;
  let verificationAttempted=false;
  const createdFactors=new Set();
  const check=()=>{if(disposed || isCurrent() !== true) throw accountSessionChanged();};
  check();
  await assertMfaSessionHandoff(client.auth,snapshot,isCurrent);
  check();
  const base=new URL(config.url);base.pathname=base.pathname.replace(/\/+$/,'')+'/';
  const auth=new AuthClient({url:new URL('auth/v1',base).href,
    headers:{...config.headers,apikey:config.key,Authorization:'Bearer '+snapshot.access_token},
    ...(config.fetch ? {fetch:config.fetch} : {}),
    storageKey:'haiedu:mfa:'+crypto.randomUUID(),persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,debug:false});
  const dispose=()=>{if(!disposed){disposed=true;void auth.dispose().catch(()=>{});}};
  const result=async pending=>{
    const response=await pending;check();
    if(response?.error) throw response.error;
    return response?.data;
  };
  const currentUser=async()=>{
    check();const data=await result(auth.getUser(snapshot.access_token));
    if(data?.user?.id !== snapshot.user.id) throw accountSessionChanged();
    return data.user;
  };
  try {
    // getUser(jwt) intentionally bypasses SDK initialization. Finish the
    // isolated client's setup first so later disposal cannot race a newly
    // installed visibility listener.
    const initialized=await auth.initialize();
    check();if(initialized?.error)throw initialized.error;
    await currentUser();check();
  }
  catch(error){dispose();throw error;}
  const publish=async candidate=>{
    check();
    const adopted=await publishMfaSession(client.auth,candidate,{sourceSession:snapshot,isCurrent:()=>!disposed && isCurrent()===true});
    check();return adopted;
  };
  return Object.freeze({
    async profile() {
      check();
      const reader=createReadOnlyClient(config.url,config.key,{accessToken:async()=>{check();return snapshot.access_token;}});
      const response=await reader.from('profiles').select('id,role,account_status').eq('id',snapshot.user.id).maybeSingle();
      check();if(response.error) throw response.error;return response.data;
    },
    async state() {
      check();
      const [aal,user]=await Promise.all([result(auth.mfa.getAuthenticatorAssuranceLevel(snapshot.access_token)),currentUser()]);
      check();
      const verified=(user?.factors || []).filter(f=>f.status==='verified');
      return {aal,factors:{totp:verified.filter(f=>f.factor_type==='totp'),phone:verified.filter(f=>f.factor_type==='phone')}};
    },
    async enroll(options) {
      check();const enrolled=await result(auth.mfa.enroll(options));
      if(typeof enrolled?.id==='string')createdFactors.add(enrolled.id);
      return enrolled;
    },
    async verify({factorId,code}) {
      verificationAttempted=true;
      check();const challenge=await result(auth.mfa.challenge({factorId}));
      check();const verified=await result(auth.mfa.verify({factorId,challengeId:challenge.id,code}));
      // A successful transport alone must not open the admin workspace.
      try {
        const part=verified.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
        if(JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'='))).aal !== 'aal2') throw Error();
      } catch {throw Object.assign(new Error('invalid_response'),{code:'invalid_response'});}
      check();return await publish(verified);
    },
    async remove(factorId) {
      check();await result(auth.mfa.unenroll({factorId}));
      check();const refreshed=await result(auth.refreshSession({refresh_token:snapshot.refresh_token}));
      check();await publish(refreshed?.session);
    },
    async cancelEnrollment(factorId) {
      check();
      if(verificationAttempted || !createdFactors.has(factorId)) throw accountSessionChanged();
      const user=await currentUser();
      const pending=user.factors?.find(f=>f.id===factorId);
      if(!pending){createdFactors.delete(factorId);return;}
      if(pending.status!=='unverified') throw accountSessionChanged();
      check();
      await result(auth.mfa.unenroll({factorId}));
      createdFactors.delete(factorId);
    },
    dispose,
  });
}

// Short-lived authenticated reads must not allocate a full SDK client: its
// Realtime socket installs page listeners even when Auth persistence is off.
// This is the same pinned PostgREST dependency already used by the SDK.
export function createReadOnlyClient(url, key, {accessToken} = {}) {
  const base = new URL(url);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password
    || base.search || base.hash || typeof key !== 'string' || !key
    || typeof accessToken !== 'function') throw Error('read_client_configuration_invalid');
  base.pathname = base.pathname.replace(/\/+$/, '') + '/';
  return new PostgrestClient(new URL('rest/v1', base).href, {
    schema: 'public',
    headers: {apikey: key},
    fetch: async (input, init) => {
      if (!['GET', 'HEAD'].includes(String(init?.method ?? 'GET').toUpperCase())) throw Error('read_client_method_invalid');
      const token = await accessToken();
      if (typeof token !== 'string' || !token) throw Error('read_client_identity_required');
      const headers = new Headers(init?.headers);
      headers.set('apikey', key);headers.set('Authorization', 'Bearer ' + token);
      return fetch(input, {...init, headers, cache: 'no-store', credentials: 'omit', redirect: 'error'});
    },
  });
}
