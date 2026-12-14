// Local only. Reuse both schools in the populated PostgreSQL 17.6 rehearsal.
// The candidate is installed only after a submission and its reassessment.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {rehearseIntervention} from './intervention-full.mjs';

const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const uid=n=>quote(id(n));
const json=v=>quote(JSON.stringify(v))+'::jsonb';
const digest=v=>createHash('sha256').update(v).digest('hex');
const packageSql=()=>['00-context','01-ledger']
  .map(name=>readFileSync('supabase/releases/sprint-25/'+name+'.sql','utf8')).join('');
const source=packageSql();

export const rehearseAI=extend=>rehearseIntervention(async fixture=>{
  const {sql,race,denied,fingerprint,boardA,boardB,planId,followupId,openId}=fixture;
  const scope=({yearId,assignmentId,releaseId})=>({yearId,assignmentId,releaseId});
  const a=scope(boardA),b=scope(boardB);
  const context=(actor,selector,school=2,owner=actor)=>
    `public.service_ai_context_25(${uid(actor)},${uid(owner+100)},${uid(school)},${json(selector)})`;
  const ledger=(actor,cmd,school=2,owner=actor)=>
    `public.service_ai_ledger_25(${uid(actor)},${uid(owner+100)},${uid(school)},${json(cmd)})`;
  const read=expr=>'set role service_role;select '+expr+';';
  const invoke=expr=>JSON.parse(sql(read(expr)));
  const refuse=(expr,status)=>denied('service_role',expr,status);
  const collide=(first,second,state)=>race(read(first),'\\set VERBOSITY verbose\n'+read(second),new RegExp(state));
  const apply=()=>sql('set client_min_messages=warning;\n'+source);
  const student={task:'hint',planId};
  const second={task:'explanation',planId:followupId};
  const author={...b,task:'author',skillId:id(801)};
  const feedback={...b,task:'feedback',planId};
  const summary={...b,task:'summary'};
  const drafts={op:'drafts',...b};
  const active=context(19,student);
  const idea=context(15,author);
  const list=ledger(15,drafts);

  // Create a synthetic guide through the existing authoring workflow. This
  // fixture is separate from AI, which cannot alter the governed guide.
  const tip='Սկզբում առանձնացրու խնդրի տվյալները։';
  const content={titleHy:'Ուղեցույց',strategyHy:'Կարդա պայմանը։',hint1Hy:tip,
    hint2Hy:'Ստուգիր քայլերը։',workedExampleHy:'Օրինակ'};
  const actor=`'{}','Synthetic fixture',${uid(10)},'admin','aal2'`;
  const guide=invoke(`public.service_create_remediation_guide_draft('skill',${uid(801)},null,'synthetic',
    ${json(content)},${actor})`);
  const transition=(v,status)=>`public.service_append_remediation_guide_authoring_version(
    'skill',${quote(guide.guideSourceId)},${v},${quote(status)},
    (select content_snapshot from public.remediation_guide_authoring_versions where id=${quote(guide.id)}),${actor})`;
  invoke(transition(1,'review'));

  const original=fingerprint().split('\n');
  const existing=()=>fingerprint().split('\n').filter(row=>!row.startsWith('private.ai_'));
  apply();
  assert.deepEqual(existing(),original);
  console.log('PASS Sprint 25 installed without changing',original.length,'prior tables');
  assert.equal(invoke(active).tip,null);
  invoke(transition(2,'published'));
  assert.equal(invoke(active).tip,tip);
  const initial=existing();
  console.log('PASS first hint available only after synthetic AAL2 publication');

  function grants(){
    assert.equal(sql(`select count(*) from pg_proc where pronamespace in ('private'::regnamespace,'public'::regnamespace)
      and proname ~ '_25$' and (has_function_privilege('anon',oid,'EXECUTE')
        or has_function_privilege('authenticated',oid,'EXECUTE'))`),'0');
    assert.equal(sql(`select string_agg(proname,',' order by proname) from pg_proc
      where pronamespace='public'::regnamespace and proname ~ '_25$'
        and has_function_privilege('service_role',oid,'EXECUTE') and not prosecdef`),
      'service_ai_context_25,service_ai_ledger_25');
    assert.equal(sql(`select bool_and(c.relrowsecurity and not has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
      from pg_class c cross join unnest(array['anon','authenticated','service_role']) r
      where c.relnamespace='private'::regnamespace and c.relkind='r' and c.relname ~ '^ai_.*_25$'`),'t');
    sql([
      ...['anon','authenticated'].flatMap(role=>[active,idea,list].map(expr=>denied(role,expr))),
      refuse(context(19,student,1)),refuse(context(19,student,2,16)),refuse(context(16,student)),
      ...[10,12,19].flatMap(n=>[refuse(context(n,author)),refuse(ledger(n,drafts))]),
      refuse(context(13,author)),refuse(context(15,{...author,yearId:a.yearId})),refuse(context(15,author,1)),
      refuse(context(15,{...author,skillId:id(999)})),refuse(ledger(13,drafts,1)),refuse(ledger(15,drafts,2,13)),
      'begin;',`update auth.sessions set not_after=now()-interval '1 minute';`,
      refuse(active),refuse(idea),refuse(list),'rollback;',
      'begin;',`update private.school_year_context set enabled=false where school_id=${uid(2)};`,
      refuse(active),refuse(idea),refuse(list),'rollback;',
    ].join('\n'));
  }
  grants();
  sql(refuse(context(16,{task:'explanation',planId:openId},1)));
  sql(refuse(context(13,{...a,task:'feedback',planId:openId},1)));
  const hint=invoke(active),explanation=invoke(context(19,second)),aggregate=invoke(context(15,feedback));
  assert.deepEqual([hint.correct,hint.total,hint.missed],[1,2,1]);
  assert.deepEqual([explanation.correct,explanation.total,explanation.missed],[1,1,0]);
  assert.deepEqual([aggregate.submitted,aggregate.assigned,aggregate.correct,aggregate.total],[1,1,1,2]);
  const focus=invoke(context(15,{...author,task:'remediation'}));
  assert.equal(focus.skill,hint.skill);
  for(const packet of [hint,explanation,aggregate,focus,invoke(idea),invoke(context(15,summary))]){
    assert.match(packet.scopeKey,/^[0-9a-f]{64}$/);
    assert.doesNotMatch(JSON.stringify(packet),/Learner |Practice |Variant |response|answer|option|[a-f0-9]{8}-[a-f0-9]{4}-/i);
  }
  assert.deepEqual(invoke(active),hint);
  assert.notEqual(hint.scopeKey,explanation.scopeKey);
  console.log('PASS grants, current role, school, assignment, submission state and minimal context');

  let counter=25000;
  const request=()=>id(++counter);
  function reserve(who,selector){
    const evidence=invoke(context(who,selector));
    return {op:'reserve',requestId:request(),selector,scopeKey:evidence.scopeKey,revision:digest(JSON.stringify(evidence))};
  }
  const finish=(cmd,text)=>({...cmd,op:'finish',text});
  const total=()=>Number(sql('select count(*) from private.ai_requests_25'));
  const teacher=cmd=>ledger(15,cmd);
  const learner=cmd=>ledger(19,cmd);
  const authoring=reserve(15,author);
  sql(refuse(teacher({...authoring,scopeKey:'0'.repeat(64)}),'PT409'));
  await collide(teacher(authoring),teacher(authoring),'PT409');
  assert.equal(total(),1);
  const originalText='Նկարագրեք խնդրի լուծման առաջին քայլը։';
  const complete=teacher(finish(authoring,originalText));
  const [receipt,duplicate]=await race(read(complete),read(complete));
  assert.deepEqual(duplicate,receipt);
  assert.equal(receipt.state,'done');
  assert.equal(receipt.draft.status,'pending');
  assert.equal(receipt.draft.original,originalText);
  assert.equal(invoke(teacher(authoring)).text,originalText);
  sql(refuse(teacher(finish(authoring,'Այլ բովանդակություն։')),'PT409'));
  assert.equal(total(),1);
  console.log('PASS overlapping duplicate reserve and finish charged once and produced one pending draft');

  const editedText='Նկարագրեք առաջին քայլը և հիմնավորեք ձեր ընտրությունը։';
  const review=(decision,revision=1,text='')=>({op:'review',...b,decision,revision,text,reason:'Հստակեցրել եմ հարցը։',
    requestId:request(),draftId:receipt.draft.id});
  const edit=review('edit',1,editedText);
  sql(refuse(teacher({...edit,reason:''}),'22023'));
  await collide(teacher(edit),teacher(review('keep')),'PT409');
  const changed=invoke(teacher(edit)).draft;
  assert.equal(changed.revision,2);
  assert.equal(changed.status,'pending');
  assert.equal(changed.text,editedText);
  assert.equal(changed.original,originalText);
  const kept=invoke(teacher(review('keep',2))).draft;
  assert.equal(kept.status,'kept');
  assert.equal(kept.revision,3);
  assert.deepEqual(invoke(list).drafts,[kept]);
  assert.deepEqual(invoke(ledger(13,{...a,op:'drafts'},1)).drafts,[]);
  assert.equal(total(),1);
  console.log('PASS competing draft reviews, stale revision, immutable original and private teacher retention');

  // Only the last place in each limit is open. Start the second call while
  // the first still owns the counter and observe a lock wait before commit.
  const set=values=>sql('update private.ai_policy_25 set '+values);
  const spent=()=>JSON.parse(sql(`select jsonb_object_agg(kind||'-'||right(owner_id::text,2),jsonb_build_array(calls,cost))
    from private.ai_counters_25`));
  set('actor_calls=2');
  const fail=reserve(15,summary);
  await collide(teacher(fail),teacher(reserve(15,feedback)),'PT429');
  assert.equal(invoke(teacher({...fail,op:'fail'})).state,'failed');
  sql(refuse(teacher(reserve(15,summary)),'PT429'));
  assert.equal(total(),2);
  set('actor_calls=24,school_calls=3');
  const own=reserve(19,student);
  await collide(learner(own),teacher(reserve(15,feedback)),'PT429');
  const answer=invoke(learner(finish(own,'Նայի՛ր սկզբնական տվյալներին։')));
  assert.equal(answer.state,'done');
  assert.equal(answer.remaining,0);
  set('school_calls=200,school_cost=8');
  const last=reserve(15,feedback);
  await collide(teacher(last),learner(reserve(19,second)),'PT429');
  const completed=invoke(teacher(finish(last,'Դիտարկեք սխալները միասին։')));
  assert.equal(completed.remaining,0);
  assert.equal(total(),4);
  assert.deepEqual(spent(),{'actor-15':[3,6],'actor-19':[1,2],'school-02':[4,8]});
  sql(refuse(learner(reserve(19,second)),'PT429'));
  assert.deepEqual(invoke(learner(own)),answer);
  console.log('PASS independent actor, school and simulated cost races, failed work charged, refused calls rolled back');

  // A policy change while the charge is blocked must also invalidate the
  // request, even though the policy was sufficient when first checked.
  set('school_cost=12');
  const limitChange=`select calls from private.ai_counters_25
      where kind='actor' and owner_id=${uid(15)} for update;
    update private.ai_policy_25 set actor_calls=3;`;
  await race(limitChange,'\\set VERBOSITY verbose\n'+read(teacher(reserve(15,summary))),/42501/);
  assert.equal(total(),4);
  set('actor_calls=24,school_cost=8');
  const cancel={...b,op:'cancel',requestId:request(),planId,revision:3,reason:'Synthetic withdrawal'};
  sql([
    'begin;',read(`public.service_intervention_245(${uid(15)},${uid(115)},${uid(2)},${json(cancel)})`),
    refuse(active),refuse(learner(own)),refuse(teacher(last)),'rollback;',
    'begin;',read(transition(3,'archived')),refuse(learner(own),'PT409'),'rollback;',
  ].join('\n'));
  assert.deepEqual(invoke(learner(own)),answer);
  console.log('PASS lower limit during a pending charge, assignment cancellation and archived hint block stale output');

  // The other school still has its own counter. Keep the nondefault price
  // and cap in place through a second installation and fresh restore.
  set('unit_cost=3');
  const other={...a,task:'summary'};
  const allowed=invoke(context(13,other,1));
  const separate={op:'reserve',selector:other,scopeKey:allowed.scopeKey,
    revision:digest(JSON.stringify(allowed)),requestId:request()};
  assert.equal(invoke(ledger(13,separate,1)).remaining,1);
  sql([
    'begin;',`update public.profiles set account_status='suspended' where id=${uid(13)};`,
    refuse(ledger(13,finish(separate,'Ստուգեք կատարված աշխատանքները։'),1)),'rollback;',
    'begin;',`update private.ai_policy_25 set enabled=false;`,
    refuse(teacher(authoring)),refuse(learner(own)),refuse(list),'rollback;',
    'begin;',`update private.ai_requests_25 set started_at=clock_timestamp()-interval '3 minutes'
      where request_id=${quote(separate.requestId)};`,
    refuse(ledger(13,finish(separate,'Ստուգեք կատարված աշխատանքները։'),1),'PT409'),'rollback;',
  ].join('\n'));
  assert.equal(invoke(ledger(13,{...separate,op:'fail'},1)).state,'failed');
  assert.deepEqual(existing(),initial,'AI must leave every prior table unchanged');
  const populated=fingerprint();
  apply();
  assert.equal(fingerprint(),populated);
  console.log('PASS separate school capacity, revoked completion, disabled mode, expiry and populated reinstallation');

  // Later candidates can verify both the original and the restored database.
  const verify=await extend?.(fixture);
  return ()=>{
    grants();
    assert.equal(total(),5);
    assert.deepEqual(invoke(list).drafts,[kept]);
    assert.deepEqual(invoke(active),hint);
    assert.deepEqual(invoke(learner(own)),answer);
    assert.deepEqual(spent(),{'actor-15':[3,6],'actor-19':[1,2],'school-02':[4,8],'actor-13':[1,3],'school-01':[1,3]});
    const usage=JSON.parse(sql('select jsonb_agg(to_jsonb(t)) from private.ai_usage_25 t'));
    assert.ok(usage.every(row=>Object.keys(row).sort().join(',')==='calls,cost,day,state,task'));
    assert.equal(usage.reduce((sum,row)=>sum+row.calls,0),5);
    assert.equal(usage.reduce((sum,row)=>sum+row.cost,0),11);
    assert.equal(usage.filter(row=>row.state==='failed').reduce((sum,row)=>sum+row.calls,0),2);
    console.log('PASS permissions, private draft, student replay, usage and policy boundaries');
    verify?.();
  };
}).then(()=>{
  assert.equal(digest(source),digest(packageSql()),'Sprint 25 candidate changed during rehearsal');
  console.log('PASS Sprint 25 SQL SHA-256',digest(source));
});

if(process.argv[1]===fileURLToPath(import.meta.url))await rehearseAI();
