import test from 'node:test';
import assert from 'node:assert/strict';
import { database, id } from './fixtures/year-lifecycle-db.mjs';
import { classroomSQL } from './fixtures/year-classrooms-db.mjs';

const createSql = 'select public.service_create_subject_classroom_185($1,$2,$3,$4,$5,$6) as result';
const reviewSql = 'select public.service_review_teaching_claim_185($1,$2,$3,$4) as result';
const resolveSql = 'select public.service_resolve_teaching_claim_185($1,$2,$3,$4,$5,$6,$7) as result';
const listSql = 'select public.service_list_teaching_claims_185($1,$2,$3,$4) as result';

test('Sprint 18.5 teacher creation, claims and administrative decisions', async t => {
  const db = await database();
  t.after(() => db.close());
  await db.exec(classroomSQL);
  const query = async (sql, params = []) => (await db.query(sql, params)).rows;
  const invoke = async (sql, params) => (await query(sql, params))[0].result;
  const create = (user = 13, program = 81, group = 'A', year = 31, school = 1, session = user + 100) =>
    invoke(createSql, [id(user), id(session), id(school), id(year), id(program), group]);
  const review = (claim, user = 11, school = 1) => invoke(reviewSql, [id(user), id(user+100), id(school), claim]);
  const resolve = (preview, decision, reason = 'Confirmed by school') => invoke(resolveSql,
    [id(11), id(111), id(1), preview.caseId, preview.revision, decision, reason]);
  const count = async table => (await query('select count(*)::int n from '+table))[0].n;
  const isolate = async (name, exercise) => t.test(name, async () => {
    await db.exec('begin');
    try { await exercise(); await db.exec('set constraints all immediate'); }
    finally { await db.exec('rollback'); }
  });
  // A rejected SQL statement aborts its transaction. Keep each refusal scoped.
  async function denied(action, pattern) {
    await db.exec('savepoint rejected');
    await assert.rejects(action, pattern);
    await db.exec('rollback to rejected; release rejected');
  }
  async function conflict() {
    const room = await create();
    const referral = await create(14);
    const preview = await review(referral.caseId);
    return {room, referral, preview};
  }
  await isolate('only server functions, valid live sessions and exact school memberships are accepted', async () => {
    for (const role of ['anon','authenticated']) {
      await db.exec('set local role '+role);
      await denied(() => create(), /permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set local role service_role');
    await denied(() => query('select * from private.subject_classrooms'), /permission denied/);
    await denied(() => create(13,81,'A',31,1,114), /year_actor_unavailable/);
    for (const wrong of [11,15,16]) await denied(() => create(wrong), /classroom_unavailable/);
    await denied(() => create(13,81,'A',33,2), /classroom_unavailable/);
    assert.equal((await create(15,81,'A',33,2)).status, 'created');
    await db.exec('reset role');
    await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1", [id(113)]);
    await denied(() => create(), /year_actor_unavailable/);
    await db.query("update profiles set account_status='suspended' where id=$1", [id(14)]);
    await denied(() => create(14), /year_actor_unavailable/);
    assert.equal(await count('classes'),1);
  });
  await isolate('setup, disabled and missing groups, custom titles, letter aliases and unauthorized subjects fail closed', async () => {
    await denied(() => create(13,83,'A',32), /classroom_unavailable/);
    await denied(() => create(13,81,'B'), /classroom_unavailable/);
    for (const invalid of [null,'','a',' F','F','A ','AA','Ա','А','Գ','7A','A\n']) {
      await denied(() => create(13,81,invalid), /classroom_selector_invalid/);
    }
    await denied(() => query(createSql.replace('$6)', '$6,$7)'), [id(13),id(113),id(1),id(31),id(81),'A','custom']), /does not exist/);
    await denied(() => create(14,82), /classroom_teacher_unavailable/);
    await db.query('update private.school_year_context set enabled=false where school_id=$1',[id(1)]);
    await denied(() => create(), /classroom_unavailable/);
    assert.equal(await count('classes'), 0);
  });
  await isolate('a matching current released unit and an effective subject grant are necessary', async () => {
    for (const change of [
      "update subjects set status='archived'",
      "update subject_programs set effective_to=current_date-1",
      "update curriculum_releases set status='draft'",
      "update curriculum_releases set effective_from=current_date+1",
      "update units set status='draft'",
      'delete from private.active_curriculum_release_units',
      "update teacher_subject_authorizations set status='revoked'",
      "update teacher_subject_authorizations set valid_to=now()-interval '1 day'",
    ]) {
      await db.exec('savepoint unavailable;'+change);
      await denied(() => create(),/classroom_teacher_unavailable/);
      await db.exec('rollback to unavailable;release unavailable');
    }
    assert.equal(await count('private.progression_audit'),0);
  });
  await isolate('two subjects share a prepared group; assignment is bounded and retries preserve identity', async () => {
    await db.query("update teacher_subject_authorizations set valid_to=now()+interval '3 days' where id=$1",[id(91)]);
    const alpha = await create(), beta = await create(13,82);
    assert.equal(alpha.status,'created');
    assert.equal(alpha.roster,'pending');
    assert.deepEqual(await create(), {...alpha,status:'existing'});
    assert.notEqual(alpha.classId,beta.classId);
    assert.deepEqual(await query('select school_class_id,generated_title from private.subject_classrooms order by subject_id'),[
      {school_class_id:id(61),generated_title:'Alpha · 7A'},
      {school_class_id:id(61),generated_title:'Beta · 7A'},
    ]);
    assert.equal((await query("select valid_to=now()+interval '3 days' as bounded from teacher_assignments where id=$1",[alpha.assignmentId]))[0].bounded,true);
    for (const table of ['teacher_assignments','private.classroom_reconciliation','private.progression_audit']) {
      assert.equal(await count(table),2);
    }
    await denied(() => db.query("update classes set name='custom' where id=$1",[alpha.classId]),/classroom_identity_changed/);
    await denied(() => db.query('update classes set teacher_id=$1 where id=$2',[id(14),alpha.classId]),/classroom_identity_changed/);
    await denied(() => db.query('update teacher_assignments set teacher_membership_id=$1 where id=$2',[id(24),alpha.assignmentId]),/assignment_identity_changed/);
    await denied(() => db.query(`insert into classes(school_id,teacher_id,academic_year_id,grade_id,subject_id,name)
        values($1,$2,$3,$4,$5,'Custom')`,[id(1),id(14),id(31),id(41),id(51)]),/classroom_controlled_creation_required/);
  });
  await isolate('shortened grants and unreviewed existing classes never yield a new assignment', async () => {
    await create();
    await db.query("update teacher_subject_authorizations set valid_to=now()+interval '1 day' where id=$1",[id(91)]);
    await denied(() => create(),/classroom_reconciliation_required/);
    await db.query('update private.school_year_context set enabled=false where school_id=$1',[id(1)]);
    await db.query(`insert into classes(school_id,teacher_id,academic_year_id,grade_id,subject_id,name)
      values($1,$2,$3,$4,$5,'7A')`,[id(1),id(13),id(31),id(41),id(52)]);
    await db.query('update private.school_year_context set enabled=true where school_id=$1',[id(1)]);
    await denied(() => create(13,82),/classroom_reconciliation_required/);
    assert.equal(await count('teacher_assignments'),1);
  });
  await isolate('programme revisions cannot evade the occupied subject key or disclose the existing teacher', async () => {
    const room = await create();
    await db.exec(`
      insert into subject_programs(id,subject_id,grade_id) values ('${id(85)}','${id(51)}','${id(41)}');
      insert into units values ('${id(285)}','${id(85)}','new','New unit',1,'published');
      insert into curriculum_releases(id,subject_program_id,status,activated_at)
        values ('${id(385)}','${id(85)}','production',now());
      insert into curriculum_release_units values ('${id(385)}','${id(285)}','new','New unit',1);
      insert into private.active_curriculum_release_units values ('${id(285)}','${id(385)}');`);
    const claim = await create(14,85);
    assert.deepEqual(Object.keys(claim).sort(),['caseId','status']);
    assert.equal(claim.status,'conflict');
    assert.deepEqual(await create(14),claim);
    assert.deepEqual(await create(),{...room,status:'existing'});
    assert.equal(await count('private.teaching_claims'),1);
    assert.equal(await count('teacher_assignments'),1);
    assert.equal(await count('private.progression_audit'),2);
    await denied(() => review(claim.caseId,14),/teaching_claim_unavailable/);
    await denied(() => review(claim.caseId,12),/teaching_claim_unavailable/);
    await denied(() => review(claim.caseId,12,2),/teaching_claim_unavailable/);
    assert.equal((await invoke(listSql,[id(11),id(111),id(1),'open']))[0].id,claim.caseId);
    assert.deepEqual(await invoke(listSql,[id(12),id(112),id(2),'open']),[]);
    await db.query("update auth.sessions set aal='aal1' where id=$1",[id(111)]);
    await denied(() => review(claim.caseId),/year_actor_unavailable/);
  });
  for (const decision of ['retain','correction']) {
    await isolate(decision+' leaves the incumbent and roster intact, replays exactly once', async () => {
      const {preview,room,referral} = await conflict();
      const result = await resolve(preview,decision);
      assert.equal(result.status,decision);
      assert.deepEqual(await resolve(preview,decision),result);
      assert.deepEqual(await create(),{...room,status:'existing'});
      assert.deepEqual(await create(14),referral);
      await denied(() => resolve(preview,'handover'),/teaching_claim_changed/);
      assert.equal(await count('private.progression_audit'),3);
      assert.equal(await count('teacher_assignments'),1);
    });
  }
  await isolate('stale previews, unauthorized handovers and lost approval fail atomically', async () => {
    const {preview,room} = await conflict();
    await denied(() => resolve(preview,'handover',' '),/teaching_claim_decision_invalid/);
    await denied(() => resolve({...preview,revision:'old'},'handover'),/teaching_claim_changed/);
    await denied(() => invoke(resolveSql,[id(12),id(112),id(1),preview.caseId,preview.revision,'handover','wrong school']),/teaching_claim_unavailable/);
    await db.query("update teacher_subject_authorizations set status='revoked' where id=$1",[id(93)]);
    await denied(() => resolve(preview,'handover'),/teaching_claim_changed/);
    const afterRevocation = await review(preview.caseId);
    await denied(() => resolve(afterRevocation,'handover'),/classroom_teacher_unavailable/);
    assert.deepEqual(await create(),{...room,status:'existing'});
    assert.equal((await review(preview.caseId)).status,'open');
    assert.equal(await count('teacher_assignments'),1);
  });
  await isolate('03 alone rolls back all writes if a previous invitation-only roster requires reconciliation', async () => {
    const {preview,room} = await conflict();
    await db.query(`with invitation as (
        insert into institutional_invitations(school_id,academic_year_id,class_id,teacher_assignment_id,
          subject_program_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at)
          values ($1,$2,$3,$4,$5,$6,'student',repeat('b',64),$7,now()+interval '1 day',now()) returning id)
      insert into institutional_class_enrollments(school_id,academic_year_id,class_id,teacher_assignment_id,
        subject_program_id,student_id,created_by,student_membership_id,invitation_id)
        select $1,$2,$3,$4,$5,$6,$7,$8,invitation.id from invitation`,
      [id(1),id(31),room.classId,room.assignmentId,id(81),id(16),id(13),id(26)]);
    const fresh = await review(preview.caseId);
    assert.equal(fresh.impact.activeEnrollments,1);
    await denied(() => resolve(fresh,'handover'),/classroom_roster_reconciliation_required/);
    assert.deepEqual(await review(preview.caseId),fresh);
    assert.equal(await count('teacher_assignments'),1);
    assert.equal((await create()).assignmentId,room.assignmentId);
  });
  await isolate('handover preserves class and creator, closes authorization at the same instant, revokes pending invitations', async () => {
    const {preview,room} = await conflict();
    await db.query(`insert into institutional_invitations(school_id,academic_year_id,class_id,teacher_assignment_id,
        subject_program_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at)
        values ($1,$2,$3,$4,$5,$6,'student',repeat('a',64),$7,now()+interval '1 day')`,
      [id(1),id(31),room.classId,room.assignmentId,id(81),id(16),id(13)]);
    await db.query(`insert into institutional_join_codes(school_id,academic_year_id,class_id,teacher_assignment_id,
        subject_program_id,code_digest,issued_by,expires_at)
        values ($1,$2,$3,$4,$5,repeat('a',64),$6,now()+interval '1 day')`,
      [id(1),id(31),room.classId,room.assignmentId,id(81),id(13)]);
    await denied(() => resolve(preview,'handover'),/teaching_claim_changed/);
    const fresh = await review(preview.caseId);
    assert.equal(fresh.impact.pendingInvitations,1);
    assert.equal(fresh.impact.pendingJoinCodes,1);
    const result = await resolve(fresh,'handover');
    assert.deepEqual(await resolve(fresh,'handover'), result);
    await denied(() => resolve(fresh,'retain'), /teaching_claim_changed/);
    assert.equal(await count('classes'),1);
    assert.equal(await count('teacher_assignments'),2);
    const [change] = await query(`select c.teacher_id,r.creator_id,a.status,a.valid_to=b.valid_from as contiguous,
      a.created_by,b.created_by as successor_appointed_by, b.status as replacement_status
      from classes c join private.subject_classrooms r on r.class_id=c.id
      join teacher_assignments a on a.class_id=c.id and a.id=$1
      join teacher_assignments b on b.class_id=c.id and b.id=$2`,[room.assignmentId,result.replacementId]);
    assert.deepEqual(change,{teacher_id:id(14),creator_id:id(13),status:'ended',contiguous:true,
      created_by:id(13),successor_appointed_by:id(11),replacement_status:'active'});
    for (const table of ['institutional_invitations','institutional_join_codes']) {
      assert.equal((await query('select revoked_at is not null revoked from '+table))[0].revoked,true);
    }
    assert.equal((await create(14)).assignmentId,result.replacementId);
    assert.equal((await create(13)).status,'conflict');
    assert.equal((await review(preview.caseId)).history.length,2);
  });
});
