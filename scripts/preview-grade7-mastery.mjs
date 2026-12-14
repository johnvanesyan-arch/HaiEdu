// Run npm run build:web, then node scripts/preview-grade7-mastery.mjs.
// Add --present to resume two prepared examples with local teacher and school summaries.
// Disposable local classroom only. Keep this launcher outside web/ and dist-web/.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {readLearningSelection,sameContext} from '../web/learning-navigation.mjs';
import {id} from '../tests/fixtures/learning-acceptance.mjs';
import {launcher,connectPreview,courseShell} from '../local/grade7/preview.mjs';
import manifest from '../web-build/current.json' with {type:'json'};

const selectionCalls=new Set(['get-student-dashboard','start-learning-session','get-chapter-mastery-lifecycle']);
const sessionCalls=new Set(['get-mastery-check-status','get-session-item','get-remediation-help','submit-answer','submit-mastery-answer']);
const types={'.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
const page=manifest.pages['course.html'];
async function compiledCourse(outdir=resolve('dist-web'),present=false){
  const html=await readFile(join(outdir,'course.html'),'utf8');
  if(createHash('sha256').update(html).digest('hex')!==page.sha256)throw Error('Unexpected build');
  return courseShell(html,present);
}

export async function startPreview(f,{outdir=resolve('dist-web'),present=false}={}){
  const reports=present?(await import('../local/grade7/story.mjs')).readReports:null;
  const render=present?(await import('../local/grade7/presentation.mjs')).presentationPage:null;
  const home=launcher(f.courses,manifest.entries['forest-tokens.css']);
  const allowed=selection=>f.courses.some(c=>sameContext(c.selection,selection));
  const sessions=new Set();
  let url;
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    const send=(status,bytes='',type='text/plain')=>res.writeHead(status,{'Content-Type':type}).end(bytes);
    const error=status=>send(status,'{"error":"preview_unavailable"}','application/json');
    try{
      if(req.headers.host!==new URL(url).host)return error(403);
      const {pathname,search,searchParams}=new URL(req.url,url);
      if(req.method==='GET'){
        const path=pathname==='/index.html'?'/':pathname;
        if(present&&['/','/teacher-summary','/school-summary'].includes(path)){
          const snapshot=await reports(f);
          return send(200,render(path,f.courses,snapshot,manifest.entries['forest-tokens.css']),'text/html; charset=utf-8');
        }
        if(path==='/')return send(200,home,'text/html; charset=utf-8');
        if(pathname==='/preview.js')return send(200,`(${connectPreview})(${JSON.stringify(id(10))});`,types['.js']);
        if(pathname==='/course.html'){
          let selection;
          try{selection=readLearningSelection(search)}catch{return error(400)}
          if(!allowed(selection)||!['course','assessment','progress'].includes(searchParams.get('tab')??'course'))return error(404);
          return send(200,await compiledCourse(outdir,present),'text/html; charset=utf-8');
        }
        // Only compiled public assets and the two brand marks are addressable.
        if(Object.hasOwn(manifest.assets,pathname.slice(1))||['/assets/haiedu-icon.svg','/assets/haiedu-primary.svg'].includes(pathname))
          return send(200,await readFile(join(outdir,pathname)),types[extname(pathname)]);
        return error(404);
      }
      if(req.method!=='POST')return error(405);
      if(req.headers.origin!==url||req.headers['content-type']!=='application/json')return error(403);
      const name=/^\/_learning\/([a-z-]+)$/.exec(pathname)?.[1];
      if(name!=='get-student-classes'&&!selectionCalls.has(name)&&!sessionCalls.has(name))return error(404);
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        if((size+=chunk.length)>32768)return error(413);
        chunks.push(chunk);
      }
      let body;
      try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{return error(400)}
      if(!body||typeof body!=='object'||Array.isArray(body))return error(400);
      if(selectionCalls.has(name)&&!allowed(body))return error(403);
      if(sessionCalls.has(name)&&!sessions.has(body.sessionId))return error(403);
      const response=await f.request(name,body),data=await response.json();
      if(name==='get-student-classes'&&response.ok)data.contexts=data.contexts.filter(allowed);
      if(name==='start-learning-session'&&response.ok&&data.session?.id)sessions.add(data.session.id);
      return send(response.status,JSON.stringify(data),'application/json');
    }catch{return error(500)}
  });
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',resolve);
  });
  url='http://127.0.0.1:'+server.address().port;
  return {url,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})};
}

if(import.meta.main){
  const present=process.argv.length===3&&process.argv[2]==='--present';
  if(process.argv.length!==2&&!present)throw Error('Usage: node scripts/preview-grade7-mastery.mjs [--present]');
  await compiledCourse().catch(()=>{throw Error('Run npm run build:web before starting this preview.')});
  const open=present?(await import('../local/grade7/story.mjs')).openStory:
    (await import('../local/grade7/classroom.mjs')).openClassroom;
  console.log('Preparing a temporary classroom…');
  const classroom=await open();
  try{
    const preview=await startPreview(classroom,{present});
    if(present)console.log('Ներկայացնողի համար · '+classroom.presenterNote);
    console.log('HaiEdu Grade 7 local preview at '+preview.url+'\nPress Ctrl+C to stop and discard learner progress.');
    await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve)});
    await preview.close();
  }finally{await classroom.close()}
}
