import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {aiSchool,practice} from './fixtures/ai25.mjs';
import {interventionScope as scope} from './fixtures/interventions.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

const summary={task:'summary',...scope};
const author={task:'author',...scope,skillId:id(781)};
const drafts={op:'drafts',...scope};
const original='Առաջարկվող աշխատանք\nՀամեմատեք ձեր մոտեցումները։';
const edited='Համեմատեք ձեր մոտեցումները և բացատրեք ընտրությունը։';
const review=(draft,decision,text='')=>({op:'review',...scope,draftId:draft.id,
  revision:draft.revision,decision,text,reason:'Ճշտել եմ ձևակերպումը։',requestId:randomUUID()});
const deny=(attempt,code='42501')=>assert.rejects(attempt,{code});

test('AI admission, receipts and isolated teacher review survive retries and changing limits',async t=>{
  const school=await aiSchool();
  t.after(()=>school.close());
  const {db}=school;
  const call=(cmd,n=13,fn='ledger',session=n+100,school=1)=>db.transaction(async tx=>{
    await tx.exec('set local role service_role');
    const result=await tx.query('select public.service_ai_'+fn+'_25($1,$2,$3,$4::jsonb) as result',
      [id(n),id(session),id(school),JSON.stringify(cmd)]);
    return result.rows[0].result;
  });
  const read=async(query,values=[])=>(await db.query(query,values)).rows;
  const requests=async()=>(await read('select count(*)::int n from private.ai_requests_25'))[0].n;
  const counters=()=>read('select kind,owner_id,calls,cost from private.ai_counters_25 order by kind,owner_id');
  const policy=values=>db.exec('update private.ai_policy_25 set '+values);
  const ticket=async(selector,n=13)=>({op:'reserve',requestId:randomUUID(),selector,
    revision:'b'.repeat(64),scopeKey:(await call(selector,n,'context')).scopeKey});
  const finish=(packet,text=original)=>({...packet,op:'finish',text});
  const s=await ticket(summary);

  await t.test('only the server RPC can act, and altering ledger metadata is never an option',async()=>{
    const tables=await read(`select relname,relrowsecurity,relkind from pg_class
      where relnamespace='private'::regnamespace and relname like 'ai%25' and relkind in ('r','v')
      and not has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')`);
    for(const part of ['policy','requests','counters','reviews','usage'])
      assert.ok(tables.some(r=>r.relname==='ai_'+part+'_25'&&(r.relrowsecurity||r.relkind==='v')));
    for(const patch of [{op:'bill'},{selector:{...summary,prompt:'foo'}},{requestId:null},{scopeKey:'bad'},
      {revision:2},{unit_cost:0},{status:'done'},{remaining:30},{selector:{...summary,task:'drafts'}},
      {provider:'any'},{text:'foo'},{op:'fail',error:'do not log'}])
      await deny(call({...s,...patch}),'22023');
    for(const actor of [11,12,14,2501])await deny(call(s,actor));
    await deny(call(s,13,'ledger',114));
    await deny(call(s,13,'ledger',113,2));
    await deny(call({...s,scopeKey:'a'.repeat(64)}),'PT409');
    await deny(call(finish(s)),'PT409');
    assert.equal(await requests(),0);
    assert.deepEqual(await counters(),[]);
  });

  await t.test('reservation is bound to task and input digest, failed attempts and expired leases still count',async()=>{
    assert.deepEqual(await call(s),{state:'reserved',remaining:23});
    await deny(call(s),'PT409');
    await deny(call({...s,revision:'c'.repeat(64)}),'PT409');
    await deny(call({...await ticket(author),requestId:s.requestId}),'PT409');
    const failure={...s,op:'fail'};
    const receipt=await call(failure);
    assert.deepEqual(receipt,{state:'failed',remaining:23});
    assert.deepEqual(await call(failure),receipt);
    await deny(call(finish(s)),'PT409');
    await deny(call(s),'PT409');
    const stale=await ticket(summary);
    assert.equal((await call(stale)).remaining,22);
    await db.query(`update private.ai_requests_25 set started_at=clock_timestamp()-interval '125 seconds'
      where request_id=$1`,[stale.requestId]);
    await deny(call(finish(stale)),'PT409');
    await deny(call(stale),'PT409');
    assert.equal(await requests(),2);
    assert.deepEqual(await counters(),[
      {kind:'actor',owner_id:id(13),calls:2,cost:4},{kind:'school',owner_id:id(1),calls:2,cost:4}]);
    const audit=await read('select * from private.ai_usage_25 order by state');
    assert.deepEqual(audit.map(r=>r.state),['expired','failed']);
    for(const row of audit)assert.deepEqual(Object.keys(row).sort(),['calls','cost','day','state','task']);
  });

  await t.test('admission uses the most restrictive remaining budget, preserving prior price and rolling back a partial charge',async()=>{
    const {planId}=await practice(db,{submitted:true});
    const student=await ticket({task:'hint',planId},2501);
    const other=await ticket(summary);
    await policy('actor_calls=2');
    await deny(call(other),'PT429');
    await policy('actor_calls=24,school_calls=3,unit_cost=3,school_cost=6');
    const before=await counters();
    await deny(call(student,2501),'PT429');
    assert.deepEqual(await counters(),before);
    await policy('school_cost=7');
    assert.deepEqual(await call(student,2501),{state:'reserved',remaining:0});
    const receipt=await call(finish(student),2501);
    assert.equal(receipt.remaining,0);
    await policy('school_cost=100');
    await deny(call(other),'PT429');
    assert.deepEqual(await call(student,2501),receipt);
    const spent=await counters();
    assert.deepEqual(spent.find(r=>r.kind==='school'),{kind:'school',owner_id:id(1),calls:3,cost:7});
    assert.deepEqual(spent.find(r=>r.owner_id===id(13)),before.find(r=>r.kind==='actor'));
    await policy('enabled=false');
    await deny(call(student,2501));
    await deny(call(drafts));
    await deny(call(other));
    await policy('enabled=true,actor_calls=50,school_calls=200,unit_cost=2,school_cost=300');
    await db.exec("update public.profiles set account_status='suspended' where id='"+id(2501)+"'");
    try{await deny(call(student,2501))}
    finally{await db.exec("update public.profiles set account_status='active' where id='"+id(2501)+"'")}
  });

  await t.test('generation creates only pending private drafts, edits require meaningful reasons and decisions stay immutable',async()=>{
    const create=await ticket(author);
    await call(create);
    const spent=await counters();
    for(const value of [null,'','  ','\n',1,'a\tb','\u2066a','x'.repeat(1401)])
      await deny(call(finish(create,value)),'22023');
    assert.deepEqual(await call(drafts),{drafts:[],hasMore:false});
    const created=await call(finish(create));
    const {draft}=created;
    assert.equal(draft.revision,1);
    assert.equal(draft.original,original);
    assert.equal(draft.status,'pending');
    assert.deepEqual(await call(finish(create)),created);
    await deny(call(finish(create,edited)),'PT409');
    const edit=review(draft,'edit',edited);
    for(const patch of [{decision:'publish'},{revision:0},{revision:1.2},{reason:'   '},
      {reason:null},{text:original},{text:' '},{reason:'\n.'},{reason:'a'.repeat(301)},
      {text:'a'.repeat(1401)},{decision:'keep',text:'malformed'},{draftId:null},{schoolId:id(1)}])
      await deny(call({...edit,...patch}),'22023');
    await deny(call({...edit,requestId:create.requestId}),'PT409');
    await deny(call(edit,2501));
    await deny(call(edit,14));
    const changed=await call(edit);
    assert.deepEqual(changed.draft,{...draft,status:'pending',revision:2,text:edited,reason:edit.reason});
    await deny(call({...edit,reason:'Changed'}),'PT409');
    await deny(call(review(draft,'keep')),'PT409');
    const {draft:kept}=await call(review(changed.draft,'keep'));
    assert.equal(kept.status,'kept');
    assert.equal(kept.revision,3);
    assert.deepEqual(await call(edit),changed);
    assert.deepEqual(await call(create),{...created,draft:kept});
    await deny(call({...await ticket(author),requestId:edit.requestId}),'PT409');
    await deny(call(review(kept,'reject')),'PT409');
    await deny(db.exec("update private.ai_reviews_25 set reason='mutated'"),'55000');
    await deny(db.exec('delete from private.ai_reviews_25'),'55000');
    assert.deepEqual(await read('select decision,body from private.ai_reviews_25 order by revision'),[
      {decision:'create',body:original},{decision:'edit',body:edited},{decision:'keep',body:edited}]);
    assert.deepEqual(await counters(),spent);
  });

  await t.test('a withdrawn source invalidates pending draft review, completion, cached results and listing',async()=>{
    const source=await ticket(author);
    await call(source);
    const current=await call(finish(source));
    const inFlight=await ticket(author);
    await call(inFlight);
    const edit=review(current.draft,'reject');
    await db.exec("update public.assessment_pool_items set enabled=false where item_id='"+id(4011)+"'");
    try{
      await deny(call(edit));
      await deny(call(finish(inFlight)),'PT409');
      await deny(call(source),'PT409');
      assert.deepEqual(await call(drafts),{drafts:[],hasMore:false});
    }finally{
      await db.exec("update public.assessment_pool_items set enabled=true where item_id='"+id(4011)+"'");
    }
    const rejected=await call(edit);
    assert.equal(rejected.draft.status,'rejected');
    await deny(call(review(rejected.draft,'keep')),'PT409');
    assert.deepEqual(await call(edit),rejected);
    assert.equal((await call({...inFlight,op:'fail'})).state,'failed');
  });

  await t.test('paged draft listing is stable, read-only and preserved on reinstall',async()=>{
    for(const offset of [null,-1,1.2,10001,'1'])await deny(call({...drafts,offset}),'22023');
    const shape=await ticket(author);
    for(let n=0;n<19;n++){
      const next={...shape,requestId:randomUUID()};
      await call(next);
      await call(finish(next,'Վարժանք '+n));
    }
    const before=await counters();
    const first=await call(drafts),last=await call({...drafts,offset:20});
    assert.equal(first.hasMore,true);
    assert.equal(first.drafts.length,20);
    assert.equal(last.hasMore,false);
    assert.equal(last.drafts.length,1);
    assert.equal(new Set([...first.drafts,...last.drafts].map(r=>r.id)).size,21);
    assert.equal(first.drafts[0].text,'Վարժանք 18');
    await db.exec(readFileSync('supabase/releases/sprint-25/01-ledger.sql','utf8'));
    assert.deepEqual(await call(drafts),first);
    assert.deepEqual(await counters(),before);
    assert.equal((await read('select actor_calls from private.ai_policy_25'))[0].actor_calls,50);
  });
});
