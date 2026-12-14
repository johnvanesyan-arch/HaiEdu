// Real committed races on an isolated PostgreSQL instance with synthetic data.
import assert from 'node:assert/strict';
import {withYearPostgres} from './fixtures/year-races.mjs';
import {transitionSQL} from './fixtures/year-transitions-db.mjs';
await withYearPostgres(async({sql,uuid,race})=>{
  sql(transitionSQL);
  const ids=(...args)=>args.map(uuid).join(',');
  const action=(fn,args)=>`set role service_role; select public.service_${fn}_185(${args});`;
  const a=ids(11,111,1),b=ids(12,112,2);
  const departure=(member,req,school='null')=>{
    const args=a+','+uuid(member)+','+school;
    const p=JSON.parse(sql(action('preview_departure',args)));
    assert.equal(p.blocked,false);
    return action('confirm_departure',args+",'"+p.revision+"',"+uuid(req));
  };
  const prepare=(id,req)=>{
    const args=b+",'"+id+"',"+uuid(65);
    const r=JSON.parse(sql(action('preview_transfer',args)));
    return action('accept_transfer',args+",'"+r.revision+"',"+uuid(req));
  };
  const offer=departure(27,710,"'TWO'");
  const [first,second]=await race(offer,offer);
  assert.deepEqual(first,second);
  assert.equal(sql('select count(*) from private.school_transfers_185;'),'1');
  console.log('PASS concurrent origin requests record one offer');
  const cancel=action('cancel_transfer',a+",'"+first.caseId+"',"+uuid(711));
  await race(cancel,prepare(first.caseId,712),/transition_unavailable/);
  assert.equal(sql("select status from institutional_memberships where id="+uuid(27)),'active');
  console.log('PASS cancellation prevents a waiting destination from accepting');
  const next=JSON.parse(sql(departure(27,713,"'TWO'")));
  const accept=prepare(next.caseId,714);
  const [committed,repeated]=await race(accept,accept);
  assert.deepEqual(committed,repeated);
  assert.equal(sql("select count(*) from institutional_memberships where person_id="+uuid(17)+" and status='active'"),'1');
  assert.equal(sql("select count(*) from private.progression_audit where event='transfer_received'"),'1');
  console.log('PASS concurrent acceptance preserves one identity and one destination membership');

  const create=n=>action('create_subject_classroom',ids(n,n+100,1,31,81)+",'A'");
  await race(departure(23,715),create(13),/classroom_teacher_unavailable|classroom_unavailable/);
  assert.equal(sql("select count(*) from teacher_assignments where teacher_membership_id="+uuid(23)),'0');
  console.log('PASS teacher offboarding wins against waiting classroom creation');
  sql(create(14));
  sql(action('approve_placement_subject',a+','+ids(71,51)));
  const deliver=action('reconcile_placement_subjects',ids(1,31,61,51)+',50');
  await race(deliver,departure(26,716),/transition_changed/);
  assert.equal(sql("select count(*) from institutional_class_enrollments where status='active'"),'1');
  console.log('PASS a just-delivered enrollment invalidates the reviewed departure count');
  const session="insert into learning_sessions(school_id,student_id,academic_year_id,status) values("+ids(1,16,31)+",'active');";
  await race(departure(26,717),session,/transition_unavailable/);
  assert.equal(sql("select count(*) from institutional_class_enrollments where status='active'"),'0');
  assert.equal(sql('select count(*) from learning_sessions'),'0');
  console.log('PASS departure wins against a delayed learning-session insert');

  const late=JSON.parse(sql(departure(28,718,"'TWO'")));
  const receive=prepare(late.caseId,719);
  const p=JSON.parse(sql(action('preview_progression',a+','+uuid(32)+",'[]'")));
  const plan=a+",'"+p.planId+"'", signature=plan+",'"+p.revision+"'";
  sql(action('confirm_progression',signature+',false'));
  sql(action('stage_progression',plan+','+uuid(720)+',50'));
  await race(action('activate_progression',signature),receive,/transition_changed/);
  assert.equal(sql("select school_id from institutional_memberships where person_id="+uuid(18)+" and status='active'"),uuid(1).slice(1,-1));
  console.log('PASS origin rollover invalidates a waiting acceptance without changing identity');
});
