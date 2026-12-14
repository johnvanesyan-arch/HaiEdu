// Upgrade and restore on the full isolated application schema. The two
// fictional schools deliberately use the same release, student and skills.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {rehearseProfile} from './profile-full.mjs';
import {staffReport} from '../supabase/functions/academic-year-workspace/analytics24.mjs';

const candidates=()=>['00-evidence','01-portability'].map(name=>readFileSync('supabase/releases/sprint-24/'+name+'.sql','utf8'));
const bundle=candidates();
const hash=text=>createHash('sha256').update(text).digest('hex');
const quote=value=>value===null?'null':"'"+value.replaceAll("'","''")+"'";
const uid=n=>quote(id(n));

// Add one distinct practice variant before the synthetic blueprint is sealed.
const practiceItem=`
  insert into items(id,skill_id,item_type,prompt_hy,code,difficulty_band,item_family,item_template_id,variant_key,config)
    select pg_temp.fid(811),skill_id,item_type,'Extra practice','SYN_I3',difficulty_band,item_family,
      item_template_id,'SYN_I3',config from items where id=pg_temp.fid(806);
  insert into item_answer_keys(item_id,answer) values (pg_temp.fid(811),'2');
  update items set status='published' where id=pg_temp.fid(811);
  insert into item_versions(item_id,version_no,snapshot)
    select i.id,i.version_no,private.current_item_version_snapshot(i.id) from items i where i.id=pg_temp.fid(811);
  insert into assessment_blueprint_items(assessment_blueprint_id,item_id,item_code_snapshot,item_version_snapshot,
    item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot)
    select b.id,i.id,i.code,i.version_no,t.id,t.template_version,t.item_family_id,i.variant_key
    from assessment_blueprints b cross join items i join item_templates t on t.id=i.item_template_id
    where b.curriculum_release_id=rel and b.purpose='practice' and i.id=pg_temp.fid(811);
`;

// Each new synthetic session gets one answered item and reciprocal attempt.
// This sample rolls back and never changes the restored fixture.
const attempts=`
  insert into learning_session_items(session_id,ordinal,skill_id,item_id)
    select id,1,${uid(801)},${uid(811)} from learning_sessions where mode='practice';
  insert into attempts(student_id,item_id,skill_id,response,score,correct,learning_session_id,
    learning_session_item_id,created_at,response_time_ms)
    select s.student_id,i.item_id,i.skill_id,'{"synthetic":"never-return"}',0,false,s.id,i.id,s.started_at,3120
    from learning_sessions s join learning_session_items i on i.session_id=s.id where s.mode='practice';
  update learning_session_items i set attempt_id=a.id,correct=a.correct,answered_at=a.created_at
    from attempts a where a.learning_session_item_id=i.id and i.item_id=${uid(811)};
  update learning_sessions set answered_count=1 where mode='practice';
`;

await rehearseProfile(({sql,denied,fingerprint,release,yearId,unitId,first,blueprints})=>{
  const assignment=sql('select teacher_assignment_id from learning_sessions where id='+uid(208));
  const actor=(n,owner)=>uid(n)+','+uid(owner+100);
  const staff=(n,school,year,group,owner=n,version=release)=>
    `public.service_staff_evidence_24(${actor(n,owner)},${uid(school)},${quote(year)},${quote(group)},${quote(version)})`;
  const file=(n,owner=n)=>`public.service_learner_export_24(${actor(n,owner)})`;
  const a=staff(13,1,yearId,assignment), b=staff(15,2,id(33),id(202));
  const aSchool=staff(11,1,yearId,null), bSchool=staff(12,2,id(33),null);
  const get=expression=>JSON.parse(sql('set role service_role;select '+expression+';'));

  sql(`update profiles set display_name='Learner '||right(id::text,2) where role='student';`);
  const existing=fingerprint();
  sql(bundle.join('\n'));
  assert.equal(fingerprint(),existing);
  console.log('PASS installed Sprint 24 over populated Sprint 23 schema, all tables unchanged');

  function boundaries(){
    assert.equal(sql(`select count(*) from pg_proc where pronamespace in ('private'::regnamespace,'public'::regnamespace)
      and proname ~ '_24$' and (has_function_privilege('anon',oid,'EXECUTE')
        or has_function_privilege('authenticated',oid,'EXECUTE'))`),'0');
    assert.equal(sql(`select string_agg(proname,',' order by proname) from pg_proc
      where pronamespace='public'::regnamespace and proname ~ '_24$'
      and has_function_privilege('service_role',oid,'EXECUTE') and not prosecdef`),
      'service_learner_export_24,service_staff_evidence_24');
    const refuse=expression=>denied('service_role',expression);
    function changed(update,...requests){
      return ['begin;',update+';',...requests.map(refuse),'rollback;'].join('\n');
    }
    sql([
      ...['anon','authenticated'].flatMap(role=>[a,aSchool,file(16)].map(expr=>denied(role,expr))),
      ...[10,16,17,18].map(who=>refuse(staff(who,1,yearId,null))),
      ...[10,11,12,13,14,15,18].map(who=>refuse(file(who))),
      refuse(file(16,17)),
      refuse(staff(13,1,yearId,assignment,14)),
      refuse(staff(14,1,yearId,assignment)),
      refuse(staff(13,1,yearId,null)),
      refuse(staff(13,1,yearId,id(202))),
      refuse(staff(13,2,id(33),id(202))),
      refuse(staff(11,1,yearId,assignment)),
      refuse(staff(11,2,id(33),null)),
      refuse(staff(11,1,id(33),null)),
      refuse(staff(11,1,yearId,null,11,id(999))),
      changed("update auth.sessions set not_after=clock_timestamp() - interval '1 minute'",a,aSchool,file(16)),
      changed("update auth.sessions set aal='aal1'",aSchool),
      changed("update profiles set account_status='suspended' where role='teacher'",a,b),
      changed("update private.school_year_context set enabled=false where school_id="+uid(1),a,aSchool),
      changed(`update teacher_subject_authorizations set status='revoked',valid_to=now(),ended_by=${uid(11)}
        where teacher_membership_id=${uid(23)}`,a),
    ].join('\n'));
  }

  function personal(n,count){
    const result=get(file(n)),events=[];
    for(let offset=0;offset<=count;offset+=20){
      const page=get(`public.service_learner_profile_23(${actor(n,n)},${offset})`);
      events.push(...page.events);
      if(!page.hasMore)break;
    }
    assert.equal(events.length,count);
    assert.deepEqual(result,{role:'student',readOnly:true,events});
    return events;
  }
  function readSchool(teacherQuery,schoolQuery,school,group,roster,count){
    const teacher=get(teacherQuery),admin=get(schoolQuery);
    assert.equal(teacher.role,'teacher');
    assert.equal(teacher.assignmentId,group);
    assert.equal(teacher.schoolId,id(school));
    assert.equal(teacher.yearId,school===1?yearId:id(33));
    assert.equal(teacher.releaseId,release);
    assert.equal(teacher.grade,8);
    assert.equal(teacher.scope,'current');
    assert.deepEqual(teacher.learners,roster.map(([n,visible])=>({id:id(n),name:visible?'Learner '+n:null,groupId:group})));
    assert.deepEqual(admin,{...teacher,role:'school_admin',assignmentId:null,
      learners:teacher.learners.map(row=>({...row,name:null}))});
    assert.deepEqual(teacher.units,[{id:unitId,title:'Synthetic unit'}]);
    assert.deepEqual(teacher.links,[{sourceId:first,targetId:id(801)}]);
    assert.equal(teacher.outcomes.length,1);
    assert.equal(teacher.outcomes[0].code,'Synthetic');
    assert.equal(teacher.skills.length,2);
    assert.equal(teacher.items.length,3);
    assert.ok(teacher.items.every(x=>x.unitId===unitId&&x.outcomeId===teacher.outcomes[0].id&&x.blueprintId===blueprints[x.mode]));
    assert.equal(teacher.sessions.length,count);
    assert.ok(teacher.sessions.every(x=>x.groupId===group&&x.unitId===unitId&&x.modelId===id(206)
      &&x.blueprintId===blueprints[x.mode]&&roster.some(([n])=>x.learnerId===id(n))));
    assert.doesNotMatch(JSON.stringify(teacher),/"response"|"normalized_response"|"answer_key"|"attemptId"/);
    // Only the projected reports may leave the trusted server boundary.
    // Even 21 sessions in the second school came from just two learners.
    for(const facts of [teacher,admin]){
      const {schoolId,yearId,assignmentId,releaseId,role}=facts;
      const scope={schoolId,yearId,assignmentId,releaseId};
      const report=staffReport(facts,{...scope,action:'advancedAnalytics'},role);
      assert.equal(report.canExport,false);
      assert.equal(report.benchmark,null);
      if(role==='teacher')assert.equal(report.progress.completed,count);
      else{
        assert.equal(report.progress,null);
        assert.equal(report.coverage,null);
      }
      assert.equal(staffReport(facts,{...scope,action:'exportAnalytics'},role),null);
    }
    return teacher.sessions;
  }
  function original(transferred){
    const [diagnostic]=readSchool(a,aSchool,1,assignment,[[16,!transferred],[17,true]],1);
    assert.equal(diagnostic.id,id(208));
    assert.equal(diagnostic.learnerId,id(16));
    assert.equal(diagnostic.mode,'diagnostic');
    assert.equal(diagnostic.passed,null);
    assert.deepEqual(diagnostic.answers.map(({at,...row})=>{
      assert.ok(Date.parse(at)>=Date.parse(diagnostic.start)&&Date.parse(at)<=Date.parse(diagnostic.end));
      return row;
    }),[805,806].map(n=>({itemId:id(n),correct:true,hint:false,ms:null,misconception:null})));
  }
  function destination(active,passed){
    const sessions=readSchool(b,bSchool,2,id(202),[[16,active],[19,true]],21);
    const check=sessions.find(row=>row.id===id(821));
    assert.equal(check.passed,passed);
    assert.equal(check.learnerId,id(16));
    assert.equal(sessions.filter(row=>row.mode==='practice'&&row.learnerId===id(16)).length,19);
    assert.equal(sessions.find(row=>row.id===id(207)).learnerId,id(19));
    assert.ok(sessions.every(row=>row.answers.length===0));
  }
  boundaries();
  original(false);
  readSchool(b,bSchool,2,id(202),[[19,true]],1);
  personal(16,1);
  personal(17,0);
  assert.equal(fingerprint(),existing);
  console.log('PASS active teaching assignment, school scope, reciprocal attempts, privileges, MFA and revoked access');

  return {
    beforeMastery(){
      original(true);
      destination(true,null);
      console.log('PASS transfer keeps evidence in the original school, removes former name, rejects unsupported pass');
    },
    beforeDeparture({practiceRows}){
      destination(true,true);
      const timeline=personal(16,21);
      assert.equal(timeline[20].schoolId,id(1));
      assert.ok(timeline.slice(0,20).every(row=>row.schoolId===id(2)));
      assert.equal(timeline[0].passed,true);
      assert.equal(timeline[20].scope,'history');
      assert.deepEqual(get(file(16)),{role:'student',readOnly:true,events:timeline});
      const hidden=JSON.parse(sql(`begin;
        update private.school_year_context set enabled=false where school_id=${uid(1)};
        set local role service_role; select ${file(16)}; rollback;`));
      assert.deepEqual(hidden.events,timeline.slice(0,20));
      sql('begin;'+practiceRows(980)+denied('service_role',file(16),'54000')+'rollback;');
      console.log('PASS exact mastery, own cross-school export, school opt-out and refusal of partial export over 1000 rows');
      for(const extra of [0,179,979]){
        const clocks=JSON.parse(sql(`begin;
          ${extra?practiceRows(extra):''}
          ${attempts}
          analyze;
          set local role service_role;
          do $timing$
          declare started timestamptz; result jsonb; teacher_ms numeric[]:='{}'; school_ms numeric[]:='{}';
          begin
            for i in 1..10 loop
              started:=clock_timestamp();
              result:=${b};
              teacher_ms:=array_append(teacher_ms,round(extract(epoch from clock_timestamp()-started)*1000,2));
              if jsonb_array_length(result->'sessions')<>${extra+21}
                or jsonb_array_length(jsonb_path_query_array(result,'$.sessions[*].answers[*] ? (@.ms == 3120 && @.correct == false)'))<>${extra+19}
                or result::text like '%never-return%' then raise exception 'teacher_sample'; end if;
              started:=clock_timestamp();
              result:=${bSchool};
              school_ms:=array_append(school_ms,round(extract(epoch from clock_timestamp()-started)*1000,2));
              if jsonb_array_length(result->'sessions')<>${extra+21}
                or result::text like '%Learner %' or result::text like '%never-return%' then raise exception 'school_sample'; end if;
            end loop;
            perform set_config('haiedu.staff_timings',json_build_object('teacher',teacher_ms,'school',school_ms)::text,true);
          end $timing$;
          select current_setting('haiedu.staff_timings');
          rollback;`));
        console.log('Sprint 24 PostgreSQL ms for',extra+21,'completions and',extra+19,'answers',JSON.stringify(clocks));
      }
      destination(true,true);
    },
    afterDeparture(){
      boundaries();
      original(true);
      destination(false,true);
      assert.ok(personal(16,21).every(row=>row.scope==='history'));
      personal(17,0);
      personal(19,1);
      console.log('PASS former student export, school and teacher reads, names withheld, session and scope denials');
    },
  };
},practiceItem);

assert.equal(hash(bundle.join('')),hash(candidates().join('')),'Sprint 24 SQL changed during the rehearsal');
console.log('PASS Sprint 24 SQL SHA-256',hash(bundle.join('')));
