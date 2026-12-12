// Controlled component facade doubles. Actual SDK transport/publication is covered separately.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
export const mfaOrigin='https://admin-mfa-account.test';
export async function installMfaFixture(context,{seed={}}={}){
  const external=[];
  await context.addInitScript(seed=>{
    const ids={A:'79000000-0000-4000-8000-000000000001',B:'79000000-0000-4000-8000-000000000002'};
    const sids={A:'78000000-0000-4000-8000-000000000001',B:'78000000-0000-4000-8000-000000000002'};
    const records=Object.fromEntries(['A','B'].map(actor=>[actor,{id:ids[actor],aal:seed.aal??'aal1',role:actor==='B'&&seed.denyB?'student':'admin',factors:Array.from({length:seed.factorCount??1},(_,n)=>({id:`${actor}-factor-${n}`,status:'verified',factor_type:'totp',friendly_name:`${actor} factor ${n}`}))}]));
    let actor='A',nonce=0;const listeners=new Set(),holds=[];
    const jwt=(who,n=nonce)=>'e30.'+btoa(JSON.stringify({sub:ids[who],session_id:sids[who],aal:records[who].aal,exp:4102444800,nonce:n})).replaceAll('=','')+'.signature';
    const snapshot=()=>actor?{user:{id:ids[actor]},access_token:jwt(actor),refresh_token:'refresh-'+actor}:null;
    const who=session=>Object.keys(ids).find(key=>ids[key]===session?.user?.id);
    const clone=value=>JSON.parse(JSON.stringify(value));
    const state=window.__mfaFixture={calls:[],holds,scopes:[],adoptions:[],disposed:[],navigations:[],initialHeld:[],signoutHeld:[],sessionReadSteps:[],sessionHeld:[],sessionReads:[],records};
    const changed=()=>Object.assign(new Error('account_session_changed'),{code:'account_session_changed'});
    state.actor=()=>actor;state.currentSession=()=>snapshot();
    state.hold=(op,owner='A',error=false)=>holds.push({op,owner,error,pending:[],used:false});
    if(seed.hold)state.hold(seed.hold,'A',Boolean(seed.error));
    async function wire(owner,op,args,session,legacy=false){
      state.calls.push({owner,op,args:clone(args??{}),token:session.access_token,profileId:op==='profile'?session.user.id:null,legacy});
      const hold=holds.find(h=>!h.used&&h.owner===owner&&h.op===op);
      if(hold){hold.used=true;await new Promise(resolve=>hold.pending.push(resolve));if(hold.error)throw Object.assign(new Error('PRIVATE_CANARY '+owner+' '+op),{code:'unknown_provider_failure'});}
      const record=records[owner];
      if(op==='profile')return{id:record.id,role:record.role,account_status:'active'};
      if(op==='state')return{aal:{currentLevel:record.aal,nextLevel:'aal2'},factors:{totp:clone(record.factors),phone:[]}};
      if(op==='enroll')return{id:owner+'-pending',totp:{qr_code:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',secret:'SECRET-'+owner}};
      if(op==='verify')return{...session,access_token:jwt(owner),user:{id:ids[owner]}};
      if(op==='remove')record.factors=record.factors.filter(f=>f.id!==args.factorId);
    }
    state.pending=(op,owner='A')=>holds.some(h=>h.op===op&&h.owner===owner&&h.pending.length);
    state.release=(op,owner='A')=>holds.filter(h=>h.op===op&&h.owner===owner).forEach(h=>h.pending.splice(0).forEach(resolve=>resolve()));
    state.change=(next,event='SIGNED_IN')=>{actor=next;nonce+=1;for(const fn of [...listeners])fn(next?event:'SIGNED_OUT',snapshot());};
    state.store=next=>{actor=next;nonce+=1;};
    state.refresh=()=>state.change(actor,'TOKEN_REFRESHED');
    state.replaceSession=()=>{sids[actor]='78000000-0000-4000-8000-000000000099';state.change(actor);};
    state.releaseInitial=()=>state.initialHeld.splice(0).forEach(fn=>fn());
    state.releaseSignout=()=>state.signoutHeld.splice(0).forEach(fn=>fn());
    state.releaseSession=()=>state.sessionHeld.splice(0).forEach(fn=>fn());
    const main=window.__haieduSupabaseClient={auth:{
      getSession:async()=>{const step=state.sessionReadSteps.shift();if(step&&Object.hasOwn(step,'actor'))state.store(step.actor);const captured=snapshot();state.sessionReads.push({owner:who(captured),held:Boolean(step?.hold)});if(step?.hold)await new Promise(resolve=>state.sessionHeld.push(resolve));if(seed.holdInitial&&!state.initialRead){state.initialRead=true;await new Promise(resolve=>state.initialHeld.push(resolve));}return{data:{session:captured},error:null};},
      onAuthStateChange(fn){listeners.add(fn);return{data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};},
      refreshSession:async()=>{state.calls.push({op:'main-refresh',owner:actor});records[actor].aal='aal1';state.refresh();return{data:{session:snapshot()},error:null};},
      signOut:async()=>{state.calls.push({op:'signout',owner:actor,consoleHidden:document.getElementById('securityConsole').classList.contains('hidden'),secret:document.getElementById('enrollmentSecret').textContent});if(seed.holdSignout)await new Promise(resolve=>state.signoutHeld.push(resolve));if(seed.signoutFailure){const error=Object.assign(new Error('PRIVATE_CANARY remote signout'),{code:'unknown_provider_failure'});if(seed.signoutFailure==='thrown')throw error;return{error};}state.change(null);return{error:null};},
      mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:records[actor]?.aal},error:null}),
        listFactors:async()=>{const owner=actor,data=await wire(owner,'state',{},snapshot(),true);return{data:data.factors,error:null};},
        enroll:async args=>{try{return{data:await wire(actor,'enroll',args,snapshot(),true),error:null};}catch(error){return{data:null,error};}},
        challengeAndVerify:async args=>{const captured=snapshot(),owner=actor;try{await wire(owner,'verify',args,captured,true);records[owner].aal='aal2';if(args.factorId===owner+'-pending')records[owner].factors.push({id:args.factorId,status:'verified',factor_type:'totp',friendly_name:owner+' new factor'});actor=owner;state.adoptions.push(owner);state.refresh();return{data:snapshot(),error:null};}catch(error){return{data:null,error};}},
        unenroll:async args=>{try{await wire(actor,'remove',args,snapshot(),true);return{data:{},error:null};}catch(error){return{data:null,error};}}}},
      from(){let id;return{select(){return this;},eq(_key,value){id=value;return this;},maybeSingle:async()=>{const owner=Object.keys(ids).find(key=>ids[key]===id),session={...snapshot(),user:{id}};try{return{data:await wire(owner,'profile',{},session,true),error:null};}catch(error){return{data:null,error};}}};}};
    state.identity=session=>{if(!session?.access_token)return null;try{const claims=JSON.parse(atob(session.access_token.split('.')[1]));return claims.sub===session.user?.id?{actorId:claims.sub,sessionId:claims.session_id}:null;}catch{return null;}};
    state.createScope=async(_main,session,{isCurrent})=>{
      const owner=who(session),scopeId=state.scopes.length;let disposed=false;state.scopes.push({owner,token:session.access_token});
      const check=()=>{if(disposed||!isCurrent())throw changed();};check();
      const invoke=async(op,args)=>{check();const data=await wire(owner,op,args,session);check();return data;};
      const publish=()=>{nonce+=1;for(const fn of [...listeners])fn('TOKEN_REFRESHED',snapshot());};
      return{profile:()=>invoke('profile'),state:async()=>{const data=await invoke('state');data.aal.currentLevel=JSON.parse(atob(session.access_token.split('.')[1])).aal;return data;},enroll:args=>invoke('enroll',args),
        verify:async args=>{await invoke('verify',args);check();records[owner].aal='aal2';if(args.factorId===owner+'-pending')records[owner].factors.push({id:args.factorId,status:'verified',factor_type:'totp',friendly_name:owner+' new factor'});state.adoptions.push(owner);publish();return snapshot();},
        remove:async factorId=>{await invoke('remove',{factorId});check();records[owner].aal='aal1';state.calls.push({owner,op:'isolated-refresh',token:session.access_token});publish();},
        dispose(){if(!disposed){disposed=true;state.disposed.push(scopeId);}}};
    };
    window.confirm=()=>true;
  },seed);
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==mfaOrigin){external.push(url.origin+url.pathname);return route.abort();}
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY="fixture";'});
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__haieduSupabaseClient;export const createAccountMfaScope=(...args)=>window.__mfaFixture.createScope(...args);export const accountSessionIdentity=session=>window.__mfaFixture.identity(session);'});
    if(url.pathname==='/admin.html'||url.pathname==='/account-access.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture destination</title><h1>Fixture destination</h1>'});
    try{
      const file=url.pathname==='/admin-security.js'&&process.env.ADMIN_MFA_SOURCE_OVERRIDE?process.env.ADMIN_MFA_SOURCE_OVERRIDE:path.resolve('web','.'+url.pathname);
      let body=await readFile(file);
      if(url.pathname==='/admin-security.html')body=Buffer.from(body.toString().replace(/<script type="module" src="\.\/(ux|role-layout)\.js"><\/script>/g,'').replace('id="signOutBtn" class="ghost hidden"','id="signOutBtn" class="ghost"'));
      await route.fulfill({contentType:url.pathname.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.woff2')?'font/woff2':'image/svg+xml',body});
    }catch{return route.fulfill({status:404,body:''});}
  });
  return{external};
}
