// Explicit synthetic browser provider. This is not Auth/SQL/provider evidence.
export const transitionId = n => `78000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const transitionPlan = (programme = 0, direction = 'forward') => ({
  subjectProgramId: transitionId(100 + programme),
  fromReleaseId: transitionId(200 + programme * 2),
  toReleaseId: transitionId(201 + programme * 2),
  unitIds: [transitionId(300 + programme)], direction, targetStatus: 'pilot',
  plannedGrants: [{studentId: transitionId(400 + programme), enrollmentId: transitionId(500 + programme),
    unitId: transitionId(300 + programme), versionId: transitionId(600 + programme),
    fingerprint: 'a'.repeat(64), sourceSessionId: transitionId(700 + programme)}],
});
export const firstActivationPlan = (programme = 0) => ({...transitionPlan(programme),
  fromReleaseId: null, direction: 'first_activation', plannedGrants: []});
export const promotionPlan = (programme = 0) => { const plan=transitionPlan(programme); return {...plan,
  toReleaseId: plan.fromReleaseId, direction: 'promotion', targetStatus: 'production', plannedGrants: []}; };

// Serialized into an isolated native browser. All state is fictional and local.
export function installTransitionBrowserFixture(seed = {}) {
  const id = n => `78000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const listeners = new Set(), calls = [], reads = [], pending = [], pendingAuth = [], pendingMetadata = [], queues = {preview: [], commit: []};
  const receipts = new Map(), storageWrites = [], sdkOptions = [], reports = [], collectorAttempts = [];
  let user = seed.signedOut ? null : {id: seed.actorId || id(1)},
    role = seed.role || 'admin', status = seed.accountStatus || 'active', aal = seed.aal || 'aal2';
  let generation = 1, tokenSerial = 1;
  let holdUser = Boolean(seed.holdUserOnce), holdProfile = Boolean(seed.holdProfileOnce), holdMetadata = Boolean(seed.holdMetadataOnce);
  const encode = value => btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  const makeToken = () => user ? 'e30.' + encode({sub: user.id, session_id: id(800 + generation), aal,
    exp: Math.floor(Date.now() / 1000) + 3600, fixtureNonce: tokenSerial}) + '.synthetic-only' : null;
  let bearer = makeToken();
  const currentSession = () => user ? {user: {...user}, access_token: bearer, refresh_token: 'fictional-refresh-' + generation} : null;
  const tokenUser = token => { try { return JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).sub; } catch { return null; } };
  const counts = {activeContexts: 2, historicalLearners: 2, unfinishedWork: 0, plannedGrants: 1};
  const operationCounts = body => body.payload.direction === 'first_activation'
    ? {activeContexts: 0, historicalLearners: 0, unfinishedWork: 0, plannedGrants: 0}
    : body.payload.direction === 'promotion' ? {activeContexts: 2, historicalLearners: 4, unfinishedWork: 3, plannedGrants: 0}
    : {...counts, plannedGrants: body.payload.plannedGrants.length};
  const preview = (body, overrides = {}) => ({version: 'curriculum-transition-v1', action: 'preview', readOnly: true,
    executionAllowed: false, stateSha256: 'b'.repeat(64), historySha256: 'c'.repeat(64),
    counts: operationCounts(body), blockingReasons: [], ready: true, ...overrides});
  const receipt = body => {
    const p = body.payload, scope = Object.fromEntries(Object.entries(p).filter(([key]) =>
      !['plannedGrants', 'requestId', 'reason', 'expectedStateSha256'].includes(key)));
    return {id: id(900), requestId: p.requestId, scope, counts: operationCounts(body),
      beforeStateSha256: p.expectedStateSha256, postStateSha256: 'd'.repeat(64), historySha256: 'c'.repeat(64),
      createdAt: '2026-12-10T10:00:00Z'};
  };
  const failure = (code, httpStatus) => ({data: null, error: Object.assign(new Error('private provider diagnostic canary'),
    {context: new Response(JSON.stringify({error: code, ...(httpStatus === 429 ? {retryAfterSeconds: 5} : {})}),
      {status: httpStatus, headers: httpStatus === 429 ? {'Retry-After': '5'} : {}})})});
  const label = seed.unsafeLabel ? '<img src=x onerror="window.__transitionInjected=true">' : seed.longLabels
    ? 'Շատ երկար անվանումով ուսումնական ծրագիր՝ հստակ տարբերակված բովանդակությամբ '.repeat(3) : 'Փորձնական ծրագիր';
  const metadata = {
    subject_programs: Array.from({length: 4}, (_, n) => ({id: id(100 + n), subject_id: id(1000 + n), grade_id: id(1100 + n), version_label: label + ' ' + (n + 1)})),
    subjects: Array.from({length: 4}, (_, n) => ({id: id(1000 + n), name_hy: 'Առարկա ' + (n + 1), name_en: 'Synthetic subject ' + (n + 1)})),
    grades: Array.from({length: 4}, (_, n) => ({id: id(1100 + n), grade_number: 7 + n, label_hy: (7 + n) + '-րդ դասարան'})),
    curriculum_releases: Array.from({length: 8}, (_, n) => ({id: id(200 + n), subject_program_id: id(100 + Math.floor(n / 2)),
      version_label: 'Տարբերակ ' + (n % 2 + 1), release_key: 'SYN-R' + (n % 2 + 1),
      predecessor_release_id: n % 2 ? id(199 + n) : null, status: n % 2 ? 'draft' : 'pilot'})),
    curriculum_release_units: Array.from({length: 8}, (_, n) => ({curriculum_release_id: id(200 + n), unit_id: id(300 + Math.floor(n / 2)),
      unit_code_snapshot: 'UNIT-' + (Math.floor(n / 2) + 1), title_hy_snapshot: label + ' բաժին', title_en_snapshot: 'Synthetic unit', sequence_order_snapshot: 1})),
    units: Array.from({length: 4}, (_, n) => ({id: id(300 + n), subject_program_id: id(100 + n), code: 'UNIT-' + (n + 1), title_hy: label + ' բաժին'})),
  };
  if (seed.firstActivation) {
    metadata.curriculum_releases = metadata.curriculum_releases.filter(row => row.status === 'draft');
    metadata.curriculum_release_units = metadata.curriculum_release_units.filter(row => Number(row.curriculum_release_id.slice(-12)) % 2 === 1);
  }
  function business(body) {
    if (body.action === 'preview' && seed.promotionBlocker) return {data: preview(body, {
      ready: false, blockingReasons: [seed.promotionBlocker]})};
    if (body.action === 'preview' && seed.firstActivationBlocker) return {data: preview(body, {
      ready: false, blockingReasons: [seed.firstActivationBlocker]})};
    if (body.action === 'preview') return {data: preview(body, seed.blocked ? {
      ready: false, blockingReasons: ['unfinished_work_requires_disposition'], counts: {...counts, unfinishedWork: 1}} : {})};
    const existing = receipts.get(body.payload.requestId);
    if (existing) {
      if (JSON.stringify(existing.payload) !== JSON.stringify(body.payload)) return failure('curriculum_transition_idempotency_conflict', 409);
      return {data: {version: 'curriculum-transition-v1', action: 'commit', receipt: existing.receipt, idempotent: true}};
    }
    const value = receipt(body); receipts.set(body.payload.requestId, {payload: structuredClone(body.payload), receipt: value});
    return {data: {version: 'curriculum-transition-v1', action: 'commit', receipt: value, idempotent: false}};
  }
  async function invoke(name, options) {
    if (name !== 'manage-curriculum-transition') throw Error('Unreviewed synthetic service');
    const body = structuredClone(options.body);
    calls.push({name, body, headers: {...options.headers}});
    const behavior = queues[body.action].shift() || {kind: 'normal'};
    const answer = () => {
      if (behavior.kind === 'error') return failure(behavior.code, behavior.status);
      if (behavior.kind === 'throw') throw Error('private transport diagnostic canary');
      if (behavior.kind === 'malformed') return {data: {version: 'unexpected-private-canary'}};
      if (behavior.kind === 'lost') { business(body); throw Error('private lost-response canary'); }
      if (behavior.kind === 'blocked') return {data: preview(body, {ready: false,
        blockingReasons: ['unfinished_work_requires_disposition'], counts: {...counts, unfinishedWork: 1}})};
      return business(body);
    };
    if (behavior.kind === 'hold') return new Promise((resolve, reject) => pending.push({action: body.action,
      resolve: () => { try { resolve(business(body)); } catch (error) { reject(error); } },
      reject: () => reject(Error('private delayed transport canary'))}));
    return answer();
  }
  const client = {
    auth: {
      getSession: async () => ({data: {session: currentSession()}, error: null}),
      getUser: async token => {
        const actor = tokenUser(token || bearer), value = {data: {user: actor ? {id: actor} : null}, error: actor ? null : Error('unauthorized')};
        if (holdUser) { holdUser = false; return new Promise(resolve => pendingAuth.push(() => resolve(value))); }
        return value;
      },
      onAuthStateChange(callback) { listeners.add(callback); return {data: {subscription: {unsubscribe: () => listeners.delete(callback)}}}; },
      signOut: async () => { fixture.change({signedOut: true}); return {error: null}; },
      stopAutoRefresh() {},
      mfa: {getAuthenticatorAssuranceLevel: async () => ({data: {currentLevel: aal, nextLevel: 'aal2'}, error: null}),
        listFactors: async () => ({data: {totp: [{id: id(850), status: 'verified', factor_type: 'totp', friendly_name: 'Synthetic factor'}]}, error: null})},
    },
    from(table) {
      const filters = [], headers = {}; let start = 0, end = Infinity;
      const filtered = () => {
        if (table === 'profiles') return [{id: filters.find(([k]) => k === 'id')?.[1] || user?.id, role, account_status: status}];
        let rows = metadata[table] || [];
        for (const [key, value] of filters) rows = rows.filter(row => Array.isArray(value) ? value.includes(row[key]) : row[key] === value);
        if (seed.truncatedMetadata && table === 'curriculum_release_units') rows = [];
        return rows;
      };
      const answer = () => {
        if (table !== 'profiles' && seed.metadataThrow) throw Error('private metadata transport canary');
        if (seed.metadataError && table !== 'profiles') return {data: null, count: null, status: seed.metadataStatus ?? 503, error: {message: 'private metadata diagnostic canary'}};
        if (table !== 'profiles' && seed.metadataMalformed) return {data: {privateDiagnostic: 'private metadata shape canary'}, count: null, status: 200, error: null};
        const rows = filtered().map(row => table === 'curriculum_releases' && seed.metadataScopeMismatch ? {...row, subject_program_id: id(99999)} : row);
        return {data: rows.slice(start, Number.isFinite(end) ? end + 1 : undefined),
          count: rows.length + (seed.metadataCountMismatch && table === 'curriculum_release_units' ? 1 : 0), status: 200, error: null};
      };
      const query = {select(columns) { reads.push({table, columns, headers, filters}); return query; },
        eq(key, value) { filters.push([key, value]); return query; }, in(key, value) { filters.push([key, value]); return query; },
        order() { return query; }, range(first, last) { start = first; end = last; return query; }, limit(value) { end = start + value - 1; return query; },
        setHeader(key, value) { headers[key] = value; return query; },
        maybeSingle: async () => {
          const value = answer(), result = {...value, data: value.data?.[0] || null};
          if (table === 'profiles' && holdProfile) { holdProfile = false; return new Promise(resolve => pendingAuth.push(() => resolve(result))); }
          return result;
        },
        then(resolve, reject) {
          const value = answer();
          if (table !== 'profiles' && holdMetadata) {
            holdMetadata = false;
            return new Promise(done => {
              const finish = () => done(value);
              finish.fail = () => done({data: null, count: null, status: 503, error: {message: 'private delayed metadata diagnostic canary'}});
              pendingMetadata.push(finish);
            }).then(resolve, reject);
          }
          return Promise.resolve(value).then(resolve, reject);
        }};
      return query;
    }, functions: {invoke},
  };
  const originalSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function(key, value) { storageWrites.push({key, value}); return originalSetItem.call(this, key, value); };
  const fixture = {
    calls, reads, pending, pendingAuth, pendingMetadata, storageWrites, sdkOptions, reports, collectorAttempts,
    reporting: Boolean(seed.reporting),
    async collect(url, options) {
      if (new URL(url).pathname !== '/functions/v1/record-client-failure' || options.method !== 'POST') throw Error('unexpected_collector_request');
      collectorAttempts.push(true);reports.push(JSON.parse(options.body));
      if (seed.collectorFailure) throw Error('private collector diagnostic canary');
      if (seed.collectorStall) await new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(Error('collector_aborted')), {once: true}));
      return new Response(null, {status: 204});
    },
    change(next = {}) {
      if (next.signedOut) user = null;
      else { user = {id: next.actorId || user?.id || id(1)}; role = next.role || role; status = next.accountStatus || status; aal = next.aal || aal; }
      generation++; bearer = makeToken();
      for (const callback of listeners) callback(next.signedOut ? 'SIGNED_OUT' : 'SIGNED_IN', currentSession());
    },
    refresh() { tokenSerial++; bearer = makeToken(); for (const callback of listeners) callback('TOKEN_REFRESHED', currentSession()); },
    next(action, behavior) { queues[action].push(behavior); },
    release(action = null) { for (const item of pending.splice(0)) if (!action || item.action === action) item.resolve(); else pending.push(item); },
    reject(action = null) { for (const item of pending.splice(0)) if (!action || item.action === action) item.reject(); else pending.push(item); },
    releaseAuth() { pendingAuth.splice(0).forEach(resolve => resolve()); },
    holdNextUser() { holdUser = true; },
    releaseMetadata() { pendingMetadata.splice(0).forEach(resolve => resolve()); },
    failMetadata() { pendingMetadata.splice(0).forEach(resolve => resolve.fail()); },
    token: () => bearer,
    listeners: () => listeners.size,
  };
  window.__transitionFixture = fixture;
  window.__client = client;
  if (!seed.reporting) window.__haieduSupabaseClient = client;
  window.__transitionCreateClient = (options, readOnly = false) => {
    sdkOptions.push({readOnly, options: options || {}});
    return readOnly ? {from: table => client.from(table)} : client;
  };
}
