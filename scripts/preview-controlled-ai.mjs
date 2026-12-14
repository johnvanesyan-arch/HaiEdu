// Local-only preview using the same school-year endpoint and Armenian controls
// as the dashboards. No provider client, cloud URL, credential or persistent DB.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {aiSchool,practice} from '../tests/fixtures/ai25.mjs';
import {interventionScope} from '../tests/fixtures/interventions.mjs';
import {id} from '../tests/fixtures/year-lifecycle-db.mjs';
import {endpoint,yearEdge} from '../tests/fixtures/year-edge.mjs';

const school=await aiSchool();
await practice(school.db,{submitted:true,title:'Կոտորակների կրկնություն'});
await practice(school.db,{title:'Հաջորդ վարժանք'});

const schoolId=id(1);
const gateway=actor=>yearEdge(school.db,actor,{
  analyticsMode:'rehearsal-v1',interventionMode:'rehearsal-v1',aiMode:'simulation-v1'
});
const roles=new Map([
  ['/teacher',{label:'Ուսուցիչ',edge:gateway(13),
    help:'Դիտեք դասարանի ամփոփումը կամ կազմեք վարժանքի սևագիր։ «Կոտորակների կրկնություն» աշխատանքի համար կարող եք նաև արձագանք պատրաստել։',
    intervention:['board','save','approve','reject','assign','cancel'],assistant:['generate','drafts','review'],
    tasks:['summary','remediation','feedback','author']}],
  ['/student',{label:'Աշակերտ',edge:gateway(2501),
    help:'«Կոտորակների կրկնություն» աշխատանքն արդեն հանձնված է։ Կարող եք բացատրություն կամ հուշում ստանալ։',
    intervention:['inbox','open','submit'],assistant:['generate'],tasks:['hint','explanation']}],
]);

const styles=['tokens','base','styles','forest-tokens','year-workspace'];
const assets=new Map([
  ...styles.map(name=>['/'+name+'.css','text/css']),
  ['/assets/fonts/noto-sans-armenian-ui-ded672ae8d54.woff2','font/woff2'],
  ['/assets/fonts/noto-sans-armenian-variable.ttf','font/ttf'],
  ...['interventions','interventions-copy.hy','assignment-diagnostic','learning-navigation','text-safety',
    'ai-assistance','ai-assistance-copy.hy','interface-locale',
    'runtime-locale.hy','terminology.hy','interface-errors.hy','common-copy.hy','shared-chrome.hy','ux-copy.hy'
  ].map(name=>['/'+name+'.mjs','text/javascript']),
]);

function page(path){
  const role=roles.get(path);
  return `<!doctype html>
<html lang="hy"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${role.label} · ԱԲ օգնականի փորձարկում · ՀայԷդու</title>
  <link rel="icon" href="data:,">
  ${[...styles,'preview'].map(name=>`<link rel="stylesheet" href="/${name}.css">`).join('\n  ')}
  <script type="module" src="/preview.mjs"></script>
</head><body>
<main class="shell">
  <header id="demo">
    <h1>ԱԲ օգնականի փորձարկում</h1>
    <nav aria-label="Ընտրեք դերը">
      ${[...roles].map(([url,entry])=>
        `<a href="${url}"${path===url?' aria-current="page"':''}>${entry.label}</a>`).join('\n      ')}
    </nav>
    <p>Պատասխանները կազմվում են տեղում՝ նախապես գրված օրինակներով։ Անձնական տվյալներ մի՛ մուտքագրեք։</p>
  </header>
  <section class="year-workspace" data-role="${path.slice(1)}">
    <header class="year-header">
      <div class="year-heading">
        <span class="year-eyebrow">${role.label} · Փորձնական տվյալներ</span>
        <h2>Մաթեմատիկա · 7B</h2>
        <p class="year-school">${role.help}</p>
      </div>
    </header>
    <p class="year-status" role="status"></p>
    <div class="year-content"></div>
  </section>
</main>
</body></html>`;
}

const css=`
body{background:var(--forest-quiet);font-family:"Noto Sans Armenian",system-ui,sans-serif}
#demo{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.7rem 1rem;margin-bottom:1.25rem;overflow-wrap:anywhere}
#demo h1{font-size:1.3rem;color:var(--forest-ink);margin:0}
#demo p{margin:0;flex:1 0 100%;line-height:1.6;color:var(--forest-ink)}
#demo nav{display:flex;gap:.5rem;flex-wrap:wrap;max-width:100%}
#demo a{flex-grow:1;text-align:center;min-height:44px;background:white;border:1px solid var(--forest-control);border-radius:.8rem;color:var(--forest-accent);padding:.65rem 1rem;font-weight:650;text-decoration:none}
#demo a[aria-current]{background:var(--forest-accent);color:white}
#demo a:focus-visible{outline:3px solid var(--forest-accent);outline-offset:2px}`;

const client=`
import {mountInterventions} from '/interventions.mjs';
const root=document.querySelector('.year-content');
const status=document.querySelector('.year-status');
const {role}=document.querySelector('.year-workspace').dataset;
const fields=role==='teacher'?${JSON.stringify(interventionScope)}:{};
function notice(text,kind='info'){
  status.dataset.kind=kind;
  status.textContent=text;
}
async function api(action,fields){
  const reply=await fetch('/'+role,{method:'POST',mode:'same-origin',credentials:'omit',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,action,schoolId:'${schoolId}'})});
  const result=await reply.json();
  if(!reply.ok)throw Object.assign(new Error('Գործողությունը չհաջողվեց։'),{status:reply.status,code:result.error});
  return result.data;
}
window.addEventListener('pageshow',()=>{
  let live=true;
  const dispose=mountInterventions({root,role,api,notice,current:()=>live,fields});
  window.addEventListener('pagehide',()=>{
    live=false;
    dispose?.();
    root.replaceChildren();
    notice('');
  },{once:true});
});`;

const host='127.0.0.1';
const server=createServer(async(req,res)=>{
  const authority=host+':'+server.address().port;
  const path=req.url,role=roles.get(path);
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
      if(role)return send(200,'text/html; charset=utf-8',page(path));
      if(path==='/preview.mjs')return send(200,'text/javascript',client);
      if(path==='/preview.css')return send(200,'text/css',css);
      if(assets.has(path))return send(200,assets.get(path),await readFile('web'+path));
      return send(404);
    }
    if(req.method!=='POST'||!role)return send(405);
    if(req.headers.origin!=='http://'+authority)return send(403);
    if(req.headers['content-type']!=='application/json')return send(415);
    let text='';
    for await(const chunk of req.setEncoding('utf8')){
      text+=chunk;
      if(Buffer.byteLength(text)>16384)return send(413);
    }
    let body;
    try{body=JSON.parse(text);}catch{return send(400);}
    if(body?.schoolId!==schoolId||!['intervention','assistant'].includes(body.action))return send(400);
    const command=body.command;
    if(!role[body.action].includes(command?.op))return send(400);
    if(command.op==='generate'&&!role.tasks.includes(command.task))return send(400);
    if(path==='/teacher'&&Object.entries(interventionScope).some(([key,value])=>command[key]!==value))return send(400);
    const result=await role.edge.post(endpoint,body);
    send(result.status,'application/json',JSON.stringify(result.body));
  }catch{send(500);}
});
server.listen(0,host,()=>{
  console.log('HaiEdu local AI simulation · http://'+host+':'+server.address().port+'/');
  console.log('Switch roles to explore the same fictional class. No live model. Stop with Ctrl+C to discard this demo.');
});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>school.close()));
