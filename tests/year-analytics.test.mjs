import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database,id} from './fixtures/year-lifecycle-db.mjs';
import {yearCommand} from '../supabase/releases/sprint-18-5/year-commands.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

const candidate=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const reduced=readFileSync('tests/fixtures/year-analytics-columns.sql','utf8');
const uuid=n=>"'"+id(n)+"'";
let db;
const query=async(text,args=[])=>(await db.query(text,args)).rows;
async function call(name,...args) {
  const params=args.map((_,i)=>'$'+(i+1)).join(',');
  return (await query('select public.service_'+name+'_185('+params+') result',args))[0].result;
}
const analytics=(actor,school=null,year=null,offset=0)=>call('year_analytics',
  id(actor),id(actor+100),school && id(school),year && id(year),offset);
const view=(actor=16,offset=0)=>analytics(actor,1,31,offset);
const access=(actor=16)=>call('year_access',id(actor),id(actor+100),null);
const admin=(name,...args)=>call(name,id(11),id(111),id(1),...args);
const room=(teacher=13)=>call('create_subject_classroom',...[teacher,teacher+100,1,31,81].map(id),'A');
const flush=()=>db.exec('set constraints all immediate;set constraints all deferred;');
const evidence=async(student,n,blueprint=601,status='completed',result=null)=>{
  const rows=await query(`insert into learning_sessions(id,student_id,school_id,academic_year_id,class_id,
      teacher_assignment_id,subject_program_id,institutional_class_enrollment_id,academic_context_status,
      curriculum_release_id,assessment_blueprint_id,provenance_status,unit_code,governed_unit_id,
      mode,status,assessment_result,started_at,completed_at)
    select $1,e.student_id,e.school_id,e.academic_year_id,e.class_id,e.teacher_assignment_id,e.subject_program_id,
      e.id,'exact',b.curriculum_release_id,b.id,'exact',u.unit_code_snapshot,b.unit_id,b.purpose,$4,$5,
      clock_timestamp(),case when $4='completed' then clock_timestamp() end
    from institutional_class_enrollments e
      join assessment_blueprints b on b.id=$3
      join curriculum_release_units u on u.unit_id=b.unit_id and u.curriculum_release_id=b.curriculum_release_id
    where e.student_id=$2 and e.status='active' returning id`,[id(n),id(student),id(blueprint),status,result]);
  assert.equal(rows.length,1);
};
async function rejected(fn,code='42501'){
  await db.exec('savepoint test_deny');
  try {await assert.rejects(fn,e=>e.code===code);}
  finally {await db.exec('rollback to test_deny; release test_deny');}
}
async function closeYear(){
  const p=await admin('preview_progression',id(32),'[]');
  await admin('confirm_progression',p.planId,p.revision,true);
  await admin('stage_progression',p.planId,id(640),100);
  await admin('activate_progression',p.planId,p.revision);
  await flush();
}
before(async()=>{
  db=await database();
  // Pre-existing years precede the new publication controls.
  await db.exec(`insert into academic_years(school_id,label,starts_on,ends_on,status,created_by)
    select ${uuid(1)},'Closed '||n,current_date-365*n-101,current_date-365*n+263,'closed',${uuid(11)}
    from generate_series(1,20) n;`);
  await db.exec(candidate('02-progression')+candidate('02-setup')+classroomSQL+candidate('04-enrollment')+
    candidate('05-year-context')+candidate('06-workspace')+candidate('07-backend')+
    reduced+candidate('10-transitions')+candidate('11-history'));
  await db.exec(`insert into assessment_blueprints values
    (${uuid(601)},${uuid(381)},${uuid(281)},'diagnostic'),
    (${uuid(602)},${uuid(381)},${uuid(281)},'mastery_check');`);
  await room();
  for(const placement of [71,72])await admin('approve_placement_subject',id(placement),id(51));
  assert.equal((await call('reconcile_placement_subjects',...[1,31,61,51].map(id),50)).enrolled,2);
  await evidence(16,501);
  await evidence(16,502,602,'completed','passed');
  await evidence(17,503,602,'completed','failed');
  await db.exec(`insert into mastery_check_attempts values
    (${uuid(502)},'passed','completed','exact',clock_timestamp()),
    (${uuid(503)},'failed','completed','exact',clock_timestamp());`);
});
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));
after(async()=>db?.close());

test('personal sessions, completed work and verified passes stay distinct from staff aggregates',async()=>{
  await evidence(17,504,601,'active');
  await db.exec('set local role service_role');
  const student=await view();
  assert.deepEqual((await analytics(16)).years,[{schoolId:id(1),yearId:id(31),
    label:'Current',scope:'current',schoolName:'School one'}]);
  assert.equal(student.readOnly,true);
  assert.equal(student.role,'student');
  assert.equal(student.rows.length,1);
  const [r]=student.rows;
  assert.ok(r.assignmentId && r.classId && r.title);
  assert.deepEqual(r,{classId:r.classId,assignmentId:r.assignmentId,title:r.title,grade:7,
    subjectId:id(51),subject:'Alpha',programmeId:id(81),releaseId:id(381),releaseNumber:1,
    unitId:id(281),unitTitle:'Unit',sessions:2,completed:2,mastered:1});
  assert.deepEqual((await view(17)).rows,[{...r,completed:1,mastered:0}]);
  for(const actor of [11,13]){
    const staff=await view(actor);
    assert.deepEqual(staff.rows,[{...r,sessions:4,completed:3}]);
    for(const identity of [16,17,501,502,503,504])assert.ok(!JSON.stringify(staff).includes(id(identity)));
  }
  assert.equal((await analytics(12,2,33)).rows.length,0);
});

test('unbound, inconsistent and misdated evidence is omitted instead of assigned to the current roster',async()=>{
  const expected=await view();
  for(const [index,change] of [
    "academic_context_status='unbound_legacy'","provenance_status='unbound_legacy'",
    'teacher_assignment_id='+uuid(99),'class_id='+uuid(99),
    'subject_program_id='+uuid(82),'curriculum_release_id='+uuid(382),
    'assessment_blueprint_id='+uuid(602),
    'governed_unit_id='+uuid(282),"unit_code='unknown'","started_at=now()-interval '2 years'"
  ].entries()){
    await evidence(16,650+index);
    await db.exec('update learning_sessions set '+change+' where id='+uuid(650+index));
  }
  for(const change of ['student_id='+uuid(17),'institutional_class_enrollment_id='+uuid(99)]){
    await rejected(()=>db.exec('update learning_sessions set '+change+' where id='+uuid(501)));
  }
  assert.deepEqual(await view(),expected);
  assert.equal((await view(11)).rows[0].sessions,3);
  await db.exec("update mastery_check_attempts set provenance_status='legacy'");
  assert.equal((await view()).rows[0].mastered,0);
  await db.exec('update learning_sessions set governed_unit_id=null');
  assert.equal((await view()).rows[0].sessions,3); // the blueprint can resolve the unit when unset
});

test('closing a school year keeps prior evidence selectable and gives the new year no inherited mastery',async()=>{
  const original=await view();
  await closeYear();
  assert.deepEqual((await analytics(16)).years.map(y=>[y.yearId,y.scope]),
    [[id(32),'current'],[id(31),'history']]);
  assert.deepEqual((await analytics(16,1,32)).rows,[]);
  assert.deepEqual((await analytics(11,1,32)).rows,[]);
  await db.exec("update curriculum_releases set status='retired'");
  assert.deepEqual(await view(),{...original,scope:'history'});
  for(const actor of [11,13])assert.equal((await view(actor)).rows[0].sessions,3);
  await rejected(()=>view(14));
});

test('handovers partition assignment history and do not give a replacement access to earlier evidence',async()=>{
  const original=(await view(13)).rows;
  const claim=await room(14);
  const preview=await admin('review_teaching_claim',claim.caseId);
  await admin('resolve_teaching_claim',claim.caseId,preview.revision,'handover','Synthetic transfer');
  await flush();
  await rejected(()=>view(13));
  assert.deepEqual((await view(14)).rows,[]);
  await evidence(16,545);
  const latest=(await view(14)).rows;
  assert.equal(latest[0].sessions,1);
  assert.notEqual(latest[0].assignmentId,original[0].assignmentId);
  assert.equal((await view(11)).rows.length,2);
  await closeYear();
  assert.deepEqual((await view(13)).rows,original);
  assert.deepEqual((await view(14)).rows,latest);
  await db.exec("update teacher_subject_authorizations set status='revoked' where id="+uuid(91));
  await rejected(()=>view(13));
  assert.deepEqual((await view(14)).rows,latest);
});

test('wrong school, draft, mismatched identity, disabled context and direct browser calls fail closed',async()=>{
  for(const actor of [12,15,19,18,14])await rejected(()=>view(actor));
  for(const actor of [11,13,16])await rejected(()=>analytics(actor,2,33));
  for(const pair of [[null,31],[1,33],[1,32]])await rejected(()=>analytics(16,...pair));
  await rejected(()=>call('year_analytics',id(16),id(117)));
  for(const offset of [-1,100001,null])await rejected(()=>view(16,offset),'22023');
  for(const role of ['anon','authenticated']){
    await db.exec('set local role '+role);
    await rejected(()=>view());
    await rejected(()=>access());
    await db.exec('reset role');
  }
  await db.exec('update private.school_year_context set enabled=false where school_id='+uuid(1));
  assert.deepEqual(await access(),{});
  assert.deepEqual((await analytics(16)).years,[]);
  await rejected(()=>view());
});

test('separate releases and units remain independently addressable with deterministic bounded pages',async()=>{
  await db.exec(`insert into curriculum_releases(id,subject_program_id,status,release_number)
    values (${uuid(750)},${uuid(81)},'retired',2);
    insert into curriculum_release_units values (${uuid(750)},${uuid(281)},'sample','Historical unit',1);
    insert into assessment_blueprints values (${uuid(751)},${uuid(750)},${uuid(281)},'diagnostic');`);
  await evidence(16,752,751);
  for(let i=0;i<19;i++){
    await db.exec(`insert into curriculum_release_units values (${uuid(750)},${uuid(770+i)},'unit${i}','Unit ${i}',${i+2});
      insert into assessment_blueprints values (${uuid(800+i)},${uuid(750)},${uuid(770+i)},'diagnostic');`);
    await evidence(16,850+i,800+i);
  }
  const first=await view(),last=await view(16,20);
  assert.equal(first.hasMore,true);
  assert.equal(first.rows.length,20);
  assert.deepEqual(await view(),first);
  assert.equal(last.hasMore,false);
  assert.equal(last.rows.length,1);
  assert.equal(last.offset,20);
  assert.equal(first.rows[1].unitTitle,'Historical unit');
  assert.equal(first.rows[1].releaseNumber,2);
  assert.equal(first.rows[1].mastered,0);
  assert.equal(new Set([...first.rows,...last.rows].map(r=>[r.releaseId,r.unitId].join('/'))).size,21);
  assert.deepEqual((await view(16,40)).rows,[]);
});

async function leave(membership=26,destination=null){
  const reviewed=await admin('preview_departure',id(membership),destination);
  assert.equal(reviewed.blocked,false);
  return admin('confirm_departure',id(membership),destination,reviewed.revision,id(950));
}

test('official departure retains only the student’s personal evidence with a history-only hint',async()=>{
  const own=await view();
  assert.equal((await leave()).status,'ended');
  await flush();
  await db.exec('set local role service_role');
  assert.deepEqual(await access(),{yearAccess:{actorId:id(16),historyOnly:true}});
  assert.deepEqual(await view(),{...own,scope:'history'});
  assert.deepEqual((await analytics(16)).years.map(y=>y.scope),['history']);
  assert.equal((await view(17)).rows[0].sessions,1);
  await rejected(()=>call('year_access',id(16),id(116),id(1)));
  await rejected(()=>call('year_workspace',id(16),id(116),id(1)));
  await rejected(()=>call('year_context',id(16),id(116),id(1),null));
  await db.exec('reset role');
  await db.exec("update profiles set account_status='suspended' where id="+uuid(16));
  await rejected(()=>view());
});

test('a transfer approved by both administrators separates former school evidence from new school access',async()=>{
  const old=await view();
  const offer=await leave(26,'TWO');
  assert.equal(offer.status,'offered');
  assert.deepEqual(await view(),old);
  const target=(name,...args)=>call(name,id(12),id(112),id(2),offer.caseId,id(65),...args);
  const {revision}=await target('preview_transfer');
  assert.equal((await target('accept_transfer',revision,id(951))).status,'accepted');
  await flush();
  assert.deepEqual(await access(),{yearAccess:{actorId:id(16),schoolId:id(2)}});
  const history=await analytics(16);
  assert.deepEqual(history.years.map(y=>[y.schoolId,y.scope]),[[id(1),'history'],[id(2),'current']]);
  assert.deepEqual(await view(),{...old,scope:'history'});
  assert.deepEqual((await analytics(16,2,33)).rows,[]);
  assert.deepEqual((await analytics(12,2,33)).rows,[]);
  await rejected(()=>view(12));
  await rejected(()=>analytics(11,2,33));
  await rejected(()=>call('year_workspace',id(16),id(116),id(1)));
});

test('a published placement without enrollment or work remains discoverable on departure',async()=>{
  const other=(name,...args)=>call(name,id(12),id(112),id(2),id(29),null,...args);
  const reviewed=await other('preview_departure');
  assert.equal((await other('confirm_departure',reviewed.revision,id(953))).status,'ended');
  assert.deepEqual((await analytics(19,2,33)).rows,[]);
  assert.equal((await access(19)).yearAccess.historyOnly,true);
  await db.exec('update private.school_year_context set enabled=false where school_id='+uuid(2));
  assert.deepEqual(await access(19),{});
  assert.deepEqual((await analytics(19)).years,[]);
});

test('legacy ended memberships without a matching official departure grant no former-school access',async()=>{
  // An already terminated membership from before adoption has no departure marker.
  await db.exec(`update private.school_year_context set enabled=false where school_id=${uuid(2)};
    update institutional_memberships set status='ended',valid_to=clock_timestamp(),
      ended_by=${uuid(12)},end_reason='transfer' where id=${uuid(29)};
    update private.school_year_context set enabled=true where school_id=${uuid(2)};`);
  assert.deepEqual(await access(19),{});
  assert.deepEqual((await analytics(19)).years,[]);
  await rejected(()=>analytics(19,2,33));
});

test('discovery paginates only visible years and excludes the draft',async()=>{
  const first=await analytics(11,1),last=await analytics(11,1,null,20);
  assert.equal(first.hasMore,true);
  assert.equal(last.hasMore,false);
  assert.equal(first.years.length,20);
  assert.equal(last.years.length,1);
  assert.equal(last.years[0].label,'Closed 20');
  assert.equal(new Set([...first.years,...last.years].map(y=>y.yearId)).size,21);
  assert.deepEqual((await analytics(16)).years.map(y=>y.yearId),[id(31)]);
  assert.deepEqual((await analytics(13,1)).years.map(y=>y.yearId),[id(31)]);
  assert.deepEqual((await analytics(14,1)).years,[]);
  assert.deepEqual((await analytics(19,1)).years,[]);
  await db.exec("update auth.sessions set aal='aal1' where id="+uuid(111));
  await rejected(()=>view(11));
});

test('command adapter binds the verified caller and restricts unscoped discovery to the learner',async()=>{
  const detail={action:'analytics',schoolId:id(1),yearId:id(31),offset:0};
  const discovery={...detail,schoolId:null,yearId:null};
  const person=(actor,role)=>({role,actorId:id(actor),sessionId:id(actor+100)});
  const student=person(16,'student');
  const rpc=async(name,args)=>{
    assert.equal(name,'service_year_analytics_185');
    assert.deepEqual(Object.keys(args),['p_actor','p_session','p_school','p_year','p_offset']);
    return {data:(await query(`select public.service_year_analytics_185(
      p_actor=>$1,p_session=>$2,p_school=>$3,p_year=>$4,p_offset=>$5) result`,Object.values(args)))[0].result};
  };
  await db.exec('set local role service_role');
  for(const identity of [student,person(11,'school_admin'),person(13,'teacher')]){
    const reply=await yearCommand(identity,detail,rpc);
    assert.equal(reply.status,200);
    assert.equal(reply.data.role,identity.role);
    assert.equal(reply.data.rows[0].sessions,identity.role==='student'?2:3);
  }
  assert.equal((await yearCommand(student,discovery,rpc)).data.years.length,1);
  for(const [actor,role] of [[11,'school_admin'],[13,'teacher']]){
    assert.equal((await yearCommand(person(actor,role),discovery,assert.fail)).status,400);
  }
  for(const fields of [{studentId:id(17)},{sessionId:id(117)},{actorId:id(17)},{role:'teacher'},
      {schoolId:null},{offset:0.5},{offset:-1},{offset:100001}]){
    assert.equal((await yearCommand(student,{...detail,...fields},assert.fail)).status,400);
  }
});
