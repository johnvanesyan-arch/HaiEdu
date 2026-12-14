// Offline PostgreSQL 17.6. Rehearse the actual SQL package with production
// constraints and fictional identities. The inherited runner also transfers
// a learner, closes a placement, then restores in a second empty cluster.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {rehearseAI} from './ai-full.mjs';
import {id,nationalSQL} from './fixtures/national-db.mjs';
import {installNational} from './fixtures/national-full.mjs';

const digest=v=>createHash('sha256').update(v).digest('hex');
const source=nationalSQL();
const uid=n=>"'"+id(n)+"'";
const json=v=>"'"+JSON.stringify(v).replaceAll("'","''")+"'::jsonb";
const command=(who,c,session=who+100)=>`public.service_national_26(${uid(who)},${uid(session)},${json(c)})`;
const read=expr=>'set role service_role;select '+expr+';';
const directory={op:'directory'};
const national={op:'operations',regionId:null};
const schools=regionId=>({op:'schools',regionId,offset:0});
const directoryCall=command(10,directory);
const previous=(sql,school,category)=>JSON.parse(sql(read(
  `public.service_beta_support_19(${uid(school+10)},${uid(school+110)},${uid(school)},'supportOpen',
    ${json({category,requestId:id(26000+school)})})`)));

// Recover executable definitions, accepted roles and constraints in addition
// to row counts and data hashes. Never compare OIDs across clusters.
// Ask PostgreSQL to format constraints consistently. pg_dump expands BETWEEN
// into a pair of comparisons and the parser flattens redundant AND groups.
function catalog(sql){
  return digest(sql(`set search_path=pg_catalog;
    select oid::regprocedure,pg_get_functiondef(oid)
      from pg_proc where pronamespace in ('private'::regnamespace,'public'::regnamespace)
      and proname ~ '_26$' order by oid::regprocedure::text collate "C";
    select t.relname,c.conname,pg_get_constraintdef(c.oid,true)
      from pg_constraint c join pg_class t on c.conrelid=t.oid
      where t.relnamespace='private'::regnamespace and t.relname ~ '_26$'
      order by t.relname,c.conname;
    select t.relname,pg_get_triggerdef(g.oid)
      from pg_trigger g join pg_class t on g.tgrelid=t.oid
      where t.relnamespace='private'::regnamespace and t.relname ~ '_26$' and not g.tgisinternal
      order by t.relname,g.tgname;
    select indexdef from pg_indexes where schemaname in ('public','private')
      and (tablename ~ '_26$' or indexname ~ '_26$') order by schemaname,indexname;`));
}

let drills=0;
await rehearseAI(async({sql,race,denied,fingerprint,boardA})=>{
  const invoke=(c,who=10)=>JSON.parse(sql(read(command(who,c))));
  const refuse=(who,c,status='42501')=>denied('service_role',command(who,c),status);
  const simultaneous=(first,second,expected,who=10,other=who)=>
    race(read(command(who,first)),'\\set VERBOSITY verbose\n'+read(command(other,second)),expected);
  let counter=26100;
  const write=(op,fields)=>({op,requestId:id(++counter),...fields});
  const open=previous(sql,1,'outage');
  previous(sql,2,'access'); // A local issue stays private to the second school.
  const before=fingerprint().split('\n');
  const names=new Set(before.map(row=>row.split('|')[0]));
  assert.equal(names.size,208);
  installNational(sql,source);
  const installed=fingerprint().split('\n');
  const added=installed.map(row=>row.split('|')[0]).filter(table=>!names.has(table));
  const unchanged=()=>assert.deepEqual(fingerprint().split('\n').filter(row=>names.has(row.split('|')[0])),before);
  assert.equal(added.length,10);
  assert.ok(added.every(name=>/^private\.[a-z0-9_]+_26$/.test(name)));
  unchanged();
  const definitions=catalog(sql);
  console.log('PASS Sprint 26 first install, preserved',names.size,'prior tables, added',added.length,'private tables');

  function grants(){
    assert.equal(sql(`select count(*) from pg_proc p where pronamespace in ('public'::regnamespace,'private'::regnamespace)
      and proname ~ '_26$' and (has_function_privilege('anon',oid,'EXECUTE')
        or has_function_privilege('authenticated',oid,'EXECUTE'))`),'0');
    assert.equal(sql(`select pronamespace::regnamespace,proname,prosecdef from pg_proc p
      where pronamespace in ('public'::regnamespace,'private'::regnamespace)
        and proname ~ '_26$' and has_function_privilege('service_role',oid,'EXECUTE')
      order by proname`),'private|national_26|t\npublic|service_national_26|f');
    assert.equal(sql(`select count(distinct t.oid),bool_and(t.relrowsecurity
        and not has_table_privilege(r,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
        and not has_any_column_privilege(r,t.oid,'SELECT,INSERT,UPDATE,REFERENCES'))
      from pg_class t cross join unnest(array['anon','authenticated','service_role']) r
      where t.relnamespace='private'::regnamespace and t.relkind='r' and t.relname ~ '_26$'`),added.length+'|t');
    assert.equal(sql(`select bool_and(not has_sequence_privilege(r,
        'private.recovery_drills_26_sequence_no_seq','USAGE,SELECT,UPDATE'))
      from unnest(array['anon','authenticated','service_role']) r`),'t');
    sql([
      denied('anon',directoryCall),denied('authenticated',directoryCall),
      denied('service_role',command(10,directory,111)),
      ...[13,16,18].map(who=>refuse(who,directory)),
      'begin;',`update auth.sessions set not_after=now()-interval '1 minute' where id=${uid(110)};`,
      refuse(10,directory),'rollback;',
      'begin;',`update auth.sessions set aal='aal1' where id=${uid(110)};`,
      refuse(10,directory),'rollback;',
    ].join('\n'));
  }
  grants();
  assert.equal(invoke(directory).unmapped,2);
  assert.equal(invoke(directory,11).scope,'none');
  sql(refuse(11,national));

  const first=write('createRegion',{name:'North'});
  const [north,retry]=await simultaneous(first,first);
  assert.deepEqual(north,retry);
  const regionId=north.regionId;
  const south=invoke(write('createRegion',{name:'South'})).regionId;
  assert.notEqual(regionId,south);
  sql(refuse(10,{...first,name:'Different'},'PT409'));
  invoke(write('linkSchool',{schoolId:id(1),regionId}));
  invoke(write('linkSchool',{schoolId:id(2),regionId:south}));
  const grant=()=>write('delegate',{membershipId:id(21),regionId,days:10});
  const assign=grant();
  await simultaneous(assign,grant(),/PT409/);
  const original=invoke(assign);
  invoke(write('delegate',{membershipId:id(22),regionId:null,days:3}));
  const northOps={op:'operations',regionId};
  function scopeChecks(){
    assert.equal(invoke(directory).unmapped,0);
    assert.equal(invoke(directory,11).scope,'regional');
    assert.equal(invoke(directory,12).scope,'national');
    assert.deepEqual(invoke(schools(regionId),11).schools.map(s=>s.id),[id(1)]);
    assert.deepEqual(invoke(schools(null),12).schools.map(s=>s.id).sort(),[id(1),id(2)]);
    sql([
      refuse(11,schools(null)),refuse(11,schools(south)),refuse(11,national),refuse(12,first),
      // A delegated administrator is never a substitute for the last
      // active school or master administrator.
      ...[10,11,12].map(n=>`do $guard$ begin
        update public.profiles set account_status='suspended' where id=${uid(n)};
        raise exception 'last administrator was lost' using errcode='XX000';
      exception when sqlstate 'P0001' then
        if sqlerrm<>'last_active_${n===10?'':'school_'}admin_protected' then raise; end if;
      end $guard$;`),
      // A national grant cannot open a different school administrator's workspace.
      denied('service_role',`public.service_year_workspace_185(${uid(12)},${uid(112)},${uid(1)})`),
      denied('service_role',`public.service_beta_support_19(${uid(12)},${uid(112)},${uid(1)},
        'supportList',${json({offset:0})})`),
      'begin;',`update auth.sessions set aal='aal1' where id=${uid(111)};`,
      refuse(11,northOps),'rollback;',
    ].join('\n'));
  }
  scopeChecks();
  console.log('PASS serialized retries, competing delegation, hierarchy, role, school, session and AAL2 checks');

  const year=Number(sql(`select extract(year from starts_on) from public.academic_years where id='${boardA.yearId}'`));
  const analytics={op:'analytics',year,regionId:null};
  assert.equal(invoke(analytics).state,'pending');
  const publish=()=>write('publishSnapshot',{year});
  const snapshot=publish();
  await simultaneous(snapshot,publish(),/PT409/);
  const stats=invoke(analytics);
  assert.equal(stats.state,'suppressed');
  assert.equal(invoke(snapshot).asOf,stats.asOf);
  function privacy(){
    assert.deepEqual(invoke(analytics,12),stats);
    const region=invoke({...analytics,regionId},11);
    for(const report of [region,stats]){
      assert.equal(report.state,'suppressed');
      assert.deepEqual([report.schools,report.learners,report.participation],[null,null,null]);
    }
    sql([refuse(11,analytics),refuse(12,publish())].join('\n'));
  }
  privacy();
  console.log('PASS publication race, small-cohort suppression and regional read limits');

  const selector={schoolId:id(1),releaseId:boardA.releaseId};
  const curriculum={op:'curriculum',...selector};
  const decision=(action,current=invoke(curriculum))=>write('control',{...selector,decision:action,revision:current.revision});
  assert.equal(invoke(curriculum).source,'unseen');
  assert.equal(invoke(decision('observe')).source,'current');
  const staged=invoke(decision('stage'));
  assert.equal(staged.stage,'pilot');
  assert.deepEqual(staged.effective,[selector.releaseId]);
  const other={...curriculum,schoolId:id(2)};
  assert.deepEqual(invoke(other).effective,[]);
  const pause=decision('pause',staged);
  await simultaneous(pause,decision('promote',staged),/PT409/);
  assert.equal(invoke(pause).stage,'paused');
  assert.deepEqual(invoke(curriculum).effective,[]);
  assert.equal(invoke(decision('resume')).stage,'pilot');
  const promote=decision('promote');
  assert.equal(invoke(promote).stage,'national');
  function baseline(){
    for(const query of [curriculum,other]){
      const state=invoke(query);
      assert.deepEqual(state.baseline,[selector.releaseId]);
      assert.deepEqual(state.effective,state.baseline);
      assert.equal(state.source,'current');
    }
    sql([refuse(12,curriculum),refuse(12,promote)].join('\n'));
  }
  baseline();
  console.log('PASS synthetic release, competing pause and promotion, resume and national baseline');

  const monitor=invoke(national,12);
  assert.deepEqual([monitor.open,monitor.urgent,monitor.recovery],[1,1,'missing']);
  const unlinked=invoke({...national,regionId:south},12);
  assert.equal(unlinked.open,0);
  const active=invoke(northOps,11);
  assert.equal(active.urgent,1);
  assert.equal(active.recovery,null);
  assert.ok(!JSON.stringify(active).includes(open.caseId));
  const incident=(decision,revision)=>write('incident',{regionId,kind:'support',decision,revision});
  const ack=incident('acknowledge',0);
  await simultaneous(ack,incident('acknowledge',0),/PT409/,11);
  const response=invoke(ack,11);
  assert.equal(response.status,'acknowledged');
  const alert=incident('escalate',response.revision);
  const forwarded=invoke(alert,11);
  assert.equal(forwarded.status,'escalated');
  // A waiting replay must see the revocation after acquiring the shared
  // hierarchy lock. The same membership's replacement grant cannot replay it.
  await simultaneous(write('revoke',{delegationId:original.delegationId}),alert,/42501/,10,11);
  assert.equal(invoke(directory,11).scope,'none');
  const replacement=invoke(grant());
  assert.notEqual(replacement.delegationId,original.delegationId);
  sql(refuse(11,alert,'PT409'));
  assert.equal(invoke(national).regionalEscalations,1);
  assert.equal(sql('select count(*) from private.national_receipts_26'),'16');
  console.log('PASS urgent support, competing acknowledgement, escalation, revocation during replay and replacement grant');

  unchanged();
  // A command authorized on arrival must roll back if its session expires
  // while waiting on the directory. Only the fixture changes Auth rows.
  const originalDirectory=invoke(directory);
  const beforeWithdrawal=fingerprint().split('\n');
  const late=write('createRegion',{name:'Withdrawn'});
  const withdraw=`select pg_advisory_xact_lock(hashtextextended('national26:directory',0));
    update auth.sessions set not_after=now()-interval '1 minute' where id=${uid(110)};`;
  await race(withdraw,'\\set VERBOSITY verbose\n'+read(command(10,late)),/42501/);
  sql(`update auth.sessions set not_after=null where id=${uid(110)}`);
  assert.deepEqual(invoke(directory),originalDirectory);
  // The two synthetic Auth writes legitimately attest their locks under
  // Sprint 18. Verify every other table, including all application data.
  const changed=fingerprint().split('\n').filter((line,i)=>line!==beforeWithdrawal[i]);
  assert.deepEqual(changed.map(row=>row.split('|')[0]),['private.ct_gate_registry']);
  console.log('PASS withdrawal during lock wait left no region or receipt');

  const populated=fingerprint();
  installNational(sql,source);
  assert.equal(fingerprint(),populated);
  assert.equal(catalog(sql),definitions);
  console.log('PASS populated reinstallation preserved data, functions, constraints, indexes and triggers');
  let started;
  return ()=>{
    const tables=fingerprint().split('\n').length;
    assert.equal(tables,installed.length);
    assert.equal(catalog(sql),definitions);
    grants();
    scopeChecks();
    privacy();
    baseline();
    assert.deepEqual(invoke(first),north);
    sql(refuse(11,alert,'PT409'));
    assert.equal(invoke(national).regionalEscalations,1);
    assert.equal(invoke(national).recovery,'missing');
    if(started===undefined){
      started=performance.now();
      console.log('PASS governance, published snapshot and escalation survived transfer and departure');
      return;
    }
    // The parent compares every data hash again after these checks. Only
    // attest the drill on the recovered copy, inside a rolled-back smoke test.
    const seconds=Math.max(1,Math.ceil((performance.now()-started)/1000));
    const drill=write('recordDrill',{regionId:null,passed:true,seconds,tables});
    const resolve=incident('resolve',forwarded.revision);
    const change=(action,revision,extra={})=>read(
      `public.service_beta_support_19(${uid(10)},${uid(110)},${uid(1)},'${action}',
        ${json({caseId:open.caseId,revision,requestId:id(++counter),...extra})})`);
    const lines=sql([
      'begin;',refuse(12,drill),refuse(10,resolve,'PT409'),
      change('supportClaim',open.revision),
      change('supportResolve',open.revision+1,{resolution:'restored'}),
      refuse(11,resolve),read(command(10,resolve)),
      read(command(10,drill)),read(command(10,national)),'rollback;',
    ].join('\n'));
    const [claimed,fixed,closed,receipt,panel]=lines.split('\n').map(v=>JSON.parse(v));
    assert.deepEqual([claimed.status,fixed.status,closed.status],['investigating','resolved','resolved']);
    assert.deepEqual([panel.open,panel.urgent,panel.regionalEscalations],[0,0,0]);
    assert.equal(receipt.recovery,'passed');
    assert.equal(panel.recovery,'passed');
    assert.ok(receipt.lastDrillAt);
    assert.equal(panel.lastDrillAt,receipt.lastDrillAt);
    assert.equal(invoke(national).recovery,'missing');
    assert.equal(invoke(national).regionalEscalations,1);
    drills++;
    console.log('PASS recovered grants, scopes, reports, decisions, retries, incident and rolled-back master drill',JSON.stringify({tables,seconds}));
  };
});
assert.equal(drills,1);
assert.equal(digest(source),digest(nationalSQL()),'Sprint 26 SQL changed during rehearsal');
console.log('PASS Sprint 26 SQL SHA-256',digest(source));
