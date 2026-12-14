import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id, schemaSQL, foundationSQL } from './fixtures/year-lifecycle-db.mjs';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const IDs = (...numbers) => numbers.map(id);
const sqlId = n => "'" + id(n) + "'";
const plan = `insert into private.progression_plans(id,school_id,source_year_id,target_year_id,source_revision,created_by)
  values ($1,$2,$3,$4,1,$5)`;
const choice = `insert into private.progression_decisions(plan_id,school_id,source_year_id,target_year_id,
  source_placement_id,student_id,student_membership_id,outcome,target_school_class_id,subject_ids)
  values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`;
const placement = `insert into private.school_placements(id,school_id,academic_year_id,school_class_id,
  student_id,student_membership_id,created_by,source_placement_id,plan_id)
  values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`;
const batch = `insert into private.progression_batches(id,plan_id,school_id,request_id,item_count,created_by)
  values ($1,$2,$3,$4,1,$5)`;
const draft = IDs(201,1,31,32,11);
const promote = [...IDs(201,1,31,32,71,16,26),'promote',id(62),IDs(51,52)];
const staged = IDs(75,1,32,62,16,26,11,71,201);

test('Sprint 18.5 additive schema can roll back before enablement and preserves the previous year', async t => {
  const db = new PGlite({ extensions:{ btree_gist, pgcrypto } });
  t.after(() => db.close());
  await db.exec(schemaSQL);
  await db.exec(`
    insert into schools values (${sqlId(1)},'Fixture','FIX');
    insert into profiles(id,role) values (${sqlId(11)},'school_admin');
    insert into academic_years(id,school_id,label,starts_on,ends_on,status,created_by)
      values (${sqlId(31)},${sqlId(1)},'Original',current_date-1,current_date+1,'active',${sqlId(11)});
    insert into institutional_memberships(school_id,person_id,role,status,valid_from)
      values (${sqlId(1)},${sqlId(11)},'school_admin','active',now());
    insert into learning_sessions(status,school_id,academic_year_id)
      values ('completed',${sqlId(1)},${sqlId(31)});`);
  const snapshot = async () => (await db.query(`select
      (select jsonb_agg(a) from academic_years a) as years,
      (select jsonb_agg(p) from profiles p) as accounts,
      (select jsonb_agg(m) from institutional_memberships m) as members,
      (select jsonb_agg(s) from learning_sessions s) as sessions,
      (select jsonb_agg(e order by e.id) from academic_identity_events e) as audits`)).rows;
  const originals = await snapshot();
  assert.match(foundationSQL,/commit;\s*$/);
  await db.exec(foundationSQL.replace(/commit;\s*$/,''));
  assert.deepEqual(await snapshot(), originals);
  assert.equal((await db.query('select * from private.school_year_context')).rows.length,0);
  await db.exec(`insert into private.school_year_context(school_id,current_year_id) values (${sqlId(1)},${sqlId(31)})`);
  assert.equal((await db.query('select enabled from private.school_year_context')).rows[0].enabled,false);
  await db.exec('rollback');
  assert.deepEqual(await snapshot(), originals);
  const [after] = (await db.query(`select to_regclass('private.school_year_context') as context,
    to_regclass('institutional_membership_identity_185') as membership_index`)).rows;
  assert.deepEqual(after, {context:null,membership_index:null});
});

test('Sprint 18.5 placement, authority, provenance and staging invariants', async t => {
  const db = await database();
  t.after(() => db.close());
  const rows = async (sql,args=[]) => (await db.query(sql,args)).rows;
  async function isolated(name,fn) {
    await t.test(name,async () => {
      await db.exec('begin');
      try {await fn();} finally {await db.exec('rollback');}
    });
  }
  async function denied(sql,args,code) {
    await db.exec('savepoint denied');
    await assert.rejects(rows(sql,args), e => e.code === code);
    await db.exec('rollback to savepoint denied; release savepoint denied');
  }

  await isolated('no direct privileges, including for a service client with RLS bypass', async () => {
    const [guard] = await rows(`select count(*)::int as total, bool_and(c.relrowsecurity) as protected
      from pg_class c where c.relnamespace = 'private'::regnamespace and c.relkind='r'`);
    assert.deepEqual(guard,{total:10,protected:true});
    for (const role of ['anon','authenticated','service_role']) {
      const [g] = await rows(`select
        bool_or(has_table_privilege($1,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) as direct,
        has_function_privilege($1,'private.assert_year_actor_185(uuid,uuid)','execute') as helper
        from pg_class c where c.relnamespace='private'::regnamespace and c.relkind in ('r','v')`,[role]);
      assert.deepEqual(g, {direct:false,helper:false});
    }
  });
  await isolated('live session for this actor, elevated school authority, no implicit scope', async () => {
    const auth='select private.assert_year_actor_185($1,$2)';
    await rows(auth,IDs(11,111));
    const [scope]=await rows(`select private.active_school_admin_14b($1,$2) as own,
      private.active_school_admin_14b($1,$3) as other`,IDs(11,1,2));
    assert.deepEqual(scope,{own:true,other:false});
    await denied(auth,IDs(11,112),'42501');
    await denied(auth,IDs(18,118),'42501');
    await rows("update auth.sessions set aal='aal1' where id in ($1,$2)",IDs(111,113));
    await denied(auth,IDs(11,111),'42501');
    await rows(auth,IDs(13,113));
    await rows("update auth.sessions set not_after=now()-interval '1 second' where id=$1",IDs(113));
    await denied(auth,IDs(13,113),'42501');
    await rows("update auth.users set banned_until=now()+interval '1 day' where id=$1",IDs(12));
    await denied(auth,IDs(12,112),'42501');
    await rows('update auth.users set deleted_at=now() where id=$1',IDs(14));
    await denied(auth,IDs(14,114),'42501');
    await rows('update auth.users set is_anonymous=true where id=$1',IDs(15));
    await denied(auth,IDs(15,115),'42501');
  });
  await isolated('only one ordinary group per year, grade and A–E designation', async () => {
    const group = `insert into private.school_classes(school_id,academic_year_id,grade_id,created_by,designation)
      values ($1,$2,$3,$4,$5)`;
    for (const text of ['a','Ա','F',' A','A ','Ａ','A1','']) {
      await denied(group,[...IDs(1,31,41,11),text],'23514');
    }
    await denied(group,[...IDs(1,31,41,11),'A'],'23505');
    await denied(group,[...IDs(1,33,41,11),'C'],'23503');
    for (const letter of 'BCDE') await rows(group,[...IDs(1,31,41,11),letter]);
    await denied('update private.school_year_context set current_year_id=$1 where school_id=$2',IDs(33,1),'23503');
    await denied('update private.school_class_continuations set target_school_class_id=$1',IDs(66),'23503');
    await denied('update private.school_class_continuations set target_school_class_id=$1',IDs(61),'23503');
  });
  await isolated('same names remain separate, membership identity and role cannot be substituted', async () => {
    const roster=await rows('select student_id from private.current_school_placements_185 where school_id=$1 order by student_id',IDs(1));
    assert.deepEqual(roster.map(r=>r.student_id),IDs(16,17,18));
    assert.equal((await rows('select * from institutional_class_enrollments')).length,0);
    for (const [p,m] of [[16,26],[17,26],[13,23],[19,29]]) {
      if (p===16) await denied(placement,[...IDs(80,1,31,61,p,m,11),null,null],'23505');
      else await denied(placement,[...IDs(80,1,32,63,p,m,11),null,null],'23503');
    }
    await denied('update institutional_memberships set person_id=$1 where id=$2',IDs(15,26),'23503');
    await rows('update private.school_placements set ended_at=now() where id=$1',IDs(71));
    assert.equal((await rows('select id from private.current_school_placements_185 where student_id=$1',IDs(16))).length,0);
    await rows(placement,[...IDs(80,1,31,61,16,26,11),null,null]);
    assert.equal((await rows('select * from private.school_placements where student_id=$1',IDs(16))).length,2);
  });
  await isolated('exact plan, placement, identity and subject set are required', async () => {
    await denied(plan,IDs(201,1,31,34,11),'23503');
    await rows(plan,draft);
    for (const [idx,value,sqlstate] of [
      [4,id(72),'23503'],[6,id(28),'23503'],[7,'leave','23514'],[8,id(66),'23503'],
      [9,IDs(51,51),'23505'],[9,IDs(501),'23503'],[9,[null],'23502']
    ]) await denied(choice,promote.with(idx,value),sqlstate);
    await rows(choice,promote);
    assert.deepEqual((await rows('select subject_id from private.progression_decision_subjects order by subject_id'))
      .map(row=>row.subject_id),IDs(51,52));
    await rows('update private.progression_decisions set subject_ids=$1',[IDs(52)]);
    assert.deepEqual(await rows('select subject_id from private.progression_decision_subjects'),[{subject_id:id(52)}]);
    await denied(choice,promote,'23505');
    await denied(placement,staged.with(3,id(64)),'23503');
    await denied(placement,staged.with(7,id(72)),'23503');
    await denied(placement,staged.with(7,null),'23514');
  });
  await isolated('unresolved, leaving and graduating students cannot receive a target placement or subjects', async () => {
    await rows(plan,draft);
    for (const [i,outcome] of ['pending','leave','graduate'].entries()) {
      const values=[...IDs(201,1,31,32,71+i,16+i,26+i),outcome,null,[]];
      await denied(choice,values.with(9,IDs(51)),'23514');
      await rows(choice,values);
      await denied(placement,IDs(75+i,1,32,62,16+i,26+i,11,71+i,201),'23503');
    }
  });
  await isolated('staged rows stay invisible until activation and never grant subject access', async () => {
    await rows(plan,draft);
    await rows(choice,promote);
    await rows("update private.progression_plans set status='confirmed',confirmed_by=$1,confirmed_at=now(),preview_hash='fixture'",IDs(11));
    await rows(batch,IDs(202,201,1,203,11));
    await denied(batch,IDs(204,201,1,203,11),'23505');
    await rows('update private.progression_decisions set batch_id=$1,staged_at=now()',IDs(202));
    await rows(placement,staged);
    const intent='insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id) values ($1,$2,$3,$4)';
    await rows(intent,IDs(1,32,75,51));
    await denied(intent,IDs(1,32,75,51),'23505');
    await denied(intent,IDs(2,34,75,52),'23503');
    const current=()=>rows(`select id, grade_id from private.current_school_placements_185
      where student_id in ($1,$2) order by student_id`,IDs(16,19));
    assert.deepEqual(await current(),[{id:id(71),grade_id:id(41)},{id:id(74),grade_id:id(41)}]);
    await rows("update private.progression_plans set status='staged'");
    await rows("update academic_years set status='closed' where id=$1",IDs(31));
    await rows("update academic_years set status='active' where id=$1",IDs(32));
    await rows('update private.school_year_context set current_year_id=$1,revision=revision+1 where school_id=$2',IDs(32,1));
    assert.deepEqual(await current(),[{id:id(74),grade_id:id(41)}]);
    await rows("update private.progression_plans set status='activated',activated_at=now()");
    assert.deepEqual(await current(),[{id:id(75),grade_id:id(42)},{id:id(74),grade_id:id(41)}]);
    assert.equal((await rows('select * from private.school_placements where id=$1',IDs(71))).length,1);
    assert.deepEqual(await rows('select status, reason from private.placement_subject_intents'),[{status:'pending',reason:'classroom_missing'}]);
    assert.equal((await rows('select * from institutional_class_enrollments')).length,0);
    assert.equal((await rows('select * from classes')).length,0);
  });
  await isolated('rollover audit records are tenant bound and append only', async () => {
    await rows(plan,draft);
    const log = `insert into private.progression_audit(school_id,plan_id,event,actor_id) values ($1,$2,'preview',$3)`;
    await denied(log,IDs(2,201,12),'23503');
    await rows(log,IDs(1,201,11));
    for (const op of ["update private.progression_audit set event='changed'",'delete from private.progression_audit','truncate private.progression_audit']) {
      await denied(op,[],'55000');
    }
    assert.deepEqual(await rows('select event from private.progression_audit'),[{event:'preview'}]);
  });
});
