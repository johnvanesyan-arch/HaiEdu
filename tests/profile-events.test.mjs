import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {profileSchool} from './fixtures/profile-events.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

let db;
const q=n=>"'"+id(n)+"'";
const query=async(sql,args=[])=>(await db.query(sql,args)).rows;
const page=async(actor=16,offset=0,session=actor+100)=>(await query(
  'select public.service_learner_profile_23($1,$2,$3) result',[id(actor),id(session),offset]))[0].result;
const pairs=async()=>query('select * from private.learner_evidence_pairs_23($1,$2) order by release_id',[id(16),id(116)]);
const eventKeys=('schoolId schoolName yearId yearLabel scope grade subjectId subject programmeId releaseId '+
  'releaseNumber unitId unitTitle blueprintId modelId modelVersion mode completedAt passed skills').split(' ').sort();
async function attempt(fn){
  await db.exec('savepoint profile_case');
  try{await fn();}
  finally{await db.exec('rollback to profile_case; release profile_case');}
}
const denied=(fn,code='42501')=>attempt(()=>assert.rejects(fn,{code}));
before(async()=>{({db}=await profileSchool());});
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));
after(async()=>db?.close());

test('latest first, exact snapshots across years, grades, subjects and failed and passed checks',async()=>{
  const result=await page();
  const {events}=result;
  assert.deepEqual(result,{role:'student',readOnly:true,offset:0,hasMore:false,events});
  assert.deepEqual(events.map(e=>[e.mode,e.passed,e.subject,e.grade,e.scope]),[
    ['practice',null,'Բնագիտություն',7,'current'],
    ['mastery_check',true,'Մաթեմատիկա',7,'current'],
    ['chapter_review',null,'Մաթեմատիկա',7,'current'],
    ['mastery_check',false,'Մաթեմատիկա',7,'current'],
    ['diagnostic',null,'Մաթեմատիկա',6,'history'],
  ]);
  const courses=[82,81,81,81,80],blueprints=[604,602,603,602,601];
  for(const [i,e] of events.entries()){
    const n=courses[i];
    assert.deepEqual(Object.keys(e).sort(),eventKeys);
    assert.deepEqual([e.schoolId,e.yearId,e.subjectId,e.programmeId,e.releaseId,e.releaseNumber,e.unitId,e.blueprintId],
      [id(1),id(n===80?30:31),id(n===82?52:51),id(n),id(300+n),1,id(200+n),id(blueprints[i])]);
    assert.deepEqual([e.modelId,e.modelVersion],[id(400+n),'v'+(n-79)]);
    assert.equal(e.unitTitle,['Բնական թվեր','Հանրահաշիվ','Բնություն'][n-80]);
    assert.deepEqual(e.skills,[{skillId:id(700+n),name:['Բաժանում','Կոտորակներ','Չափումներ'][n-80]}]);
    assert.ok(e.yearLabel&&e.schoolName&&Number.isFinite(Date.parse(e.completedAt)));
  }
  await db.exec("update units set title_hy='Changed live title';delete from private.active_curriculum_release_units;");
  assert.deepEqual(await page(),result);
  assert.deepEqual(await pairs(),[80,81,82].map(n=>({release_id:id(300+n),skill_id:id(700+n)})));
});

test('service only, validated live student, no actor, session, attempt or answer data returned',async()=>{
  const expected=await page();
  for(const role of ['anon','authenticated'])await attempt(async()=>{
    await db.exec('set local role '+role);
    await denied(()=>page());
    await denied(()=>pairs());
  });
  await db.exec('set local role service_role');
  assert.deepEqual(await page(),expected);
  await denied(()=>pairs());
  await denied(()=>query('select * from private.learner_evidence_23($1,now(),null)',[id(16)]));
  for(const actor of [11,12,13,18])await denied(()=>page(actor));
  await denied(()=>page(16,0,117));
  await denied(()=>page(17,0,116));
  for(const actor of [17,19])assert.deepEqual((await page(actor)).events,[]);
  for(const offset of [null,-1,100001])await denied(()=>page(16,offset),'22023');
  assert.deepEqual((await page(16,100000)).events,[]);
  await db.exec('reset role');
  await db.exec('update auth.sessions set not_after=now() where id='+q(116));
  await denied(()=>page());
});

test('incomplete or ambiguous evidence never inherits a present-day relationship',async()=>{
  const expected=(await page()).events.slice(1);
  for(const assignment of [
    "status='active'","status='abandoned'",'completed_at=null',"completed_at=now()+interval '1 day'",
    "started_at=started_at-interval '1 day'","academic_context_status='unbound_legacy'",
    "provenance_status='legacy_inferred'","model_provenance_status='unbound_legacy'",
    'institutional_class_enrollment_id=null','class_id='+q(1001),'teacher_assignment_id='+q(1002),
    'subject_program_id='+q(81),'curriculum_release_id='+q(381),'learning_model_configuration_id='+q(481),
    'assessment_blueprint_id='+q(603),'governed_unit_id='+q(281),"unit_code='other'","mode='chapter_review'",
  ])await attempt(async()=>{
    await db.exec('update learning_sessions set '+assignment+' where id='+q(505));
    assert.deepEqual((await page()).events,expected,assignment);
  });
  for(const change of ["status='draft'","provenance_quality='legacy_inferred'","activated_at=null"])await attempt(async()=>{
    await db.exec('update curriculum_releases set '+change+' where id='+q(382));
    assert.deepEqual((await page()).events,expected);
    assert.equal((await pairs()).length,2);
  });
  await db.exec("update assessment_blueprints set status='draft' where id="+q(604));
  assert.deepEqual((await page()).events,expected);
});

test('mastery is only the exact original result with matching learner, policy, unit and attempt',async()=>{
  for(const assignment of ["result='failed'","status='active'","provenance_status='legacy_attempt_history'",
    'completed_at=null','attempt_number=1','academic_mastery_policy_id='+q(712),'chapter_mastery_state_id=null',
  ])await attempt(async()=>{
    await db.exec('update mastery_check_attempts set '+assignment+' where learning_session_id='+q(504));
    assert.deepEqual((await page()).events.map(e=>e.passed),[null,null,null,false,null],assignment);
  });
  for(const assignment of ['student_id='+q(17),'curriculum_release_id='+q(380),"unit_code='other'"])await attempt(async()=>{
    await db.exec('update chapter_mastery_states set '+assignment);
    assert.deepEqual((await page()).events.map(e=>e.passed),Array(5).fill(null));
  });
  await db.exec('delete from mastery_check_attempts');
  assert.deepEqual((await page()).events.map(e=>e.passed),Array(5).fill(null));
});

test('duplicate answered skills collapse, missing or inconsistent answer provenance omits just the skill',async()=>{
  const expected=await page();
  for(const assignment of ['student_id='+q(17),'skill_id='+q(781),'learning_session_id='+q(503),
    'learning_session_item_id='+q(1103),'assessment_blueprint_id='+q(603),'item_id='+q(903),
    'curriculum_release_id='+q(381),"provenance_status='legacy_inferred'",
  ])await attempt(async()=>{
    await db.exec('update attempts set '+assignment+' where id='+q(1205));
    assert.deepEqual((await page()).events[0],{...expected.events[0],skills:[]},assignment);
    assert.equal((await pairs()).length,2);
  });
  for(const sql of [
    'update learning_session_items set answered_at=null where id='+q(1105),
    'delete from assessment_blueprint_items where assessment_blueprint_id='+q(604),
    'update curriculum_release_item_families set skill_id='+q(781)+' where curriculum_release_id='+q(382),
    'delete from curriculum_release_skills where curriculum_release_id='+q(382),
  ])await attempt(async()=>{
    await db.exec(sql);
    assert.deepEqual((await page()).events[0].skills,[]);
    assert.equal((await pairs()).length,2);
  });
  await db.exec(`
    insert into assessment_blueprint_items values (${q(604)},${q(905)},${q(882)});
    insert into learning_session_items select ${q(1106)},session_id,${q(905)},skill_id,${q(1206)},answered_at
      from learning_session_items where id=${q(1105)};
    insert into attempts values (${q(1206)},${q(16)},${q(505)},${q(1106)},${q(905)},${q(782)},${q(604)},${q(382)},'exact');`);
  assert.deepEqual(await page(),expected);
  assert.equal((await pairs()).length,3);
});

test('same programme, unit and skill on a new release have independent evidence and no inherited result',async()=>{
  const original=await page();
  await db.exec(`
    update curriculum_releases set status='superseded' where id=${q(381)};
    insert into curriculum_releases(id,subject_program_id,status,release_number,activated_at)
      values (${q(385)},${q(81)},'production',2,now());
    insert into curriculum_release_units values (${q(385)},${q(281)},'sample','Նոր տարբերակ',1);
    insert into learning_model_configurations values (${q(485)},'v6',${q(385)});
    insert into assessment_blueprints values (${q(605)},${q(385)},${q(281)},'mastery_check','production');
    insert into assessment_blueprint_items values (${q(605)},${q(905)},${q(881)});
    insert into curriculum_release_item_families values (${q(385)},${q(881)},${q(781)});
    insert into curriculum_release_skills values (${q(385)},${q(781)},'skill-81','Նոր հմտություն',1);
    insert into learning_sessions
      select (jsonb_populate_record(l,jsonb_build_object('id',${q(506)},'curriculum_release_id',${q(385)},
        'assessment_blueprint_id',${q(605)},'learning_model_configuration_id',${q(485)},
        'started_at',now(),'completed_at',now()))).*
      from learning_sessions l where l.id=${q(504)};
    insert into learning_session_items values (${q(1106)},${q(506)},${q(905)},${q(781)},${q(1206)},now());
    insert into attempts values (${q(1206)},${q(16)},${q(506)},${q(1106)},${q(905)},${q(781)},${q(605)},${q(385)},'exact');`);
  const [latest,...previous]=(await page()).events;
  assert.deepEqual(previous,original.events);
  assert.deepEqual([latest.releaseNumber,latest.unitTitle,latest.modelVersion,latest.passed],[2,'Նոր տարբերակ','v6',null]);
  assert.deepEqual(latest.skills,[{skillId:id(781),name:'Նոր հմտություն'}]);
  assert.equal((await pairs()).length,4);
});

test('equal timestamps paginate deterministically without dropping or repeating an event',async()=>{
  const original=await page();
  await db.exec(`
    insert into assessment_blueprints
      select ('00000000-0000-4000-8000-'||lpad((3000+n)::text,12,'0'))::uuid,
        ${q(382)},${q(282)},'practice','pilot' from generate_series(1,36) n;
    insert into learning_sessions
      select (jsonb_populate_record(l,jsonb_build_object('id',b.id,'assessment_blueprint_id',b.id,
        'completed_at',now()))).*
      from learning_sessions l cross join assessment_blueprints b where l.id=${q(505)} and b.id>${q(3000)};`);
  const first=await page(),second=await page(16,20),last=await page(16,40);
  assert.deepEqual(first,await page());
  assert.deepEqual([first.hasMore,second.hasMore,last.hasMore],[true,true,false]);
  assert.deepEqual([first.events.length,second.events.length,last.events.length],[20,20,1]);
  const all=[...first.events,...second.events,...last.events];
  assert.deepEqual(all.slice(0,36).map(e=>e.blueprintId),Array.from({length:36},(_,i)=>id(3036-i)));
  assert.deepEqual(all.slice(36),original.events);
  assert.equal((await pairs()).length,3);
});

async function service(name,...args){
  const params=args.map((_,i)=>'$'+(i+1)).join(',');
  return (await query('select public.service_'+name+'_185('+params+') result',args))[0].result;
}
async function leave(destination=null){
  const admin=(name,...args)=>service(name,id(11),id(111),id(1),id(26),destination,...args);
  const review=await admin('preview_departure');
  assert.equal(review.blocked,false);
  return admin('confirm_departure',review.revision,id(950));
}
const history=events=>events.map(e=>({...e,scope:'history'}));
test('withdrawal preserves personal history only while its original school permits access',async()=>{
  const original=await page();
  assert.equal((await leave()).status,'ended');
  await db.exec('set constraints all immediate');
  assert.deepEqual((await page()).events,history(original.events));
  assert.deepEqual((await page(17)).events,[]);
  await db.exec('update private.school_year_context set enabled=false where school_id='+q(1));
  assert.deepEqual((await page()).events,[]);
  assert.deepEqual(await pairs(),[]);
});

test('old memberships ended without the official departure record convey no history',async()=>{
  await db.exec(`
    update private.school_year_context set enabled=false where school_id=${q(1)};
    update institutional_memberships set status='ended',valid_to=clock_timestamp(),ended_by=${q(11)},
      end_reason='transfer' where id=${q(26)};
    update private.school_year_context set enabled=true where school_id=${q(1)};`);
  assert.deepEqual((await page()).events,[]);
});

test('transfer keeps old assignments historical and new evidence in the destination school alone',async()=>{
  const original=await page();
  const offer=await leave('TWO');
  assert.equal(offer.status,'offered');
  assert.deepEqual(await page(),original);
  const target=(name,...args)=>service(name,id(12),id(112),id(2),offer.caseId,id(65),...args);
  const {revision}=await target('preview_transfer');
  assert.equal((await target('accept_transfer',revision,id(951))).status,'accepted');
  await db.exec('set constraints all immediate; set constraints all deferred');
  assert.deepEqual((await page()).events,history(original.events));
  const [{placement}]=await query('select id placement from private.school_placements where school_id=$1 and student_id=$2',
    [id(2),id(16)]);
  await service('create_subject_classroom',...[15,115,2,33,81].map(id),'A');
  await service('approve_placement_subject',...[12,112,2].map(id),placement,id(51));
  assert.equal((await service('reconcile_placement_subjects',...[2,33,65,51].map(id),50)).enrolled,1);
  await db.exec(`
    set constraints all immediate;
    insert into learning_sessions(id,student_id,school_id,academic_year_id,class_id,teacher_assignment_id,
      subject_program_id,institutional_class_enrollment_id,academic_context_status,curriculum_release_id,
      assessment_blueprint_id,provenance_status,unit_code,governed_unit_id,mode,status,
      started_at,completed_at,learning_model_configuration_id,model_provenance_status)
    select ${q(506)},student_id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,id,
      'exact',${q(381)},${q(603)},'exact','sample',${q(281)},'chapter_review','completed',
      valid_from,clock_timestamp(),${q(481)},'exact'
    from institutional_class_enrollments where student_id=${q(16)} and school_id=${q(2)} and status='active';`);
  const [current,...previous]=(await page()).events;
  assert.deepEqual([current.schoolId,current.yearId,current.scope,current.passed,current.skills],
    [id(2),id(33),'current',null,[]]);
  assert.deepEqual(previous,history(original.events));
  assert.deepEqual((await page(19)).events,[]);
  await db.exec('update private.school_year_context set enabled=false where school_id='+q(1));
  assert.deepEqual((await page()).events,[current]);
  assert.deepEqual(await pairs(),[]);
});

test('teacher handover and year rollover preserve each original session exactly once',async()=>{
  const original=await page(),skills=await pairs();
  const admin=(name,...args)=>service(name,id(11),id(111),id(1),...args);
  const [{id:claim}]=await query("select id from private.teaching_claims where status='open'");
  const review=await admin('review_teaching_claim',claim);
  await admin('resolve_teaching_claim',claim,review.revision,'handover','Դասաբաշխման փոփոխություն');
  await db.exec('set constraints all immediate; set constraints all deferred');
  assert.deepEqual(await page(),original);
  const plan=await admin('preview_progression',id(32),'[]');
  await admin('confirm_progression',plan.planId,plan.revision,true);
  await admin('stage_progression',plan.planId,id(952),100);
  await admin('activate_progression',plan.planId,plan.revision);
  await db.exec('set constraints all immediate');
  assert.deepEqual((await page()).events,history(original.events));
  assert.deepEqual(await pairs(),skills);
});
