// Disposable loopback demonstration. Start from the repository root. Only
// this development server can switch between the three synthetic identities.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {betaSchool,betaRoute} from '../tests/fixtures/beta-school.mjs';
import {id} from '../tests/fixtures/year-lifecycle-db.mjs';

const national=process.argv.includes('--national');
const roles = new Map([
  ['/11', {actor:11, label:'«Արև» դպրոց · ադմինիստրատոր', name:'«Արև» դպրոց', code:'ONE'}],
  ['/12', {actor:12, label:'«Լույս» դպրոց · ադմինիստրատոր', name:'«Լույս» դպրոց', code:'TWO'}],
  ['/10', {actor:10, label:'Հարթակի ադմինիստրատոր'}],
]);
if(national){
  roles.get('/11').label='Մարզային կառավարիչ · Հյուսիս';
  roles.get('/12').label='Համապետական կառավարիչ';
}
const styles = ['styles','ux','school-admin','role-layout'];
const files = new Map([
  ...[...styles,'staff-forest','forest-tokens'].map(name=>['/'+name+'.css','text/css']),
  ['/assets/fonts/noto-sans-armenian-ui-ded672ae8d54.woff2','font/woff2'],
  ['/assets/fonts/noto-sans-armenian-variable.ttf','font/ttf'],
  ...['institutional-beta','beta-copy.hy','interface-locale','runtime-locale.hy','interface-errors.hy',
    'terminology.hy','common-copy.hy','shared-chrome.hy','ux-copy.hy','service-feedback-copy.hy',
    'rate-budget-feedback','client-failure-reporter','client-failure-config','client-failure-contract',
    'client-failure-catalog'].map(name=>['/'+name+'.mjs','text/javascript']),
]);

if(national){
  files.set('/teacher-dates.mjs','text/javascript');
  files.set('/national.mjs','text/javascript');
  files.set('/national-copy.hy.mjs','text/javascript');
}

function page(path, account) {
  return `<!doctype html><html lang="hy"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${account.label} · Տեղային ցուցադրում</title><link rel="icon" href="data:,">
    ${styles.map(name=>`<link rel="stylesheet" href="/${name}.css">`).join('\n')}
    <script src="/demo.mjs" type="module"></script>
    </head><body class="school-admin-page" data-role-workspace="school">
    <main class="shell school-admin-shell">
      <section class="card admin-panel">
        <p class="eyebrow">Տեղային ցուցադրում · Փորձնական տվյալներ</p>
        <label>Ընտրեք դերը
          <select id="actor" autocomplete="off">
            ${[...roles].map(([key,role])=>`<option value="${key}"${key===path?' selected':''}>${role.label}</option>`).join('\n')}
          </select>
        </label>
        <div id="anchor" data-path="${path}" data-actor="${id(account.actor)}"
          data-id="${account.code ? id(account.actor-10) : ''}" data-name="${account.name??''}" data-code="${account.code??''}"></div>
      </section>
    </main></body></html>`;
}

const clientModule = `
import {mountBetaTools} from '/institutional-beta.mjs';
const anchor=document.querySelector('#anchor');
const picker=document.querySelector('#actor');
const {actor,path,id,name,code}=anchor.dataset;
const school=id?{id,name,school_code:code}:null;
const client={
  auth:{getSession:async()=>({data:{session:{user:{id:actor}}}})},
  functions:{invoke:async(route,{body})=>{
    if(route!=='institutional-beta')throw Error('Unexpected demo operation');
    const response=await fetch(path,{method:'POST',mode:'same-origin',credentials:'omit',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    return response.ok?{data:await response.json()}:{error:{context:response}};
  }},
};
picker.addEventListener('change',()=>location.assign(picker.value));
window.addEventListener('pageshow',async()=>{
  picker.value=path;
  ${national?"const {mountNational}=await import('/national.mjs');":""}
  const tools=mountBetaTools({anchor,actor,client,role:school?'school_admin':'admin',school:()=>school});
  ${national?"const panel=mountNational({anchor,actor,client});":'const panel=null;'}
  window.addEventListener('pagehide',()=>{tools.dispose();panel?.dispose()},{once:true});
});`;

const demo=national?await (await import('../tests/fixtures/national-demo.mjs')).nationalDemo():await betaSchool();
if(!national){
  await demo.prepare();
  await demo.request(11,'supportOpen',{category:'access',requestId:crypto.randomUUID()});
  await demo.request(12,'supportOpen',{category:'outage',requestId:crypto.randomUUID()},2);
}
const host='127.0.0.1';
const server=createServer(async(req,res)=>{
  const authority=host+':'+server.address().port;
  const path=req.url==='/'?(national?'/10':'/11'):req.url, account=roles.get(path);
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
      if(account)return send(200,'text/html; charset=utf-8',page(path,account));
      if(path==='/demo.mjs')return send(200,'text/javascript; charset=utf-8',clientModule);
      if(files.has(path))return send(200,files.get(path),await readFile('web'+path));
      return send(404);
    }
    if(req.method!=='POST'||!account)return send(405);
    if(req.headers.origin!=='http://'+authority)return send(403);
    if(req.headers['content-type']!=='application/json')return send(415);
    let text='';
    for await(const chunk of req.setEncoding('utf8')){
      text+=chunk;
      if(Buffer.byteLength(text)>4096)return send(413);
    }
    let body;
    try{body=JSON.parse(text);}catch{return send(400);}
    if(!body||typeof body!=='object'||Array.isArray(body))return send(400);
    const reply=await demo.actor(account.actor).post(betaRoute,body);
    send(reply.status,'application/json',JSON.stringify(reply.body));
  }catch{send(500);}
});
server.listen(0,host,()=>{
  console.log('HaiEdu institutional beta demo · http://'+host+':'+server.address().port+'/');
  console.log('Press Ctrl+C to stop and discard the synthetic schools.');
});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>demo.close()));
