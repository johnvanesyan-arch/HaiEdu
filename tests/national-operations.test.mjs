import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {nationalSchool,id,seedDirectory} from './fixtures/national-db.mjs';

const deny=(p,code='42501')=>assert.rejects(p,{code});
const changed=p=>deny(p,'PT409');
const invalid=p=>deny(p,'22023');
const write=(op,fields)=>({op,requestId:randomUUID(),...fields});
const incident=(regionId,decision,revision,kind='support')=>
  write('incident',{kind,regionId,decision,revision});
const drill=(passed,tables)=>write('recordDrill',{regionId:null,seconds:15,passed,tables});

test('regional incidents and recovery drills use the current, bounded support signal',async t=>{
  const {db,call,close}=await nationalSchool();
  t.after(close);
  const monitor=(actor=10,regionId=null)=>call(actor,{op:'operations',regionId});
  const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
  const support=(actor,school,action,fields)=>db.transaction(async tx=>{
    await tx.exec('set local role service_role');
    const [result]=(await tx.query('select public.service_beta_support_19($1,$2,$3,$4,$5) as item',
      [id(actor),id(actor+100),id(school),action,JSON.stringify({requestId:randomUUID(),...fields})])).rows;
    return result.item;
  });
  const move=(actor,school,action,{caseId,revision},rest={})=>support(actor,school,action,{caseId,revision,...rest});
  const events=()=>rows('select case_id,revision,action from private.beta_support_events_19 order by case_id,revision');

  await t.test('only the authorized service entrypoint can access operations',async()=>{
    for(const role of ['anon','authenticated','service_role']){
      for(const table of ['private.recovery_drills_26','private.operations_incidents_26']){
        const [grants]=await rows(`select relrowsecurity as rls,has_table_privilege($1,oid,
          'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') as granted from pg_class where oid=$2::regclass`,[role,table]);
        assert.deepEqual(grants,{rls:true,granted:false});
      }
      for(const f of ['operations_26(uuid,jsonb)','operations_snapshot_26(uuid,timestamptz)','guard_drills_26()']){
        const [grants]=await rows("select has_function_privilege($1,$2,'EXECUTE') as granted",[role,'private.'+f]);
        assert.equal(grants.granted,false);
      }
    }
    for(const actor of [11,12,13,16])await deny(monitor(actor));
    await deny(call(10,{op:'operations',regionId:null},111));
    await invalid(call(10,{op:'operations'}));
    await invalid(call(10,{op:'operations',regionId:null,schoolId:id(1)}));
    await changed(call(10,incident(null,'acknowledge',0)));
    await invalid(call(10,{...incident(null,'escalate',1),details:'free text'}));
  });

  const outage=await support(11,1,'supportOpen',{category:'outage'});
  await support(11,1,'supportOpen',{category:'access'});
  const technical=await support(12,2,'supportOpen',{category:'technical'});
  await move(12,2,'supportEscalate',technical);
  await t.test('unmapped urgent cases are included nationally, school-only reports remain local',async()=>{
    const {asOf,...board}=await monitor();
    assert.ok(Number.isFinite(Date.parse(asOf)));
    assert.deepEqual(board,{open:2,urgent:1,overdue:0,recovery:'missing',lastDrillAt:null,
      incidents:[],regionalEscalations:0,regionId:null});
  });

  const {regionA,regionB}=await seedDirectory(call);
  const grant=(membershipId,regionId)=>call(10,write('delegate',{membershipId:id(membershipId),regionId,days:3}));
  const {delegationId}=await grant(21,regionA);
  await grant(22,null);
  const ack=incident(regionA,'acknowledge',0);
  const elapsed=async interval=>{
    // A synthetic clock on the internal projection. No backdating of earlier cases.
    const [{n}]=await rows(`select (private.operations_snapshot_26($1,updated_at+$2::interval)->>'overdue')::int n
      from private.beta_support_cases_19 where id=$3`,[regionA,interval,outage.caseId]);
    return n;
  };

  await t.test('delegates see only their scope, without caller, case or student details',async()=>{
    await deny(monitor(11));
    await deny(monitor(11,regionB));
    await deny(call(11,incident(regionB,'acknowledge',0)));
    await changed(call(12,incident(regionB,'acknowledge',0)));
    await invalid(call(11,incident(regionA,'acknowledge',0,'recovery')));
    const {asOf,...board}=await monitor(11,regionA);
    assert.deepEqual(board,{open:1,urgent:1,overdue:0,recovery:null,lastDrillAt:null,
      incidents:[],regionalEscalations:0,regionId:regionA});
    assert.equal((await monitor(12,regionB)).urgent,0);
    assert.equal((await monitor(12)).open,2);
    assert.equal(await elapsed('14 minutes 59 seconds'),0);
    assert.equal(await elapsed('15 minutes'),1);
  });

  await t.test('one receipt per decision, no side effects on school cases, escalation reaches the national queue',async()=>{
    const before=await events();
    const first=await call(11,ack);
    assert.deepEqual(first,{regionId:regionA,kind:'support',status:'acknowledged',revision:1});
    assert.deepEqual((await monitor(11,regionA)).incidents,[first]);
    assert.deepEqual((await monitor(12)).incidents,[]);
    await changed(call(11,incident(regionA,'acknowledge',0)));
    await changed(call(11,incident(regionA,'resolve',1)));
    await changed(call(11,{...ack,decision:'escalate',revision:1}));
    const second=await call(11,incident(regionA,'escalate',1));
    assert.deepEqual(second,{...first,status:'escalated',revision:2});
    const national=await monitor(12);
    assert.equal(national.regionalEscalations,1);
    assert.deepEqual(national.incidents,[second]);
    assert.deepEqual((await monitor(12,regionB)).incidents,[]);
    assert.deepEqual(await call(11,ack),first);
    await changed(call(10,incident(regionA,'resolve',2)));
    assert.deepEqual(await events(),before);
  });

  await t.test('an investigation has a separate deadline, only a master can close an escalation once clear',async()=>{
    const work=await move(10,1,'supportClaim',outage);
    assert.equal(await elapsed('3 hours 59 minutes'),0);
    assert.equal(await elapsed('4 hours'),1);
    const resolved=await move(10,1,'supportResolve',work,{resolution:'restored'});
    assert.equal((await monitor(11,regionA)).open,0);
    await deny(call(11,incident(regionA,'resolve',2)));
    await deny(call(12,incident(regionA,'resolve',2)));
    const result=await call(10,incident(regionA,'resolve',2));
    assert.deepEqual(result,{regionId:regionA,kind:'support',status:'resolved',revision:3});
    assert.equal((await monitor(12)).regionalEscalations,0);
    await move(11,1,'supportReopen',resolved);
    assert.equal((await monitor(11,regionA)).urgent,1);
    assert.equal((await call(11,incident(regionA,'acknowledge',0))).revision,4);
    await changed(call(11,incident(regionA,'escalate',1)));
    await call(10,write('revoke',{delegationId}));
    await deny(call(11,ack));
    await deny(monitor(11,regionA));
  });

  await t.test('drill records are master-only, validated, append-only, replayable and distinct from incidents',async()=>{
    const failed=drill(false,0);
    await deny(call(12,failed));
    for(const fields of [{seconds:0},{seconds:86401},{tables:1000001},{passed:'true'},
      {passed:true,tables:0},{regionId:regionA},{notes:'free text'}])await invalid(call(10,{...failed,...fields}));
    const next=(actor,decision,n)=>call(actor,incident(null,decision,n,'recovery'));
    assert.equal((await next(12,'acknowledge',0)).status,'acknowledged');
    const receipt=await call(10,failed);
    assert.equal(receipt.recovery,'failed');
    assert.deepEqual(await call(10,failed),receipt);
    assert.equal((await monitor(12)).lastDrillAt,receipt.lastDrillAt);
    assert.equal((await next(12,'escalate',1)).status,'escalated');
    await changed(next(10,'resolve',2));
    const success=await call(10,drill(true,219));
    const national=await monitor(12);
    assert.equal(national.recovery,'passed');
    assert.equal(national.lastDrillAt,success.lastDrillAt);
    assert.equal((await monitor(12,regionB)).lastDrillAt,null);
    assert.equal((await next(10,'resolve',2)).status,'resolved');
    await changed(next(10,'acknowledge',0));
    assert.deepEqual(await call(10,failed),receipt);
    assert.equal((await monitor()).recovery,'passed');
    assert.deepEqual(await rows('select passed,seconds,tables from private.recovery_drills_26 order by sequence_no'),
      [{passed:false,seconds:15,tables:0},{passed:true,seconds:15,tables:219}]);
    const [aging]=await rows(`select
      private.operations_snapshot_26(null,recorded_at+interval '29 days')->>'recovery' as current_state,
      private.operations_snapshot_26(null,recorded_at+interval '30 days')->>'recovery' as expiry_state
      from private.recovery_drills_26 where passed`);
    assert.deepEqual(aging,{current_state:'passed',expiry_state:'stale'});
    for(const sql of ['delete from private.recovery_drills_26','update private.recovery_drills_26 set passed=true',
      'truncate private.recovery_drills_26'])await deny(db.exec(sql),'55000');
    await db.exec(readFileSync('supabase/releases/sprint-26/03-operations.sql','utf8'));
    assert.equal((await monitor()).recovery,'passed');
  });

  await t.test('a large forwarding queue retains a total and exposes its oldest twenty entries',async()=>{
    await db.exec(`with added as (
      insert into private.regions_26(name)
        select 'Synthetic '||n from generate_series(1,21) n returning id
    ) insert into private.operations_incidents_26(region_id,kind,status,revision,updated_at)
      select id,'support','escalated',2,now()-row_number() over ()*interval '1 minute' from added`);
    const list=await rows("select region_id from private.operations_incidents_26 where status='escalated' order by updated_at");
    const report=await monitor(12);
    assert.equal(report.regionalEscalations,21);
    assert.deepEqual(report.incidents.map(i=>i.regionId),list.slice(0,20).map(i=>i.region_id));
    assert.equal((await monitor(12,list[20].region_id)).incidents.length,1);
  });
});
