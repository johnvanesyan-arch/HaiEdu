import { id } from './year-lifecycle-db.mjs';

// Run inside a transaction on a fresh analyticsSchool fixture. It starts
// with 320 eligible answers. The temporary tables vanish at commit.
export async function seedAnswerBoundary(db, total) {
  if (total !== 50000 && total !== 50001) throw new RangeError('Expected the analytics answer boundary');
  const q = n => "'" + id(n) + "'";
  // Repeat an eight-item session across the cohort and optionally use one answer
  // from the last session. The reduced fixture needs the baseline lookup
  // indexes when inflated to thousands of sessions.
  await db.exec(`
    create temporary table expanded_sessions on commit drop as
      select gen_random_uuid() uid,n,l.id original
      from generate_series(1,6211) n join public.learning_sessions l
        on l.id=('00000000-0000-4000-8000-'||lpad((5002+(n%10)*10)::text,12,'0'))::uuid;
    insert into public.learning_sessions
      select (jsonb_populate_record(l,jsonb_build_object('id',t.uid))).*
        from public.learning_sessions l join expanded_sessions t on t.original=l.id;
    create temporary table expanded_answers on commit drop as
      select gen_random_uuid() i,gen_random_uuid() a,t.uid,l.student_id,x.item_id,x.skill_id,x.answered_at
        from expanded_sessions t join public.learning_sessions l on l.id=t.original
        join public.learning_session_items x on x.session_id=l.id
        where t.n<=6210 or (${total===50001} and x.item_id=${q(4011)});
    insert into public.learning_session_items(id,session_id,item_id,skill_id,attempt_id,answered_at,correct)
      select i,uid,item_id,skill_id,a,answered_at,true from expanded_answers;
    insert into public.attempts(id,student_id,learning_session_id,learning_session_item_id,item_id,skill_id,
      assessment_blueprint_id,curriculum_release_id,provenance_status,correct,hint_used)
      select a,student_id,uid,i,item_id,skill_id,${q(606)},${q(381)},'exact',true,false from expanded_answers;
    create index on public.learning_session_items(session_id);
    create index on public.attempts(learning_session_id);
    analyze public.learning_sessions;
    analyze public.learning_session_items;
    analyze public.attempts;`);
}
