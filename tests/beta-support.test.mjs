// Local integration through the real SQL boundary. No external identity or delivery.
import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {yearBrowserBackend} from './fixtures/year-browser-backend.mjs';
import {installYearBackend} from './fixtures/year-edge.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

let backend,db;
before(async()=>{
  backend=await yearBrowserBackend();
  db=backend.db;
  await installYearBackend(db);
  await db.exec(readFileSync('supabase/releases/sprint-19/02-support.sql','utf8'));
  for(const [n,role] of [[531,'admin'],[532,'admin'],[533,'content_admin'],[534,'school_admin']]){
    await db.query('insert into auth.users(id) values ($1)',[id(n)]);
    await db.query("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal2')",[id(n+100),id(n)]);
    await db.query("insert into profiles(id,role,display_name) values ($1,$2,'Synthetic')",[id(n),role]);
  }
  await db.query(`insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
    values($1,$2,$3,'school_admin',now()-interval '1 year','active',$4)`,[id(535),id(1),id(534),id(11)]);
});
after(async()=>backend?.close());
beforeEach(async()=>db.exec('begin'));
afterEach(async()=>db.exec('rollback'));

const rows=async(text,args=[])=>(await db.query(text,args)).rows;
async function run(text,args=[],role='service_role'){
  await db.exec('savepoint command;set local role '+role);
  try{
    const result=await rows(text,args);
    await db.exec('reset role;release command');
    return result;
  }catch(error){
    await db.exec('rollback to command;release command');
    throw error;
  }
}
async function request(action,fields,{actor=11,school=1,session=actor+100,role}={}){
  const args=[id(actor),id(session),id(school),action,JSON.stringify(fields)];
  const [row]=await run('select public.service_beta_support_19($1,$2,$3,$4,$5) result',args,role);
  return row.result;
}
const list=(scope,offset=0)=>request('supportList',{offset},scope);
const open=(n=301,category='access',scope)=>request('supportOpen',{requestId:id(n),category},scope);
const move=(action,{caseId,revision},n,scope,fields={})=>
  request(action,{caseId,revision,requestId:id(n),...fields},scope);
const claim=(...args)=>move('supportClaim',...args);
const resolve=(c,n,scope,resolution='corrected')=>move('supportResolve',c,n,scope,{resolution});
const operator={actor:531}, backup={actor:532}, colleague={actor:534}, other={actor:12,school:2};
const events=()=>rows('select action,revision,actor_role from private.beta_support_events_19 order by revision');
const unavailable={code:'42501',message:'beta_support_unavailable'};
const conflict={code:'P0001',message:'beta_support_conflict'};
const invalid={code:'22023',message:'beta_support_invalid'};

test('ordinary clients cannot execute the RPC or directly read, alter or remove cases and their audit',async()=>{
  for(const role of ['anon','authenticated','service_role']){
    if(role!=='service_role')await assert.rejects(list({role}),{code:'42501'});
    for(const table of ['beta_support_cases_19','beta_support_events_19']){
      assert.deepEqual(await rows('select relrowsecurity from pg_class where relname=$1',[table]),[{relrowsecurity:true}]);
      for(const prefix of ['select * from ','delete from ','truncate ']){
        await assert.rejects(run(prefix+'private.'+table,[],role),{code:'42501'});
      }
      for(const grant of ['INSERT','UPDATE','REFERENCES','TRIGGER']){
        const result=await rows('select has_table_privilege($1,$2,$3) ok',[role,'private.'+table,grant]);
        assert.equal(result[0].ok,false);
      }
    }
  }
  assert.deepEqual(await events(),[]);
});

test('a newly created school can obtain support before year setup, without adding a role or class',async()=>{
  await db.query("insert into schools(id,name,school_code) values($1,'New school','THREE')",[id(3)]);
  await db.query(`insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
    values($1,$2,$3,'school_admin',now(),'active',$3)`,[id(536),id(3),id(11)]);
  const c=await open(301,'technical',{school:3});
  assert.deepEqual(await list({school:3}),{cases:[c],offset:0,hasMore:false});
  assert.deepEqual((await list()).cases,[]);
  assert.deepEqual(await rows('select id from academic_years where school_id=$1',[id(3)]),[]);
  assert.deepEqual(await rows('select id from classes where school_id=$1',[id(3)]),[]);
});

test('only a live AAL2 administrator in the correct school can open or replay an incident',async()=>{
  for(const scope of [{actor:12},{actor:13},{actor:16},{actor:18},{actor:533},{session:112},{school:2},{school:99}]){
    await assert.rejects(list(scope),unavailable);
    await assert.rejects(open(301,'technical',scope),unavailable);
  }
  await assert.rejects(open(301,'content',operator),unavailable);
  await assert.rejects(list({...operator,school:99}),unavailable);
  await open();
  for (const n of [11,531]){
    const scope={actor:n};
    await db.query("update auth.sessions set aal='aal1' where user_id=$1",[id(n)]);
    await assert.rejects(list(scope),unavailable);
    await db.query("update auth.sessions set aal='aal2',not_after=now() where user_id=$1",[id(n)]);
    await assert.rejects(list(scope),unavailable);
  }
  await assert.rejects(open(),unavailable);
  assert.equal((await events()).length,1);
});

test('a suspended or anonymous administrator loses every queue and existing receipt',async()=>{
  await open();
  for (const sql of ["update auth.users set is_anonymous=true where id=$1",
    "update auth.users set banned_until=now()+interval '1 hour' where id=$1",
    "update auth.users set deleted_at=now() where id=$1",
    "update profiles set account_status='suspended' where id=$1"]){
    await db.exec('savepoint revoke');
    for (const actor of [11,531]){
      await db.query(sql,[id(actor)]);
      await assert.rejects(list({actor}),unavailable);
    }
    await assert.rejects(open(),unavailable);
    await db.exec('rollback to revoke;release revoke');
  }
});

test('the exact request contract excludes comments, actor overrides, attachments and invalid selectors',async()=>{
  const c=await open();
  const claimBody={caseId:c.caseId,revision:c.revision,requestId:id(311)};
  for(const fields of [null,{},[],{offset:-1},{offset:100001},{offset:1.25},{offset:'0'},{offset:null},{offset:0,actorId:id(11)}])
    await assert.rejects(request('supportList',fields),invalid);
  for(const fields of [{category:'technical'},{category:null,requestId:id(301)},{category:'other',requestId:id(301)},
    {category:'privacy',requestId:null},{category:'outage',requestId:'not-id'},
    ...['subject','body','email','attachment','session','user','priority','actor','details'].map(key=>
      ({requestId:id(302),category:'content',[key]:'unexpected'}))])
    await assert.rejects(request('supportOpen',fields),invalid);
  for (const change of [{revision:0},{revision:null},{revision:1.25},{revision:'1'},{revision:1e10},{requestId:null},
    {caseId:null},{caseId:id(1).slice(0,12)},{resolution:'corrected'},{schoolId:id(2)}])
    await assert.rejects(request('supportClaim',{...claimBody,...change}),invalid);
  for (const resolution of ['other','sensitive'.repeat(100),null,1,undefined])
    await assert.rejects(request('supportResolve',{...claimBody,resolution}),invalid);
  await assert.rejects(request('supportDelete',claimBody),invalid);
  assert.deepEqual(await list(),{cases:[c],offset:0,hasMore:false});
  assert.equal((await events()).length,1);
});

test('school triage preserves a local issue, requires the assignee to resolve and the school to close',async()=>{
  const c=await open();
  assert.deepEqual(Object.keys(c).sort(),['assignedToMe','canClaim','caseId','category','escalatedAt','openedAt',
    'priority','resolution','revision','status','updatedAt']);
  assert.equal(c.status,'open');
  assert.equal(c.priority,'normal');
  assert.equal(c.canClaim,true);
  assert.equal(c.assignedToMe,false);
  assert.equal(c.escalatedAt,null);
  await assert.rejects(claim(c,302,operator),unavailable);
  await assert.rejects(resolve(c,302),conflict);
  const own=await claim(c,302);
  assert.equal(own.status,'triaged');
  assert.equal(own.assignedToMe,true);
  assert.equal(own.canClaim,false);
  assert.equal((await list(colleague)).cases[0].assignedToMe,false);
  await assert.rejects(claim(own,303,colleague),conflict);
  await assert.rejects(resolve(own,303,colleague),conflict);
  await assert.rejects(move('supportClose',own,303),conflict);
  const solved=await resolve(own,303);
  assert.equal(solved.status,'resolved');
  assert.equal(solved.resolution,'corrected');
  const closed=await move('supportClose',solved,304,colleague);
  assert.equal(closed.revision,4);
  assert.equal(closed.status,'closed');
  assert.equal(closed.assignedToMe,false);
  assert.equal(closed.canClaim,false);
  assert.equal(closed.resolution,'corrected');
  assert.deepEqual(await list(operator),{cases:[],offset:0,hasMore:false});
  await assert.rejects(move('supportReopen',closed,305),conflict);
  assert.deepEqual((await events()).map(row=>row.action),['supportOpen','supportClaim','supportResolve','supportClose']);
});

test('privacy and outages immediately enter urgent platform queues for the exact school only',async()=>{
  for(const [n,category] of [[305,'privacy'],[306,'outage']]){
    const c=await open(n,category);
    assert.equal(c.status,'escalated');
    assert.equal(c.priority,'urgent');
    assert.equal(c.escalatedAt,c.openedAt);
    assert.equal(c.canClaim,false);
    await assert.rejects(claim(c,307),conflict);
    await assert.rejects(claim(c,307,other),unavailable);
    await assert.rejects(claim(c,307,{...operator,school:2}),unavailable);
    await assert.rejects(move('supportEscalate',c,307),conflict);
    await assert.rejects(move('supportClose',c,307,operator),unavailable);
  }
  await open(307,'technical');
  assert.equal((await list(operator)).cases.length,2);
  assert.equal((await list(operator)).cases.every(c=>c.canClaim),true);
  assert.deepEqual((await list(other)).cases,[]);
  assert.deepEqual((await list({...operator,school:2})).cases,[]);
});

test('school escalation releases the local assignee and supports a second platform investigation',async()=>{
  const own=await claim(await open(305,'enrollment'),306);
  const sent=await move('supportEscalate',own,307,colleague);
  assert.equal(sent.status,'escalated');
  assert.equal(sent.assignedToMe,false);
  await assert.rejects(resolve(sent,309),conflict);
  const work=await claim(sent,308,operator);
  assert.equal(work.status,'investigating');
  await assert.rejects(claim(work,309,backup),conflict);
  await assert.rejects(resolve(work,309,backup),conflict);
  const fixed=await resolve(work,309,operator,'guidance');
  await assert.rejects(move('supportClose',fixed,310,operator),unavailable);
  const again=await move('supportReopen',fixed,310);
  assert.equal(again.status,'escalated');
  assert.equal(again.resolution,null);
  assert.equal(again.escalatedAt,sent.escalatedAt);
  const next=await claim(again,311,backup);
  const restored=await resolve(next,312,backup,'restored');
  const end=await move('supportClose',restored,313);
  assert.equal(end.status,'closed');
  assert.equal(end.resolution,'restored');
  assert.deepEqual((await list(operator)).cases,[end]);
  const log=await events();
  assert.equal(log.length,9);
  assert.deepEqual(log.map(event=>event.revision),[1,2,3,4,5,6,7,8,9]);
  assert.deepEqual(log.filter(row=>row.actor_role==='admin').map(row=>row.revision),[4,5,7,8]);
});

test('exact receipt replay survives later changes while a different request or stale revision cannot overwrite them',async()=>{
  const c=await open(304,'content');
  const own=await claim(c,305);
  const closed=await move('supportClose',await resolve(own,306,undefined,'duplicate'),307);
  assert.deepEqual(await claim(c,305),own);
  assert.deepEqual(await open(304,'content'),c);
  assert.deepEqual((await list()).cases,[closed]);
  await assert.rejects(open(304,'enrollment'),conflict);
  await assert.rejects(move('supportEscalate',c,305),conflict);
  await assert.rejects(claim(c,309),conflict);
  assert.equal((await events()).length,4);
});

test('losing membership invalidates an assignment and a new membership cannot replay the old receipt',async()=>{
  const work=await claim(await open(),302);
  await db.query("update institutional_memberships set status='ended' where id=$1",[id(21)]);
  await assert.rejects(list(),unavailable);
  await db.query(`insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
    values($1,$2,$3,'school_admin',now(),'active',$3)`,[id(536),id(1),id(11)]);
  await assert.rejects(open(),conflict);
  await assert.rejects(resolve(work,303),conflict);
  assert.equal((await list()).cases[0].assignedToMe,false);
  assert.equal((await list(colleague)).cases[0].canClaim,true);
  const next=await claim(work,303,colleague);
  assert.equal(next.assignedToMe,true);
  assert.equal(next.revision,3);
  assert.equal((await resolve(next,304,colleague)).status,'resolved');
});

test('an inactive investigating administrator can be replaced without exposing identity to the school',async()=>{
  const work=await claim(await open(301,'privacy'),302,operator);
  await db.query("update profiles set account_status='suspended' where id=$1",[id(531)]);
  await assert.rejects(resolve(work,303,operator),unavailable);
  assert.equal((await list()).cases[0].canClaim,false);
  assert.equal((await list(backup)).cases[0].canClaim,true);
  const next=await claim(work,303,backup);
  assert.equal(next.status,'investigating');
  assert.equal(next.assignedToMe,true);
  assert.equal(JSON.stringify((await list()).cases).includes(id(532)),false);
});

test('immutable events roll back with the write if audit persistence fails',async()=>{
  const c=await open();
  for (const prefix of ['truncate ','update ','delete from ']){
    await assert.rejects(run(prefix+'private.beta_support_events_19'+(prefix==='update '?' set revision=5':''),[],'postgres'),
      {code:'55000'});
  }
  await db.exec(`create function private.reject_synthetic_event() returns trigger language plpgsql as $$
    begin raise exception 'offline_audit'; end $$;
    create trigger test_reject before insert on private.beta_support_events_19
      for each row execute function private.reject_synthetic_event()`);
  await assert.rejects(claim(c,303),/offline_audit/);
  assert.deepEqual((await list()).cases,[c]);
  assert.equal((await events()).length,1);
});

test('queue pages prioritize urgent work and keep closed cases after outstanding actions',async()=>{
  const first=await open();
  const done=await move('supportClose',await resolve(await claim(first,302),303),304);
  for(let n=0;n<20;n++)await open(400+n,'content');
  const urgent=await open(325,'outage');
  const page1=await list(),page2=await list(undefined,20);
  assert.equal(page1.cases.length,20);
  assert.equal(page1.hasMore,true);
  assert.equal(page1.offset,0);
  assert.equal(page1.cases[0].caseId,urgent.caseId);
  assert.equal(page2.hasMore,false);
  assert.equal(page2.cases.length,2);
  assert.equal(page2.cases[1].caseId,done.caseId);
  assert.equal(new Set([...page1.cases,...page2.cases].map(c=>c.caseId)).size,22);
  assert.deepEqual(await list(undefined,100000),{cases:[],offset:100000,hasMore:false});
});
