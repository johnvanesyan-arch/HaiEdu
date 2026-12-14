// Run from the repository root. One synthetic student, an in-memory school
// and the real read-only commands. No account picker, hosted client or keys.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {profileSchool} from '../tests/fixtures/profile-events.mjs';
import {installProfileLinks} from '../tests/fixtures/profile-links.mjs';
import {id} from '../tests/fixtures/year-lifecycle-db.mjs';
import {endpoint,yearEdge} from '../tests/fixtures/year-edge.mjs';

const styles=['tokens','base','styles','student-shell','student-forest','year-workspace'];
const assets=new Map([
  ...[...styles,'forest-tokens','student-surfaces'].map(name=>['/'+name+'.css','text/css']),
  ['/assets/fonts/noto-sans-armenian-ui-ded672ae8d54.woff2','font/woff2'],
  ['/assets/fonts/noto-sans-armenian-variable.ttf','font/ttf'],
  ...['year-workspace','year-workspace-copy.hy','year-continuity','year-continuity-copy.hy',
    'learner-profile','learner-profile-copy.hy','interface-locale','runtime-locale.hy',
    'terminology.hy','interface-errors.hy','common-copy.hy','shared-chrome.hy','ux-copy.hy',
    'service-feedback-copy.hy','rate-budget-feedback','client-failure-reporter',
    'client-failure-config','client-failure-contract','client-failure-catalog'
  ].map(name=>['/'+name+'.mjs','text/javascript']),
]);

const page=`<!doctype html>
<html lang="hy"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Աշակերտի արդյունքները · Տեղային ցուցադրում</title>
  <link rel="icon" href="data:,">
  ${styles.map(name=>`<link rel="stylesheet" href="/${name}.css">`).join('\n  ')}
  <script type="module" src="/demo.mjs"></script>
</head><body data-haiedu-student>
  <main>
    <div class="shell">
      <header class="topbar"><h1>Տեղային ցուցադրում · Փորձնական տվյալներ</h1></header>
      <section id="studentYearWorkspace" class="year-slot"></section>
    </div>
  </main>
</body></html>`;
const client=`
import {mountYearWorkspace} from '/year-workspace.mjs';
const root=document.querySelector('#studentYearWorkspace');
async function command(body){
  const reply=await fetch('/read',{method:'POST',mode:'same-origin',credentials:'omit',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return reply.json();
}
window.addEventListener('pageshow',()=>{
  const dispose=mountYearWorkspace({root,role:'student',initial:'analytics',schoolId:'${id(1)}',command});
  window.addEventListener('pagehide',dispose,{once:true});
});`;

const school=await profileSchool();
await installProfileLinks(school.db);
const student=yearEdge(school.db,16,{profileMode:'rehearsal-v1'});
const reads=new Set(['workspace','context','analytics','learnerProfile','learnerLinks']);
const host='127.0.0.1';
const server=createServer(async(req,res)=>{
  const authority=host+':'+server.address().port;
  const path=req.url;
  function send(status,type='text/plain',body=''){
    res.writeHead(status,{
      'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    res.end(body);
  }
  if(req.headers.host!==authority)return send(403);
  try{
    if(req.method==='GET'){
      if(path==='/')return send(200,'text/html; charset=utf-8',page);
      if(path==='/demo.mjs')return send(200,'text/javascript; charset=utf-8',client);
      if(assets.has(path))return send(200,assets.get(path),await readFile('web'+path));
      return send(404);
    }
    if(req.method!=='POST'||path!=='/read')return send(405);
    if(req.headers.origin!=='http://'+authority)return send(403);
    if(req.headers['content-type']!=='application/json')return send(415);
    let text='';
    for await(const chunk of req.setEncoding('utf8')){
      text+=chunk;
      if(Buffer.byteLength(text)>4096)return send(413);
    }
    let body;
    try{body=JSON.parse(text);}catch{return send(400);}
    if(!reads.has(body?.action))return send(400);
    const result=await student.post(endpoint,body);
    send(result.status,'application/json',JSON.stringify(result.body));
  }catch{send(500);}
});
server.listen(0,host,()=>{
  console.log('HaiEdu learner profile demo · http://'+host+':'+server.address().port+'/');
  console.log('Press Ctrl+C to stop and discard the synthetic school.');
});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>school.close()));
