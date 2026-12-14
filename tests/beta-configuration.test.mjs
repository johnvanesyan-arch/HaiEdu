import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {yearBrowserBackend} from './fixtures/year-browser-backend.mjs';
import {installYearBackend} from './fixtures/year-edge.mjs';

const sql=readFileSync('supabase/releases/sprint-19/01-configuration.sql','utf8');
let db;
before(async()=>{
  ({db}=await yearBrowserBackend());
  await installYearBackend(db);
  await db.exec(sql);
});
after(()=>db?.close());
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));

const result=async(expr,...values)=>(await db.query('select '+expr+' as v',values)).rows[0].v;
const call=(name,...params)=>result('public.service_'+name+'('+params.map((_,i)=>'$'+(i+1)).join(',')+')',...params);
const invoke=(action='configuration',fields={},actor=11,school=1,session=actor+100)=>
  call('beta_configuration_19',id(actor),id(session),id(school),action,JSON.stringify(fields));
const review=(snapshot,request=750,actor=11,school=1)=>
  invoke('reviewConfiguration',{revision:snapshot.revision,requestId:id(request)},actor,school);
const hold=(snapshot,request=751)=>invoke('holdConfiguration',{revision:snapshot.revision,requestId:id(request)});
const other=()=>invoke('configuration',{},12,2);
const ids=(...ns)=>ns.map(id);
const flush=()=>db.exec('set constraints all immediate; set constraints all deferred');
async function refused(op,pattern){
  await db.exec('savepoint attempted');
  try{await assert.rejects(op,pattern);}
  finally{await db.exec('rollback to attempted; release attempted');}
}
async function handover(){
  const [claim]=await call('list_teaching_claims_185',...ids(11,111,1),'open',null);
  const p=await call('review_teaching_claim_185',...ids(11,111,1),claim.id);
  await call('resolve_teaching_claim_185',...ids(11,111,1),claim.id,p.revision,'handover','Reviewed');
  await flush();
}
async function ready(){
  await handover();
  await call('create_subject_classroom_185',...ids(13,113,1,31,82),'A');
  await call('reconcile_placement_subjects_185',...ids(1,31,61,52),50);
  await flush();
  const snapshot=await invoke();
  assert.deepEqual(snapshot.missing,[]);
  assert.equal(snapshot.reviewable,true);
  return snapshot;
}
const records=()=>result('(select count(*)::int from private.beta_configuration_log_19)');

test('service-only own-school review checks a live AAL2 school administrator and an enabled current school year',async()=>{
  for(const role of ['anon','authenticated','service_role']){
    await db.exec('set local role '+role);
    if(role!=='service_role')await refused(()=>invoke(),/permission denied/);
    await refused(()=>result('count(*) from private.beta_configuration_log_19'),/permission denied/);
    await refused(()=>result("private.beta_manifest_19(null,null,now())"),/permission denied/);
    await db.exec('reset role');
  }
  assert.ok(await result("(select relrowsecurity from pg_class where oid='private.beta_configuration_log_19'::regclass)"));
  await db.exec('set local role service_role');
  for(const [actor,school,session] of [[11,2],[12,1],[13,1],[16,1],[11,1,112],[11,3]])
    await refused(()=>invoke('configuration',{},actor,school,session),/beta_unavailable/);
  assert.equal((await invoke()).yearId,id(31));
  await db.exec('reset role');
  for(const change of [
    "update auth.sessions set aal='aal1'",
    "update auth.sessions set not_after=clock_timestamp()",
    "update profiles set account_status='suspended' where role='school_admin'",
    "update institutional_memberships set valid_to=clock_timestamp() where role='school_admin'",
    "update private.school_year_context set enabled=false",
    "update academic_years set status='closed' where status='active'",
  ]){
    await db.exec('savepoint scope;'+change);
    await refused(()=>invoke(),/beta_unavailable/);
    await db.exec('rollback to scope; release scope');
  }
});

test('strict operations reject caller-defined context, release, activation and unsupported fields',async()=>{
  const {revision}=await invoke();
  for(const fields of [{},null,[],{revision,requestId:5},{revision,requestId:'bad'},
    {revision:'x',requestId:id(4)},{revision,requestId:id(4),enable:true},{revision,requestId:id(4),yearId:id(33)}]){
    await refused(()=>invoke('reviewConfiguration',fields),/beta_invalid/);
  }
  await refused(()=>invoke('configuration',{actor:id(12)}),/beta_invalid/);
  await refused(()=>invoke('configuration',{releaseId:id(381)}),/beta_invalid/);
  await refused(()=>invoke('launch'),/beta_invalid/);
  assert.equal(await records(),0);
});

test('open teaching claims, missing classrooms and undelivered approvals prevent review but allow a hold',async()=>{
  const initial=await invoke();
  assert.deepEqual(initial.missing,['classroom','claim','enrollment']);
  assert.equal(initial.launchAllowed,false);
  assert.equal(initial.reviewable,false);
  await refused(()=>review(initial),/beta_incomplete/);
  const held=await hold(initial);
  assert.equal(held.status,'held');
  await handover();
  assert.deepEqual((await invoke()).missing,['classroom','enrollment']);
  await call('create_subject_classroom_185',...ids(13,113,1,31,82),'A');
  assert.deepEqual((await invoke()).missing,['enrollment']);
  await call('reconcile_placement_subjects_185',...ids(1,31,61,52),50);
  const now=await invoke();
  assert.equal(now.status,'held');
  await refused(()=>review(held),/beta_changed/);
  assert.equal((await review(now)).status,'reviewed');
});

test('two subjects retain exact class, programme, release and unit identities without personal data',async()=>{
  const p=await ready();
  assert.deepEqual(p.routes.map(r=>[r.programmeId,r.releaseId,r.releaseNumber,r.unitIds,r.approved,r.enrolled]).sort(),[
    [id(81),id(381),1,[id(281)],1,1],[id(82),id(382),1,[id(282)],1,1],
  ]);
  for(const route of p.routes)assert.ok(route.classId&&route.title&&route.subject);
  assert.match(p.revision,/^[a-f0-9]{64}$/);
  assert.equal(p.schoolCode,'ONE');
  assert.equal(p.yearId,id(31));
  assert.equal(p.status,'unreviewed');
  const serialized=JSON.stringify(p);
  for(const hidden of [...ids(11,13,14,16,17,18,21,23,24,26,27,28,71,91,92,93),'Անի','Դավիթ','Լուսինե','evidence'])
    assert.ok(!serialized.includes(hidden));
  assert.equal((await other()).routes.length,0);
  assert.deepEqual((await other()).missing,['classroom','roster']);
});

test('review and hold are recorded once, immutable, tied to the preview and never open access',async()=>{
  const p=await ready();
  const initialOther=await other();
  await db.exec('set local role service_role');
  const r=await review(p);
  assert.equal(r.status,'reviewed');
  assert.equal(r.launchAllowed,false);
  assert.deepEqual(await review(p),r);
  assert.deepEqual(await invoke(),r);
  await refused(()=>hold(p),/beta_changed/);
  await refused(()=>hold(r,750),/beta_conflict/);
  await refused(()=>review(r,752),/beta_conflict/);
  const h=await hold(r);
  assert.equal(h.status,'held');
  assert.notEqual(h.revision,p.revision);
  assert.deepEqual(await hold(r),h);
  assert.deepEqual(await review(p),h);
  assert.deepEqual(await other(),initialOther);
  await db.exec('reset role');
  assert.equal(await records(),2);
  await refused(()=>db.exec("delete from private.beta_configuration_log_19"),/immutable/);
  await refused(()=>db.exec("truncate private.beta_configuration_log_19"),/immutable/);
  await refused(()=>db.exec("update private.beta_configuration_log_19 set decision='reviewed'"),/immutable/);
  await db.exec("update auth.sessions set aal='aal1'");
  await refused(()=>review(p),/beta_unavailable/);
});

test('different schools use the same programme and request ID independently',async()=>{
  const initial=await ready();
  const a=await review(initial);
  await call('create_subject_classroom_185',...ids(15,115,2,33,81),'A');
  await call('approve_placement_subject_185',...ids(12,112,2,74,51));
  await call('reconcile_placement_subjects_185',...ids(2,33,65,51),50);
  await flush();
  const b=await other();
  assert.deepEqual(b.missing,[]);
  assert.equal(b.routes.length,1);
  assert.ok(!a.routes.some(r=>r.classId===b.routes[0].classId));
  await refused(()=>review(initial,750,12,2),/beta_changed/);
  assert.equal((await review(b,750,12,2)).status,'reviewed');
  assert.deepEqual(await invoke(),a);
});

test('disjoint releases each get a route, conflicting or missing unit claims never select an arbitrary release',async()=>{
  const initial=await ready();
  await review(initial);
  const added=ids(851,852,81);
  await db.query("insert into units values ($1,$2,'another','Another',2,'published')",[added[0],added[2]]);
  await db.query("insert into curriculum_releases values ($1,$2,'pilot',null,null,clock_timestamp(),2)",[added[1],added[2]]);
  await db.query("insert into curriculum_release_units values ($2,$1,'another','Another',2)",added.slice(0,2));
  assert.deepEqual((await invoke()).missing,['release']);
  await db.query("insert into private.active_curriculum_release_units values ($1,$2)",added.slice(0,2));
  const multi=await invoke();
  assert.equal(multi.status,'stale');
  assert.deepEqual(multi.missing,[]);
  assert.equal(multi.routes.length,3);
  assert.deepEqual(multi.routes.filter(r=>r.programmeId===id(81)).map(r=>r.releaseId),ids(381,852));
  assert.equal((await review(multi,754)).status,'reviewed');
  await db.query("insert into curriculum_release_units values ($1,$2,'sample','Sample',1)",ids(852,281));
  const changed=await invoke();
  assert.equal(changed.status,'stale');
  assert.deepEqual(changed.missing,['release']);
  await refused(()=>review(changed,755),/beta_incomplete/);
});

test('an additional approval immediately invalidates a prior review and requires actual delivery',async()=>{
  const initial=await ready();
  const reviewed=await review(initial);
  await call('approve_placement_subject_185',...ids(11,111,1,72,51));
  const pending=await invoke();
  assert.equal(pending.status,'stale');
  assert.deepEqual(pending.missing,['enrollment']);
  await refused(()=>hold(reviewed),/beta_changed/);
  await call('reconcile_placement_subjects_185',...ids(1,31,61,51),50);
  const next=await invoke();
  assert.equal(next.status,'stale');
  assert.equal(next.reviewable,true);
  assert.equal(next.routes.find(r=>r.programmeId===id(81)).enrolled,2);
  assert.equal((await review(next,755)).status,'reviewed');
});

for(const [name,change,reason] of [
  ['teacher suspension',"update public.profiles set account_status='suspended' where id='"+id(14)+"'",'teacher'],
  ['student suspension',"update public.profiles set account_status='suspended' where id='"+id(16)+"'",'roster'],
  ['student ban',"update auth.users set banned_until=now()+interval '1 day' where id='"+id(16)+"'",'roster'],
  ['expired grant',"update teacher_subject_authorizations set valid_to=now()-interval '1 day' where id='"+id(93)+"'",'teacher'],
  ['expired programme',"update subject_programs set effective_to=current_date-1 where id='"+id(81)+"'",'release'],
  ['missing current unit',"delete from private.active_curriculum_release_units where unit_id='"+id(281)+"'",'release'],
  ['ineligible release',"update curriculum_releases set status='archived' where id='"+id(381)+"'",'release'],
]){
  test(name+' makes a previously reviewed configuration stale',async()=>{
    const p=await ready();
    await review(p);
    await db.exec(change);
    const next=await invoke();
    assert.ok(next.missing.includes(reason));
    assert.equal(next.status,'stale');
    assert.equal(next.launchAllowed,false);
    await refused(()=>review(p,795),/beta_changed/);
    await refused(()=>review(next,795),/beta_incomplete/);
  });
}

test('replacing a release with the same number and units is still a different decision',async()=>{
  const old=await ready();
  await review(old);
  await db.query("update curriculum_releases set status='archived' where id=$1",[id(381)]);
  await db.query("insert into curriculum_releases values ($1,$2,'production',null,null,clock_timestamp(),1)",ids(870,81));
  await db.query("insert into curriculum_release_units values ($1,$2,'sample','Unit',1)",ids(870,281));
  await db.query("update private.active_curriculum_release_units set curriculum_release_id=$1 where unit_id=$2",ids(870,281));
  const current=await invoke();
  assert.equal(current.status,'stale');
  assert.equal(current.reviewable,true);
  assert.notEqual(current.revision,old.revision);
  await refused(()=>review(old,766),/beta_changed/);
});

test('a failed audit insert leaves the previous hold intact',async()=>{
  const p=await ready();
  const held=await hold(p);
  await db.exec(`create function pg_temp.stop_review() returns trigger language plpgsql as $$
    begin raise exception 'test_failure'; end $$;
    create trigger stop_review before insert on private.beta_configuration_log_19
    for each row execute function pg_temp.stop_review();`);
  await refused(()=>review(held),/test_failure/);
  assert.equal(await records(),1);
  assert.deepEqual(await invoke(),held);
});

test('a second handover changes the revision even with identical classes, curriculum and counts',async()=>{
  const initial=await ready();
  const approved=await review(initial);
  await call('create_subject_classroom_185',...ids(13,113,1,31,81),'A');
  assert.deepEqual((await invoke()).missing,['claim']);
  await handover();
  const changed=await invoke();
  assert.deepEqual(changed.routes,approved.routes);
  assert.notEqual(changed.revision,approved.revision);
  assert.equal(changed.status,'stale');
  assert.equal(changed.reviewable,true);
  await refused(()=>review(approved,765),/beta_changed/);
  assert.equal((await review(changed,765)).status,'reviewed');
});

test('the reviewing membership matters and the decision log retains no copied names',async()=>{
  const initial=await ready();
  await db.query(`insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
    values ($1,$2,$3,'school_admin',now()-interval '1 day','active',$4)`,ids(966,1,12,11));
  await refused(()=>review(initial,767,12,1),/beta_changed/);
  await review(initial);
  const saved=await result('(select routes from private.beta_configuration_log_19)');
  for(const route of saved){
    assert.ok(route.classId&&route.programmeId&&route.releaseId);
    assert.ok(!Object.hasOwn(route,'title')&&!Object.hasOwn(route,'subject'));
  }
  assert.equal((await invoke('configuration',{},12)).status,'reviewed');
  await db.query("update auth.users set banned_until=now()+interval '1 day' where id=$1",[id(11)]);
  const replacement=await invoke('configuration',{},12);
  assert.equal(replacement.status,'stale');
  await refused(()=>review(initial),/beta_unavailable/);
  assert.equal((await review(replacement,767,12,1)).status,'reviewed');
});

test('a null unit snapshot cannot pass by sharing a release with a valid unit',async()=>{
  const initial=await ready();
  await review(initial);
  await db.query("insert into units values ($1,$2,'damaged','Damaged',2,'published')",ids(891,81));
  await db.query("insert into curriculum_release_units values ($1,$2,'damaged',null,2)",ids(381,891));
  await db.query("insert into private.active_curriculum_release_units values ($1,$2)",ids(891,381));
  const damaged=await invoke();
  assert.deepEqual(damaged.missing,['release']);
  assert.equal(damaged.status,'stale');
  assert.equal(damaged.routes.find(r=>r.programmeId===id(81)).releaseId,null);
  await refused(()=>review(damaged,767),/beta_incomplete/);
});
