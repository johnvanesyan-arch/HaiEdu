// Run from the repository root. Both routes use fixed synthetic staff and
// one temporary school. No hosted endpoint or external credentials are used.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {analyticsSchool} from '../tests/fixtures/analytics24.mjs';
import {id} from '../tests/fixtures/year-lifecycle-db.mjs';
import {endpoint,yearEdge} from '../tests/fixtures/year-edge.mjs';

const common=['tokens','base','styles','forest-tokens','year-workspace'];
const assets=new Map([
  ...[...common,'school-admin','teacher'].map(name=>['/'+name+'.css','text/css']),
  ['/assets/fonts/noto-sans-armenian-ui-ded672ae8d54.woff2','font/woff2'],
  ['/assets/fonts/noto-sans-armenian-variable.ttf','font/ttf'],
  ...['year-workspace','year-workspace-copy.hy','year-continuity','year-continuity-copy.hy',
    'advanced-analytics','advanced-analytics-copy.hy','report-download',
    'interface-locale','runtime-locale.hy','terminology.hy','interface-errors.hy',
    'common-copy.hy','shared-chrome.hy','ux-copy.hy','service-feedback-copy.hy',
    'rate-budget-feedback','client-failure-reporter','client-failure-config',
    'client-failure-contract','client-failure-catalog',
  ].map(name=>['/'+name+'.mjs','text/javascript']),
]);
const roles=new Map([
  ['/teacher',{role:'teacher',label:'Ուսուցիչ',style:'teacher',actor:13}],
  ['/school',{role:'school_admin',label:'Դպրոցի ադմինիստրատոր',style:'school-admin',actor:11}],
]);
const schoolId=id(1);
function page(path){
  const {role,label,style}=roles.get(path);
  return `<!doctype html>
<html lang="hy"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${label} · Վերլուծություն · ՀայԷդու</title>
  <link rel="icon" href="data:,">
  ${[...common,style,'preview'].map(name=>`<link rel="stylesheet" href="/${name}.css">`).join('\n  ')}
  <script type="module" src="/preview.mjs"></script>
</head><body class="${style}-page" data-role-workspace="${path.slice(1)}">
  <main class="shell ${style}-shell">
    <div id="simulation">
      <h1>Տեղային ցուցադրում · Փորձնական տվյալներ</h1>
      <nav aria-label="Ընտրեք դերը">
        ${[...roles].map(([url,entry])=>
          `<a href="${url}"${path===url?' aria-current="page"':''}>${entry.label}</a>`).join('\n        ')}
      </nav>
    </div>
    <section id="workspace" class="year-slot" data-role="${role}" data-read="${path}/read"></section>
  </main>
</body></html>`;
}
const css=`
body{background:var(--forest-quiet)}
main.shell{max-width:1120px}
#simulation{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;margin-bottom:1.25rem;overflow-wrap:anywhere}
#simulation h1{font-size:1rem;color:var(--forest-ink);margin:0}
#simulation nav{display:flex;gap:.5rem;flex-wrap:wrap;max-width:100%}
#simulation a{display:flex;flex-grow:1;text-align:center;align-items:center;justify-content:center;min-height:44px;background:white;border:1px solid var(--forest-control);border-radius:.8rem;color:var(--forest-accent);padding:.65rem 1rem;font-weight:650;text-decoration:none}
#simulation a[aria-current]{background:var(--forest-accent);color:white}
#simulation a:focus-visible{outline:3px solid var(--forest-accent);outline-offset:2px}
#workspace .year-tools{display:none}
`;
const client=`
import {mountYearWorkspace} from '/year-workspace.mjs';
const root=document.querySelector('#workspace');
const {read,role}=root.dataset;
async function command(body){
  const response=await fetch(read,{method:'POST',mode:'same-origin',credentials:'omit',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return response.json();
}
window.addEventListener('pageshow',()=>{
  const dispose=mountYearWorkspace({root,role,initial:'analytics',schoolId:'${schoolId}',command});
  window.addEventListener('pagehide',dispose,{once:true});
});`;

const school=await analyticsSchool();
const handlers=new Map([...roles].map(([path,{actor}])=>
  [path+'/read',yearEdge(school.db,actor,{analyticsMode:'rehearsal-v1'})]));
const reads=new Set(['workspace','context','analytics','advancedAnalytics','exportAnalytics']);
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
      if(path==='/'){
        res.writeHead(302,{Location:'/teacher','Cache-Control':'no-store'});
        return res.end();
      }
      if(roles.has(path))return send(200,'text/html; charset=utf-8',page(path));
      if(path==='/preview.mjs')return send(200,'text/javascript',client);
      if(path==='/preview.css')return send(200,'text/css',css);
      if(assets.has(path))return send(200,assets.get(path),await readFile('web'+path));
      return send(404);
    }
    const handler=handlers.get(path);
    if(req.method!=='POST'||!handler)return send(405);
    if(req.headers.origin!=='http://'+authority)return send(403);
    if(req.headers['content-type']!=='application/json')return send(415);
    let text='';
    for await(const chunk of req.setEncoding('utf8')){
      text+=chunk;
      if(Buffer.byteLength(text)>4096)return send(413);
    }
    let body;
    try{body=JSON.parse(text);}catch{return send(400);}
    if(!reads.has(body?.action)||body.schoolId!==schoolId)return send(400);
    const result=await handler.post(endpoint,body);
    send(result.status,'application/json',JSON.stringify(result.body));
  }catch{send(500);}
});
server.listen(0,host,()=>{
  console.log('HaiEdu analytics demo · http://'+host+':'+server.address().port+'/');
  console.log('Choose the current school year and the 7B mathematics results. Stop with Ctrl+C.');
});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>school.close()));
