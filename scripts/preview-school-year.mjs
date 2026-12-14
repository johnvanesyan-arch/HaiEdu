// Run from the repository root. A restart resets all six simulated actors'
// shared, in-memory school. This development server is never part of web/.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { runYearRecovery } from '../supabase/releases/sprint-18-5/year-recovery.mjs';
import { simulatedProvider } from '../tests/fixtures/year-provider-recovery.mjs';
import { yearBrowserBackend, serviceRpc, seedYearDiagnostic } from '../tests/fixtures/year-browser-backend.mjs';
import { installYearBackend, yearEdge, endpoint } from '../tests/fixtures/year-edge.mjs';
import { scheduleYearWorker } from '../supabase/releases/sprint-18-5/year-worker.mjs';
import { id } from '../tests/fixtures/year-lifecycle-db.mjs';

const actors = new Map([
  ['/11', ['school_admin', 'Դպրոցի ադմինիստրատոր · Լուսինե']],
  ['/12', ['school_admin', 'Երկրորդ դպրոցի ադմինիստրատոր · Սուրեն']],
  ['/13', ['teacher', 'Ուսուցիչ · Անահիտ']],
  ['/14', ['teacher', 'Ուսուցիչ · Հայկ']],
  ['/16', ['student', 'Աշակերտ · Անի']],
  ['/17', ['student', 'Աշակերտ · Դավիթ']],
]);
const styles = { school_admin: 'school-admin', teacher: 'teacher', student: 'student-shell' };
const common = ['tokens', 'base', 'styles'];
const assets = new Map([
  ...[...common, ...Object.values(styles), 'year-workspace'].map(name => ['/' + name + '.css', 'text/css']),
  ...[
    'year-workspace', 'year-continuity', 'year-continuity-copy.hy', 'year-admin', 'year-claims', 'year-workspace-copy.hy', 'year-admin-copy.hy',
    'year-claims-copy.hy', 'interface-locale', 'runtime-locale.hy', 'terminology.hy', 'interface-errors.hy',
    'common-copy.hy', 'shared-chrome.hy', 'ux-copy.hy', 'service-feedback-copy.hy', 'rate-budget-feedback',
    'client-failure-reporter', 'client-failure-config', 'client-failure-contract', 'client-failure-catalog',
  ].map(name => ['/' + name + '.mjs', 'text/javascript']),
]);

function page(path, access) {
  const [role, title] = actors.get(path);
  const base = role === 'student' ? 'student' : styles[role];
  return `<!doctype html>
<html lang="hy"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} · ՀայԷդու · Տեղային ցուցադրում</title>
  <link rel="icon" href="data:,">
  ${[...common, styles[role], 'year-workspace', 'preview'].map(name =>
    `<link rel="stylesheet" href="/${name}.css">`).join('\n  ')}
  <script type="module" src="/preview.mjs"></script>
</head>
<body class="${base}-page" data-role-workspace="${role === 'school_admin' ? 'school' : role}">
  <main class="shell ${base}-shell">
    <div id="simulation">
      <h1>Տեղային ցուցադրում · Փորձնական տվյալներ</h1>
      <label>Ընտրեք դերը
        <select id="actor" autocomplete="off">
          ${[...actors].map(([url, [, label]]) =>
            `<option value="${url}"${url === path ? ' selected' : ''}>${label}</option>`).join('\n          ')}
        </select>
      </label>
    </div>
    <section id="workspace" data-role="${role}" data-path="${path}" data-school="${access.schoolId || ''}" data-history="${Boolean(access.historyOnly)}"></section>
  </main>
</body></html>`;
}

const client = `
import { mountYearWorkspace } from '/year-workspace.mjs';
const root = document.querySelector('#workspace');
const actor = document.querySelector('#actor');
const {role, path} = root.dataset;
actor.addEventListener('change', () => location.assign(actor.value));
async function command(body) {
  const response = await fetch(path, {
    method: 'POST', mode: 'same-origin', credentials: 'omit',
    headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
  });
  return response.json();
}
window.addEventListener('pageshow', () => {
  actor.value = path;
  const dispose = mountYearWorkspace({root, role, schoolId:root.dataset.school || undefined, historyOnly:root.dataset.history==='true', command});
  window.addEventListener('pagehide', dispose, {once:true});
});`;
const css = `
main.shell{max-width:1120px}
#simulation{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin:1rem 0}
#simulation h1{font-size:1rem;color:#235d47;margin:0}
#simulation label{display:grid;gap:.25rem;min-width:0;font-size:.9rem}
#simulation select{max-width:100%;min-width:0}`;

const backend = await yearBrowserBackend();
await installYearBackend(backend.db);
await seedYearDiagnostic(backend.db);
const routes = new Map([...actors.keys()].map(path => [path, yearEdge(backend.db, Number(path.slice(1)))]));
const controller = new AbortController();
// The private inbox belongs to the synthetic student. Only the local terminal
// can exercise it. No preview URL, school action or browser request can do so.
const rpc = serviceRpc(backend.db);
const sessions = new Map();
const inbox = new Map();
const cases = new Map();
let nextSession = 50000;
async function demoProvider(command, options) {
  const {caseId, subjectId, schoolId, action} = command;
  const n = [16,17,18,19].find(i => id(i) === subjectId);
  if (!n) throw Error('Unknown synthetic student');
  if (!cases.has(caseId)) {
    const previous = id(sessions.get(n) ?? n+100);
    const fixture = simulatedProvider({
      student:subjectId, school:schoolId,
      expireSessions:() => backend.db.query('update auth.sessions set not_after=clock_timestamp() where id=$1 and user_id=$2',[previous,subjectId]),
      remainingSessions:async () => (await backend.db.query(
        'select id from auth.sessions where id=$1 and user_id=$2 and not_after is null',[previous,subjectId])).rows.length,
    });
    cases.set(caseId,fixture);
  }
  const fixture = cases.get(caseId);
  const receipt = await fixture.provider(command,options);
  if (action === 'issue' && !inbox.has(n)) {
    inbox.set(n,fixture);
    console.log('Simulated private inbox · type "confirm '+n+'" as the fictional student. Never enter credentials.');
  }
  if (action === 'cancel' && inbox.get(n) === fixture) inbox.delete(n);
  if (action === 'notifyPrevious' && !fixture.renewed) {
    // The demo's actor picker represents a fresh, separate simulated sign-in.
    const session = nextSession++;
    await backend.db.query("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal2')",[id(session),subjectId]);
    sessions.set(n,session);
    if (actors.has('/'+n)) routes.set('/'+n,yearEdge(backend.db,n,{session}));
    fixture.renewed = true;
    if (inbox.get(n) === fixture) inbox.delete(n);
  }
  return receipt;
}
const worker = scheduleYearWorker(rpc,{
  signal:controller.signal,intervalMs:1000,
  onTick:() => runYearRecovery(rpc,demoProvider,{signal:controller.signal}),
});
const host = '127.0.0.1';
const server = createServer(async (req, res) => {
  const authority = host + ':' + server.address().port;
  const path = req.url === '/' ? '/11' : req.url;
  function send(status, type = 'text/plain', body = '') {
    res.writeHead(status, {
      'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  }
  if (req.headers.host !== authority) return send(403);
  try {
    if (req.method === 'GET') {
      if (actors.has(path)) {
        const n = Number(path.slice(1));
        const {data} = await serviceRpc(backend.db)('service_year_access_185', {
          p_actor:id(n),p_session:id(sessions.get(n) ?? n+100),p_school:n===11||n===12?id(n-10):null
        });
        if (!data?.yearAccess) return send(403);
        return send(200, 'text/html', page(path,data.yearAccess));
      }
      if (path === '/preview.mjs') return send(200, 'text/javascript', client);
      if (path === '/preview.css') return send(200, 'text/css', css);
      if (assets.has(path)) return send(200, assets.get(path), await readFile('web' + path));
      return send(404);
    }
    if (req.method !== 'POST' || !actors.has(path)) return send(405);
    if (req.headers.origin !== 'http://' + authority) return send(403);
    if (req.headers['content-type'] !== 'application/json') return send(415);
    let text = '';
    for await (const chunk of req.setEncoding('utf8')) {
      text += chunk;
      if (text.length > 65536) return send(413);
    }
    let body;
    try { body = JSON.parse(text); } catch { return send(400); }
    const result = await routes.get(path).post(endpoint, body);
    send(result.status, 'application/json', JSON.stringify(result.body));
  } catch {
    send(500);
  }
});
server.listen(0, host, () => {
  console.log('HaiEdu local simulation · http://' + host + ':' + server.address().port + '/');
  console.log('Press Ctrl+C to stop and discard the synthetic school.');
});
const terminal = createInterface({input:process.stdin,terminal:false});
terminal.on('line',async line => {
  const match = /^confirm (1[6-9])$/.exec(line);
  if (!match) return;
  const entry = inbox.get(Number(match[1]))?.studentInbox[0];
  let accepted = false;
  try { accepted = Boolean(await entry?.complete()); } catch { /* No handoff on an uncertain decision. */ }
  console.log(accepted ? 'Simulated student confirmed.' : 'No available simulated handoff.');
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  terminal.close();
  process.stdin.unref?.();
  controller.abort();
  server.close(async () => {
    await worker;
    await backend.close();
  });
});
