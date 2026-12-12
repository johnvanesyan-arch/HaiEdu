import * as interfaceCopyBindings from './interface-copy-bindings.mjs';
// Full actual-page source; Auth replies and the public scoped SDK capability
// are controlled component doubles. This does not qualify the SDK handoff.
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as rate from '../../web/rate-budget-feedback.mjs';
import * as labels from '../../web/interface-errors.hy.mjs';
import {escapeHtml} from '../../web/text-safety.mjs';
import {sessionOwner as accountSessionIdentity} from '../../web/auth-session-publication.mjs';

export const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
export async function until(predicate){for(let n=0;n<30&&!predicate();n++)await tick();if(!predicate())throw Error('controlled_fixture_boundary_not_reached');}
export function retainedSource(file){
 const manifest=process.env.HAIEDU_MFA_SOURCE_MANIFEST;
 if(!manifest)return readFileSync(file,'utf8');
 const data=JSON.parse(readFileSync(manifest,'utf8')),sha=data.files[file];
 const text=readFileSync(resolve(dirname(manifest),'blobs',sha),'utf8');
 if(createHash('sha256').update(text).digest('hex')!==sha)throw Error('before_source_hash_mismatch');
 return text;
}
const actorId=n=>`70000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
function session(actor='A',sid=1,revision=0,aal='aal1'){const id=actorId(actor==='A'?1:2),sessionId=actorId(100+sid);
 const claims=Buffer.from(JSON.stringify({sub:id,session_id:sessionId,aal,revision})).toString('base64url');
 return{user:{id},access_token:'fixture.'+claims+'.signature',refresh_token:'fixture-refresh-'+actor+'-'+sid,fixtureActor:actor};}

export async function authoringFixture(kind,{factors=true,holdInitial=false,pendingOwned=false}={}){
 let current=session(),authListener,initialResolve,guideFixture=null;
 const elements=new Map(),created=[],calls=[],business=[],holds=new Set(),pending=[],storage=new Map();
 const factorRows={A:factors?[{id:'A-factor',status:'verified',factor_type:'totp',friendly_name:'A factor'}]:[],B:[{id:'B-factor',status:'verified',factor_type:'totp',friendly_name:'B factor'}]};
 if(pendingOwned){factorRows.A.push({id:'A-old-pending',status:'unverified',factor_type:'totp'});storage.set('haiedu:misconception-review:pending-factors',JSON.stringify([{id:'A-old-pending',userId:current.user.id}]));}
 class Element{
  constructor(tag='div',id=''){this.tagName=tag;this.id=id;this.children=[];this.listeners={};this.dataset={};this.value='';this.textContent='';this.open=false;this.disabled=false;this.checked=false;this.attrs=new Map();const classes=new Set();this.classList={add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),contains:x=>classes.has(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)};created.push(this);}
  set innerHTML(text){this.html=text;this.children=[];for(const match of text.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)){const el=new Element(match[1],match[2]);elements.set(el.id,el);this.children.push(el);}}
  get innerHTML(){return this.html??'';}
  replaceChildren(...children){this.html='';this.children=children;}
  append(...children){this.children.push(...children);if(this.tagName==='select'&&!this.value)this.value=children[0]?.value??'';}
  addEventListener(event,fn){(this.listeners[event]??=[]).push(fn);}
  fire(event){return Promise.all((this.listeners[event]??[]).map(fn=>fn({preventDefault(){}})));}
  querySelector(selector){if(selector==='button'){return this.button??=new Element('button');}return null;}
  querySelectorAll(selector){const descendants=this.children.flatMap(x=>[x,...x.querySelectorAll('*')]);if(selector==='*')return descendants;return descendants.filter(x=>selector.split(',').includes(x.tagName));}
  setAttribute(name,value){this.attrs.set(name,value);}removeAttribute(name){this.attrs.delete(name);if(name==='src')this.src='';}
  showModal(){this.open=true;}close(){this.open=false;}remove(){this.removed=true;}focus(){}scrollTo(){}
 }
 const get=id=>{if(!elements.has(id))elements.set(id,new Element('div',id));return elements.get(id);};
 const request=(name,owner,value)=>{const row={name,owner,payload:value};calls.push(row);if(!holds.delete(name))return Promise.resolve(value);return new Promise((resolve,reject)=>pending.push({...row,resolve:()=>resolve(value),reject}));};
 const identity=s=>accountSessionIdentity(s),same=s=>identity(current)?.actorId===identity(s)?.actorId&&identity(current)?.sessionId===identity(s)?.sessionId;
 const scopeFactory=async(_client,snapshot,{isCurrent})=>{
  const captured=structuredClone(snapshot);let disposed=false,attempted=false;const own=new Set();
  const check=()=>{if(disposed||!same(captured)||isCurrent()!==true)throw Error('account_session_changed');};check();calls.push({name:'scope',owner:captured.fixtureActor});
  const method=async(name,value)=>{check();try{const result=await request(name,captured.fixtureActor,value);check();return result;}catch(error){check();throw error;}};
  return{state:()=>method('state',{aal:{currentLevel:'aal1'},factors:{totp:structuredClone(factorRows[captured.fixtureActor]).filter(x=>x.status==='verified'),phone:[]}}),
   enroll:async()=>{const result=await method('enroll',{id:captured.fixtureActor+'-new',totp:{secret:captured.fixtureActor+'-SECRET',qr_code:'data:image/svg+xml,<svg/>'}});own.add(result.id);return result;},
   verify:async args=>{attempted=true;await method('verify',args);check();current=session(captured.fixtureActor,Number(identity(captured).sessionId.slice(-12))-100,2,'aal2');calls.push({name:'adopt',owner:captured.fixtureActor});authListener('SIGNED_IN',current);await request('handoff',captured.fixtureActor,null);check();return current;},
   cancelEnrollment:async id=>{if(attempted||!own.has(id))throw Error('account_session_changed');return method('cancel',id);},
   dispose(){disposed=true;calls.push({name:'dispose',owner:captured.fixtureActor});}};
 };
 const client={auth:{getSession:()=>holdInitial?new Promise(resolve=>{initialResolve=()=>resolve({data:{session:session()}});}):Promise.resolve({data:{session:current}}),
  onAuthStateChange(fn){authListener=fn;return{data:{subscription:{unsubscribe(){}}}};},
  mfa:{getAuthenticatorAssuranceLevel:async()=>{await request('state',current.fixtureActor,null);return{data:{currentLevel:'aal1'}};},listFactors:async()=>{const captured=current;await request('state',captured.fixtureActor,null);return{data:{totp:structuredClone(factorRows[captured.fixtureActor]),phone:[]}};},
   enroll:async()=>({data:await request('enroll',current.fixtureActor,{id:current.fixtureActor+'-new',totp:{secret:current.fixtureActor+'-SECRET',qr_code:'data:image/svg+xml,<svg/>'}})}),
   unenroll:async args=>{await request('cancel',current.fixtureActor,args);return{};},
   challengeAndVerify:async args=>{const captured=current;await request('verify',captured.fixtureActor,args);current=captured;calls.push({name:'adopt',owner:captured.fixtureActor,shared:true});return{};}},
 },functions:{invoke:async(name,{body})=>{business.push({name,body});return{data:body.action==='get'?{guide:structuredClone(guideFixture),variants:[],history:[],fallback:{available:true}}:{guides:guideFixture?[structuredClone(guideFixture)]:[],actor:{role:'content_admin',aal:'aal1'}},error:null};}}};
 const document={getElementById:get,createElement:tag=>new Element(tag),querySelectorAll:()=>[],querySelector:()=>null,body:new Element('body')};
 const list={actor:{role:'content_admin'},filters:{subjects:[],grades:[],units:[],skills:[]},definitions:[],counts:{},total:0};
 const bindings={...rate,...labels,createAccountMfaScope:scopeFactory,accountSessionIdentity,esc:escapeHtml,document,
  window:{__haieduSupabaseClient:client,location:{href:'https://fixture.invalid/content-guides',search:''},history:{replaceState(){},pushState(){}},addEventListener(){},scrollTo(){},confirm:()=>true},
  contentSupabase:client,supabase:client,$:get,setGuideFixture:value=>{guideFixture=value;},invokeContent:async(name,body)=>{business.push({name,body});return structuredClone(list);},clearContentDashboardCache(){},signOutAccount(){},
  sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},URL,URLSearchParams,setTimeout,clearTimeout,confirm:()=>true};
 const file=kind==='guides'?'web/content-guides.js':'web/content-misconceptions.js';
 const text=retainedSource(file).replace(/^import .*;\n/gm,'');
 const promise=vm.runInNewContext(`(async()=>{${text};return ${kind==='guides'?'{start:configureMfa,ensure:ensureAal2,close:finishMfaDialog,ownerId:()=>guideSessionUserId,publish:()=>runWorkflow("publish"),detail:()=>detail,prepareWorkflow(guide){setGuideFixture(guide);selectedId="skill:"+guide.guideSourceId;catalog=[guide];detail={guide,variants:[],history:[],fallback:{available:true}};editorDirty=false;}}':'{start:()=>showMfa(authEpoch),close:closeMfa,ownerId:()=>userId}'};})()`,Object.assign({},interfaceCopyBindings,bindings));
 if(!holdInitial)await promise;
 return{api:holdInitial?null:await promise,loading:promise,get,created,calls,business,storage,
  hold:name=>holds.add(name),pending:name=>pending.find(x=>x.name===name),initial:()=>{holdInitial=false;initialResolve();},
  change(actor='B',sid=2,event='SIGNED_IN'){current=actor?session(actor,sid):null;authListener(event,current);},
  refresh(){current={...current,access_token:session(current.fixtureActor,Number(identity(current).sessionId.slice(-12))-100,1).access_token};authListener('TOKEN_REFRESHED',current);},
  owner:()=>current?.fixtureActor??null,
  actorId:()=>identity(current)?.actorId??null,
  ready:()=>kind==='guides'?Boolean(elements.get('verifyMfaBtn')?.listeners.click?.length):created.some(x=>x.tagName==='form'&&x.listeners.submit?.length),
  async verify(){if(kind==='guides'){get('mfaFactorSelect').value='A-factor';get('mfaVerificationCode').value='123456';return get('verifyMfaBtn').fire('click');}get('mcFactor').value='A-factor';get('mcMfaCode').value='123456';return created.filter(x=>x.tagName==='form').at(-1).fire('submit');},
  dialog:()=>get(kind==='guides'?'mfaDialog':'mcMfa'),message:()=>get(kind==='guides'?'guideMessage':'mcMessage').textContent};
}
