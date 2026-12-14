// Isolated policy projection over fictional publications and assignments.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {id,nationalSchool,seedDirectory} from './fixtures/national-db.mjs';

const deny=(promise,code='42501')=>assert.rejects(promise,{code});
const select=(release=381,school=1)=>({op:'curriculum',releaseId:id(release),schoolId:id(school)});
const command=({releaseId,schoolId,revision},decision)=>({op:'control',requestId:randomUUID(),
  releaseId,schoolId,revision,decision});

test('curriculum decisions preserve publication gates, national defaults and human control',async t=>{
  const {db,close,call}=await nationalSchool();
  t.after(()=>close());
  const read=async sql=>(await db.query(sql)).rows;
  const history=()=>read('select * from private.curriculum_events_26 order by programme_id,seq');
  const view=(...args)=>call(10,select(...args));
  const decide=(state,decision)=>call(10,command(state,decision));
  const published=()=>Promise.all(['public.curriculum_releases','public.curriculum_release_gate_checks',
    'private.active_curriculum_release_units','public.curriculum_release_units','public.institutional_class_enrollments',
    'public.learning_sessions','public.attempts'].map(table=>read('select * from '+table+' r order by to_jsonb(r)')));
  const original=await published();
  const testCall=async(tx,c)=>(await tx.query('select public.service_national_26($1,$2,$3) as v',
    [id(10),id(110),JSON.stringify(c)])).rows[0].v;

  await t.test('master membership is checked even for read-only inventory and regional or national delegates',async()=>{
    const {regionA}=await seedDirectory(call);
    await call(10,{op:'delegate',requestId:randomUUID(),membershipId:id(21),regionId:regionA,days:7});
    await call(10,{op:'delegate',requestId:randomUUID(),membershipId:id(22),regionId:null,days:7});
    const list={op:'releases',offset:0};
    const {releases,hasMore}=await call(10,list);
    assert.equal(hasMore,false);
    assert.deepEqual(releases.map(r=>r.releaseId),[381,382,383,384,391].map(id));
    assert.deepEqual(releases[0],{releaseId:id(381),subject:'Մաթեմատիկա',grade:7,number:1,units:1});
    assert.deepEqual((await call(10,{...list,offset:4})).releases,[releases.at(-1)]);
    const snapshot=await view();
    assert.deepEqual(snapshot,{schoolId:id(1),releaseId:id(381),revision:snapshot.revision,version:0,stage:'none',source:'unseen',
      schools:1,classes:2,units:1,baseline:[],effective:[],addition:false,actions:['observe']});
    assert.match(snapshot.revision,/^[a-f0-9]{64}$/);
    const first=command(snapshot,'observe');
    for(const actor of [11,12,13,16]){
      for(const request of [list,select(),first])await deny(call(actor,request));
    }
    for(const patch of [{decision:'publish'},{revision:0},{schoolId:null},{source:'current'},{scope:'master'}])
      await deny(call(10,{...first,...patch}),'22023');
    await deny(view(380));
    await deny(view(381,9));
    await deny(decide(snapshot,'stage'),'PT409');
    await deny(decide(snapshot,'allow'),'PT409');
    assert.deepEqual(await history(),[]);
  });

  await t.test('fresh observations bind the source and impact and cannot skip the pilot',async()=>{
    const proposal=command(await view(),'observe');
    const observed=await call(10,proposal);
    assert.deepEqual(await call(10,proposal),observed);
    await deny(call(10,{...proposal,decision:'stage'}),'PT409');
    assert.equal(observed.source,'current');
    assert.deepEqual(observed.actions,['stage']);
    await deny(decide(observed,'promote'),'PT409');
    await deny(call(10,{...command(observed,'stage'),schoolId:id(2)}),'PT409');
    // The ordinary class suspension also ends enrollments. Roll back the
    // entire synthetic change after checking its effect on the proposal.
    await deny(db.transaction(async tx=>{
      await tx.exec("update public.classes set is_active=false where id='"+id(2401)+"'");
      assert.equal((await testCall(tx,select())).classes,1);
      await testCall(tx,command(observed,'stage'));
    }),'PT409');
    assert.equal((await history()).length,1);
  });

  await t.test('a pause withholds the pilot and a changed official record blocks resumption and promotion',async()=>{
    const staged=await decide(await view(),'stage');
    assert.equal(staged.version,1);
    assert.equal(staged.stage,'pilot');
    assert.deepEqual(staged.effective,[id(381)]);
    assert.deepEqual((await view(381,2)).effective,[]);
    await deny(decide(await view(381,2),'promote'),'PT409');
    const paused=await decide(staged,'pause');
    assert.deepEqual(paused.effective,[]);
    await deny(decide(staged,'promote'),'PT409');
    await deny(decide(paused,'promote'),'PT409');
    const resumed=await decide(paused,'resume');
    assert.deepEqual(resumed.effective,[id(381)]);
    await db.exec("update public.curriculum_source_documents set version_label='2' where id='"+id(42381)+"'");
    const changed=await view();
    assert.equal(changed.source,'changed');
    assert.deepEqual(changed.effective,[]);
    await deny(decide(resumed,'promote'),'PT409');
    await deny(decide(changed,'promote'),'PT409');
    await deny(decide(changed,'observe'),'PT409');
    const rolledBack=await decide(changed,'rollback');
    assert.equal(rolledBack.stage,'rolledBack');
    const restaged=await decide(await decide(rolledBack,'observe'),'stage');
    assert.equal(restaged.version,2);
    const national=await decide(restaged,'promote');
    assert.deepEqual(national.baseline,[id(381)]);
    assert.deepEqual((await view(381,2)).effective,[id(381)]);
    const observations=(await history()).filter(e=>e.decision==='observe');
    assert.equal(observations.length,2);
    assert.notEqual(observations[0].source_digest,observations[1].source_digest);
  });

  await t.test('new schools inherit national policy, additions are scoped and cannot replace it',async()=>{
    await db.exec("insert into public.schools values ('"+id(3)+"','Synthetic','THREE')");
    assert.deepEqual((await view(381,3)).effective,[id(381)]);
    assert.deepEqual((await view(382,3)).baseline,[]);
    assert.deepEqual((await view(383,3)).baseline,[]);
    const extra=await decide(await view(391),'observe');
    await deny(call(11,command(extra,'allow')));
    const approved=await decide(extra,'allow');
    assert.equal(approved.addition,true);
    assert.deepEqual(approved.effective,[id(381),id(391)]);
    assert.deepEqual(approved.baseline,[id(381)]);
    assert.deepEqual((await view(391,2)).effective,[id(381)]);
    await deny(decide(await view(),'remove'),'PT409');
    await deny(decide(await view(391,2),'remove'),'PT409');
    assert.deepEqual((await decide(approved,'remove')).effective,[id(381)]);
    const approvedAgain=await decide(await view(391),'allow');
    const second=await decide(await decide(approvedAgain,'stage'),'promote');
    assert.deepEqual(second.baseline,[id(381),id(391)]);
    assert.equal(second.addition,false);
    assert.deepEqual((await view(381,3)).effective,[id(381),id(391)]);
    const restored=await decide(second,'rollback');
    assert.deepEqual(restored.effective,[id(381)]);
    assert.deepEqual((await view(391,2)).effective,[id(381)]);
    assert.deepEqual(await published(),original);
  });

  await t.test('expired, missing, mismatched or inactive publication evidence never becomes effective',async()=>{
    const prior=await view();
    const changes=[
      "update public.curriculum_authorities set lifecycle_status='retired'",
      "update public.curriculum_frameworks set effective_to=current_date-1",
      "update public.curriculum_releases set effective_from=current_date+1",
      "update public.curriculum_source_documents set verification_status='provisional'",
      "update public.curriculum_source_documents set revision_status='superseded'",
      "update public.curriculum_source_documents set grade_id='"+id(42)+"' where document_type='grade_programme'",
      "delete from public.curriculum_release_gate_checks where gate_code='external_sme_approved'",
      "delete from public.curriculum_release_gate_checks where gate_code='content_qa_passed'",
      'delete from public.curriculum_release_reconciliations',
      "update public.curriculum_reconciliation_runs set status='pending'",
      "update public.curriculum_releases set status='retired'",
      'delete from private.active_curriculum_release_units'
    ];
    for(const change of changes){
      await db.transaction(async tx=>{
        await tx.exec(change);
        const result=await testCall(tx,select());
        assert.equal(result.source,'unavailable',change);
        assert.deepEqual(result.baseline,[id(381)]);
        assert.deepEqual(result.effective,[]);
        assert.deepEqual(result.actions,['rollback']);
        await tx.rollback();
      });
    }
    assert.deepEqual(await view(),prior);
  });

  await t.test('an active replacement cannot displace the national unit as a local exception',async()=>{
    await db.transaction(async tx=>{
      // Model a new externally governed publication for the very same unit.
      // The old baseline remains until an explicit rollback, even when the
      // formerly selected release is no longer available for delivery.
      await tx.exec(`
        update public.curriculum_releases set status='retired' where id='${id(381)}';
        update private.active_curriculum_release_units set curriculum_release_id='${id(391)}' where unit_id='${id(281)}';
        update public.curriculum_release_units set unit_id='${id(281)}' where curriculum_release_id='${id(391)}';
        update public.curriculum_release_reconciliations set unit_id='${id(281)}' where curriculum_release_id='${id(391)}';
        update public.curriculum_reconciliation_runs set unit_id='${id(281)}' where id='${id(43391)}';`);
      const change=await testCall(tx,select(391));
      assert.deepEqual(change.baseline,[id(381)]);
      assert.deepEqual(change.effective,[]);
      const next=await testCall(tx,command(change,'observe'));
      assert.equal(next.source,'current');
      assert.deepEqual(next.actions,[]);
      const current=await testCall(tx,select());
      const rollback=await testCall(tx,command(current,'rollback'));
      assert.deepEqual(rollback.baseline,[]);
      const candidate=await testCall(tx,select(391));
      assert.deepEqual(candidate.actions,['stage']);
      await tx.rollback();
    });
  });

  await t.test('inventory is bounded to 20 releases and preserves exact next-page order',async()=>{
    await db.transaction(async tx=>{
      await tx.exec(`insert into public.curriculum_releases(subject_program_id,status,activated_at,release_number)
        select '${id(81)}','pilot',now(),n from generate_series(10,30) n`);
      const first=await testCall(tx,{op:'releases',offset:0});
      const last=await testCall(tx,{op:'releases',offset:20});
      assert.equal(first.hasMore,true);
      assert.equal(first.releases.length,20);
      assert.equal(last.hasMore,false);
      assert.equal(last.releases.length,6);
      const ids=[...first.releases,...last.releases].map(row=>row.releaseId);
      assert.deepEqual(ids,[...new Set(ids)].sort());
      await tx.rollback();
    });
  });

  await t.test('audit rows survive reinstall and the service has no direct access to private decisions',async()=>{
    const before=await history();
    await db.exec(readFileSync('supabase/releases/sprint-26/02-curriculum.sql','utf8'));
    assert.deepEqual(await history(),before);
    for(const statement of ['update private.curriculum_events_26 set version=9','delete from private.curriculum_events_26',
      'truncate private.curriculum_events_26'])await deny(db.exec(statement),'55000');
    for(const role of ['anon','authenticated','service_role']){
      const [row]=await read("select has_table_privilege('"+role+"','private.curriculum_events_26','SELECT,INSERT,UPDATE,DELETE') access,"+
        "has_function_privilege('"+role+"','private.curriculum_26(uuid,jsonb)','execute') run");
      assert.deepEqual(row,{access:false,run:false});
    }
    assert.deepEqual(await published(),original);
  });
});
