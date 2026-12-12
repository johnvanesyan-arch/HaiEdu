import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import vm from 'node:vm';
import {uiText} from '../web/interface-locale.mjs';
import {escapeHtml as esc} from '../web/text-safety.mjs';
import {rateLimitMessage} from '../web/rate-budget-feedback.mjs';

const current=readFileSync(new URL('../web/home-class.js',import.meta.url),'utf8');
const hash=value=>createHash('sha256').update(value).digest('hex');
const manifestPath=process.env.HAIEDU_LOCALE_BASELINE_MANIFEST;
let original=null;
if(manifestPath) {
 const manifest=JSON.parse(readFileSync(manifestPath,'utf8')),sha=manifest.files['web/home-class.js'];
 assert.match(sha,/^[a-f0-9]{64}$/);
 original=readFileSync(resolve(dirname(manifestPath),'blobs',sha),'utf8');
 assert.equal(hash(original),sha,'before comparison uses the exact retained full module');
}

// Fixed expected copy is the approved extraction of existing source, not a
// second locale implementation. The page always uses the REAL default uiText
// catalogue here. Optional retained-source comparison adds no normal-run path.
const initialMarkup=`
    <div class="home-class-copy">
      <span class="mode-kicker">Դասարան</span>
      <h3 id="homeClassTitle">Ուսուցչի դասարան</h3>
      <p id="homeClassText" class="subtle">Դասարանի կարգավիճակը բեռնվում է…</p>
      <div id="homeClassList" class="home-class-list hidden" aria-label="Իմ դասարանները"></div>
    </div>
    <a id="homeClassAction" class="button-link secondary" href="./join.html">Միանալ դասարանին</a>`;

function harness(source) {
 const nodes=new Map(),scheduled=[],observed=[];let reads=0,subscribers=0;
 const decode=value=>value.replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
 const element=tag=>{
  const classes=new Set();
  const node={tagName:tag,children:[],textContent:'',href:'',markup:'',
   classList:{add:key=>classes.add(key),remove:key=>classes.delete(key),contains:key=>classes.has(key)},
   setAttribute(name,value){this[name]=value;},querySelector(){return null;},
   append(...children){this.children.push(...children);},appendChild(child){this.children.push(child);if(child.id)nodes.set(child.id,child);},
   insertBefore(child){this.appendChild(child);},remove(){nodes.delete(this.id);},
  };
  Object.defineProperty(node,'innerHTML',{get:()=>node.markup,set:value=>{
   node.markup=value;node.children=[];
   if(node.id==='homeClassCard')for(const match of value.matchAll(/<([a-z0-9]+)\b([^>]*\bid="([^"]+)"[^>]*)>([^<]*)/g)) {
    const child=nodes.get(match[3]);if(!child)continue;
    child.textContent=decode(match[4]);
    const href=match[2].match(/\bhref="([^"]*)"/);if(href)child.href=decode(href[1]);
    const labels=match[2].match(/\bclass="([^"]*)"/);if(labels)for(const label of labels[1].split(/\s+/))child.classList.add(label);
   }
  }});
  return node;
 };
 for(const id of ['dashboardContent','homeClassTitle','homeClassText','homeClassList','homeClassAction']){const node=element('div');node.id=id;nodes.set(id,node);}
 const access={response:{data:{classes:[]},error:null,stale:false},read:async()=>{reads++;return access.response;},subscribe(){subscribers++;}};
 const api=vm.runInNewContext(`(()=>{${source.replace(/^import .*;\n/gm,'')};return {ensureCard,renderClasses,refreshClasses};})()`,{
  window:{__haieduSupabaseClient:{}},document:{getElementById:id=>nodes.get(id)??null,createElement:element},
  learnerAccess:()=>access,uiText,esc,rateLimitMessage,
  setTimeout:fn=>{scheduled.push(fn);return scheduled.length;},clearTimeout(){},
  MutationObserver:class {observe(_node,options){observed.push(options);}},
 });
 const snapshot=()=>JSON.parse(JSON.stringify({markup:nodes.get('homeClassCard')?.markup,
  title:nodes.get('homeClassTitle').textContent,text:nodes.get('homeClassText').textContent,
  action:nodes.get('homeClassAction').textContent,url:nodes.get('homeClassAction').href,
  hidden:nodes.get('homeClassList').classList.contains('hidden'),
  classes:nodes.get('homeClassList').children.map(row=>row.children.map(child=>child.textContent)),reads,subscribers,
  scheduled:scheduled.length,observed,
 }));
 return {api,access,snapshot};
}

const classes=[{name:'Synthetic <b>& class',academicYear:'Authored <year> & 2026'},
 {name:'Second "class"',academicYear:''},{name:'Third class',academicYear:'Authored year'}];
const base={markup:initialMarkup,title:'Ուսուցչի դասարան',text:'Դասարանի կարգավիճակը բեռնվում է…',
 action:'Միանալ դասարանին',url:'./join.html',hidden:true,classes:[],reads:0,subscribers:1,scheduled:1,
 observed:[{attributes:true,attributeFilter:['class']}]};
const scenarios=[
 {name:'initial card uses exact existing default-catalogue copy',run:async h=>h.api.ensureCard(),expected:base},
 {name:'empty class state retains optional join-by-code path',run:async h=>h.api.renderClasses([]),expected:{...base,
  title:'Միացեք ձեր ուսուցչի դասարանին',text:'Ընդունեք ուսուցչի էլ. փոստով ուղարկած հրավերը կամ, եթե ստացել եք մեկանգամյա կոդ, մուտքագրեք այն այստեղ։',action:'Միանալ դասարանին՝ կոդով'}},
 {name:'single class preserves authored name and academic-year text',run:async h=>h.api.renderClasses(classes.slice(0,1)),expected:{...base,
  title:'Դուք միացված եք ուսուցչի դասարանին',text:'Ուսուցիչը կարող է հետևել ձեր դասընթացի առաջընթացին իր դասարանի վահանակից։',action:'Միանալ այլ դասարանի՝ կոդով',hidden:false,classes:[[classes[0].name,classes[0].academicYear]]}},
 {name:'multiple class count and missing-year fallback retain exact rendered copy',run:async h=>h.api.renderClasses(classes),expected:{...base,
  title:'Դուք միացված եք 3 դասարանի',text:'Ուսուցիչը կարող է հետևել ձեր դասընթացի առաջընթացին իր դասարանի վահանակից։',action:'Միանալ այլ դասարանի՝ կոդով',hidden:false,
  classes:[[classes[0].name,classes[0].academicYear],[classes[1].name,'Ուսումնական տարի նշված չէ'],[classes[2].name,classes[2].academicYear]]}},
 {name:'unknown read failure retains fixed copy and one existing request',run:async h=>{h.access.response={data:null,error:new Error('Synthetic provider failure'),stale:false};await h.api.refreshClasses();},expected:{...base,reads:1,text:'Դասարանի կարգավիճակը հիմա հասանելի չէ։ Կարող եք միանալ կոդով։'}},
 {name:'rate refusal retains established feedback and request/observer behavior',run:async h=>{h.access.response={data:null,error:{code:'rate_limit_exceeded',retryAfterSeconds:7},stale:false};await h.api.refreshClasses();},expected:{...base,reads:1,text:'Խնդրում ենք սպասել 7 վայրկյան և կրկին փորձել։'}},
];

for(const scenario of scenarios)test('home class locale: '+scenario.name,async()=>{
 const after=harness(current);await scenario.run(after);assert.deepEqual(after.snapshot(),scenario.expected);
 if(original){const before=harness(original);await scenario.run(before);assert.deepEqual(after.snapshot(),before.snapshot(),'full retained module and current module render the same state');}
});
