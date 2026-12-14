import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {yearCommand} from '../supabase/releases/sprint-18-5/year-commands.mjs';
import {database,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

const sql=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const identity=n=>({actorId:id(n),sessionId:id(n+100),role:n<13?'school_admin':n<16?'teacher':'student'});
const request=(action,params={})=>({action,schoolId:id(1),...params});
let db;
before(async()=>{
  db=await database();
  await db.exec(sql('02-progression')+sql('02-setup')+classroomSQL+sql('04-enrollment')+sql('05-year-context'));
});
after(async()=>{await db?.close()});
beforeEach(()=>db.exec('begin; set local role service_role'));
afterEach(()=>db.exec('rollback'));

// Check every named argument against actual PostgreSQL signatures.
async function rpc(name,args) {
  assert.match(name,/^service_[a-z_]+_185$/);
  const names=Object.keys(args);
  assert.ok(names.every(n=>/^p_[a-z_]+$/.test(n)));
  const params=names.map((n,i)=>n+' => $'+(i+1)).join(',');
  await db.exec('savepoint call_service');
  try{
    const {rows}=await db.query('select public.'+name+'('+params+') v',
      names.map(key=>key==='p_choices'?JSON.stringify(args[key]):args[key]));
    return {data:rows[0].v};
  }catch(error){
    await db.exec('rollback to call_service');
    return {error};
  }finally{await db.exec('release call_service')}
}
async function run(n,action,params,status=200){
  const result=await yearCommand(identity(n),request(action,params),rpc);
  assert.equal(result.status,status,action+' '+result.error);
  return result.data;
}

test('only the exact human request shape and verified actor can reach a year service',async()=>{
  const valid={yearId:id(31),programmeId:id(81),designation:'A'};
  let calls=0;
  const unexpected=async()=>{calls++;return {data:true}};
  const attempt=(n,action,params)=>yearCommand(identity(n),request(action,params),unexpected);
  for(const patch of [{teacherId:id(14)},{actorId:id(13)},{sessionId:id(113)},{name:'Custom'},
      {schoolId:null},{designation:'Ա'},{designation:' A'},{designation:'a'},{designation:'F'}])
    assert.equal((await attempt(13,'createClassroom',{...valid,...patch})).status,400);
  for(const choices of [[{placementId:id(71),outcome:'transfer'}],[{placementId:id(71),subjectIds:[id(51),id(51)]}],
    [{placementId:id(71)},{placementId:id(71)}],[{placementId:id(71),outcome:'leave',targetClassId:id(62)}],
    [{placementId:id(71),override:true}],[{placementId:id(71),outcome:'unknown'}]])
    assert.equal((await attempt(11,'preview',{yearId:id(32),choices})).status,400);
  for(const action of ['__proto__','constructor','reconcile','service_reconcile_placement_subjects_185'])
    assert.equal((await attempt(11,action)).status,400);
  assert.equal((await attempt(16,'createClassroom',valid)).status,403);
  assert.equal((await attempt(13,'approveSubject',{placementId:id(71),subjectId:id(51)})).status,403);
  assert.equal((await attempt(11,'setupYear',{label:'Next',startsOn:'2028-02-31',endsOn:'2028-10-01'})).status,400);
  assert.equal((await attempt(11,'confirm',{planId:id(90),revision:'b'.repeat(64),preserveUnfinished:'false'})).status,400);
  assert.equal((await attempt(11,'stage',{planId:id(90),requestId:id(91),limit:251})).status,400);
  assert.equal(calls,0);
});

test('school setup and current placement retain school and session checks inside SQL',async()=>{
  const context=request('context',{historyYearId:null});
  assert.equal((await run(16,'context',{historyYearId:null})).summary.grade,7);
  await run(19,'context',{historyYearId:null},403);
  await run(12,'claims',{status:'open',after:null},403);
  const mismatch=await yearCommand({...identity(16),sessionId:id(117)},context,rpc);
  assert.deepEqual(mismatch,{status:403,error:'year_unavailable'});
  const {rows}=await db.query("select (current_date+265)::text a,(current_date+629)::text b");
  const year=await run(11,'setupYear',{label:'Next',startsOn:rows[0].a,endsOn:rows[0].b});
  assert.equal(year.yearId,id(32));
  const group=await run(11,'setupClass',{yearId:id(32),gradeId:id(42),designation:'A',sourceClassId:id(61)});
  assert.equal(group.schoolClassId,id(62));
  assert.ok(await run(11,'approveSubject',{placementId:id(71),subjectId:id(51)}));
});

test('reviewed progression, cancellation, receipt retry and history work through the adapter',async()=>{
  const choices=[{placementId:id(72),outcome:'pending'}];
  const draft=await run(11,'preview',{yearId:id(32),choices});
  await run(11,'withdraw',{planId:draft.planId});
  const {planId,revision}=await run(11,'preview',{yearId:id(32),choices});
  assert.equal((await run(11,'page',{planId,after:null})).length,3);
  await run(11,'confirm',{planId,revision:'b'.repeat(64),preserveUnfinished:false},409);
  await run(11,'confirm',{planId,revision,preserveUnfinished:false});
  const batch={planId,requestId:id(201),limit:100};
  assert.deepEqual(await run(11,'stage',batch),await run(11,'stage',batch));
  assert.equal((await run(11,'activate',{planId,revision})).yearId,id(32));
  assert.equal((await run(16,'context',{historyYearId:id(31)})).readOnly,true);
  assert.equal((await run(17,'context',{historyYearId:null})).summary.placement,'pending');
});

test('only an own-school admin can inspect and resolve a competing classroom request',async()=>{
  const target={yearId:id(31),programmeId:id(81),designation:'A'};
  assert.equal((await run(13,'createClassroom',target)).status,'created');
  const conflict=await run(14,'createClassroom',target);
  assert.deepEqual(Object.keys(conflict).sort(),['caseId','status']);
  const {caseId}=conflict;
  assert.equal((await run(11,'claims',{status:'open',after:null}))[0].id,caseId);
  await run(12,'reviewClaim',{caseId},403);
  const {revision}=await run(11,'reviewClaim',{caseId});
  assert.equal((await run(11,'resolveClaim',{caseId,revision,decision:'retain',reason:'Reviewed assignment'})).status,'retain');
});

test('provider diagnostics stay internal and an uncertain result is never retried automatically',async()=>{
  let calls=0;
  for(const error of [{code:'XX000',message:'private server detail'},null]){
    const result=await yearCommand(identity(11),request('context',{historyYearId:null}),async()=>{
      calls++;
      if(error)return {error};
      throw Error('lost acknowledgement');
    });
    assert.deepEqual(result,{status:503,error:'year_service_unavailable'});
  }
  assert.equal(calls,2);
});
