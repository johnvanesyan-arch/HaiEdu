"""Own a disposable four-programme/two-school provider; accepts no remote target."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests/fixtures'))
from fresh_update_bridge import load_plan, owned_database
from staging_stack import seed_roles, service_runtime, EDGE_IMAGE
from staging_four_subjects import seed_four_subjects


def verify(connection, fixture):
    """Independent SQL checks; browser results cannot supply expected identities."""
    assert connection.execute('SELECT count(*) FROM auth.sessions').fetchone()[0] == 0
    assert connection.execute('SELECT count(*) FROM private.actor_rate_buckets').fetchone()[0] == 0
    assert connection.execute('SELECT count(*) FROM learning_sessions').fetchone()[0] == 26
    assert connection.execute('SELECT count(*),count(DISTINCT learning_session_item_id) FROM attempts').fetchone() == (50, 50)
    total = 0
    for c in fixture['fourContexts']:
        rows = connection.execute('''SELECT s.mode,s.status,s.answered_count,s.correct_count,
          s.source_auth_session_id IS NOT NULL,
          b.curriculum_release_id=s.curriculum_release_id AND b.unit_id=s.governed_unit_id
            AND b.subject_program_id=s.subject_program_id
            AND b.assessment_blueprint_id=s.assessment_blueprint_id
            AND b.learning_model_configuration_id=s.learning_model_configuration_id,
          s.learning_model_configuration_id=%s AND s.runtime_build_id=%s,
          build.source_commit=%s,
          s.school_id=%s AND s.class_id=%s AND s.teacher_assignment_id=%s
            AND s.academic_year_id=%s AND s.subject_program_id=%s,
          s.academic_context_status='exact'
          FROM learning_sessions s JOIN assessment_policy_bindings b
            ON b.id=s.assessment_policy_binding_id
          JOIN runtime_builds build ON build.id=s.runtime_build_id
          WHERE s.student_id=%s AND s.institutional_class_enrollment_id=%s
            AND s.curriculum_release_id=%s AND s.governed_unit_id=%s ORDER BY s.mode''',
          [c['model'], c['runtime'], fixture['sourceCommit'], c['school'], c['class'],
           c['assignment'], c['year'], c['programme'], c['studentId'],
           c['enrollment'], c['release'], c['unit']]).fetchall()
        assert [r[0] for r in rows] == sorted(c['modes']), 'exact configured session modes'
        assert all(r[1:] == ('completed', 2, 2, True, True, True, True, True, True) for r in rows), 'exact session/policy/runtime/tenant provenance'
        total += len(rows)
        assert connection.execute('''SELECT count(*),count(DISTINCT a.learning_session_item_id)
          FROM attempts a JOIN learning_sessions s ON s.id=a.learning_session_id
          JOIN learning_session_items si ON si.id=a.learning_session_item_id AND si.session_id=s.id
          JOIN assessment_blueprint_items bi ON bi.assessment_blueprint_id=s.assessment_blueprint_id AND bi.item_id=a.item_id
          JOIN item_versions v ON v.item_id=a.item_id AND v.version_no=bi.item_version_snapshot
          WHERE s.institutional_class_enrollment_id=%s AND a.student_id=%s
            AND a.curriculum_release_id=%s AND a.skill_id=%s AND a.correct
            AND si.attempt_id=a.id AND si.correct''',
          [c['enrollment'], c['studentId'], c['release'], c['skill']]).fetchone() == (len(rows)*2, len(rows)*2)
        modes = connection.execute('''SELECT DISTINCT policy_snapshot->>'mode' AS mode FROM assessment_policy_bindings
          WHERE curriculum_release_id=%s AND unit_id=%s ORDER BY mode''',
          [c['release'], c['unit']]).fetchall()
        assert [r[0] for r in modes] == sorted(c['modes'])
        assert connection.execute('''SELECT count(*) FROM teacher_task_submissions s
          JOIN teacher_task_reviews r ON r.submission_id=s.id
          WHERE s.student_id=%s AND s.enrollment_id=%s AND r.teacher_id=%s''',
          [c['studentId'],c['enrollment'],c['teacherId']]).fetchone()[0] == 1
    assert total == 24
    for school in fixture['schools']:
        assert connection.execute('''SELECT mode,status,answered_count,correct_count
          FROM learning_sessions WHERE institutional_class_enrollment_id=%s''',
          [school['enrollment']]).fetchall() == [('diagnostic','active',1,1)]
    for table in ('teacher_task_submissions','teacher_task_reviews'):
        assert connection.execute('SELECT count(*) FROM '+table).fetchone()[0] == 8
    assert connection.execute('''SELECT count(*) FROM recommendation_events r
      JOIN learning_sessions s ON s.id=r.learning_session_id
      WHERE r.student_id<>s.student_id OR r.curriculum_release_id<>s.curriculum_release_id
      OR r.learning_model_configuration_id<>s.learning_model_configuration_id
      OR r.assessment_blueprint_id<>s.assessment_blueprint_id''').fetchone()[0] == 0
    assert connection.execute('''SELECT count(DISTINCT s.institutional_class_enrollment_id)
      FROM recommendation_events r JOIN learning_sessions s ON s.id=r.learning_session_id
      JOIN institutional_class_enrollments e ON e.id=s.institutional_class_enrollment_id
      JOIN subject_programs p ON p.id=e.subject_program_id JOIN grades g ON g.id=p.grade_id
      WHERE g.grade_number=7''').fetchone()[0] == 8
    return {'independentSqlProvenanceVerified':True,'originalControlSessionsPreserved':2,
            'exactLearningSessions':26,'uniqueAnswers':50,'taskSubmissions':8,'publishedTaskReviews':8,
            'allAuthSessionsClosed':True,'rateBudgetCountersCreated':0,'recommendationProvenanceVerified':True}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir',type=Path,required=True)
    args=parser.parse_args();output=args.evidence_dir.resolve();output.mkdir(parents=True,exist_ok=True)
    source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    run_id=secrets.token_hex(12)
    protected=('supabase/','backend/','src/','web/','package.json','package-lock.json')
    changed=subprocess.check_output(['git','diff','--name-only','HEAD'],cwd=ROOT,text=True).splitlines()
    assert not any(p.startswith(protected) for p in changed), 'application source must remain unchanged'
    runner_files=['scripts/run-four-subject-staging.py','scripts/run-four-subject-browser.mjs',
      'scripts/local-staging-four-subjects.mjs','scripts/staging-target.mjs',
      'tests/fixtures/staging_four_subjects.py','tests/fixtures/staging_curriculum.py',
      'tests/fixtures/staging_assessments.py','scripts/build-staging-functions.mjs']
    proof={'schemaVersion':1,'sourceCommit':source,'runId':run_id,
      'fixtureVersion':'two-school-four-subject-v1','productionTouched':False,
      'hostedTestTouched':False,'productionQaDispatched':False,'passed':False,
      'startedAt':datetime.now(timezone.utc).isoformat(),'edgeImage':EDGE_IMAGE,
      'runnerSources':{p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in runner_files},
      'boundary':'Synthetic integration contracts; real accepted private unit packets are not replayed. No production acceptance, content/SME approval or owner usability acceptance.'}
    try:
      with tempfile.TemporaryDirectory(prefix='haiedu-four-subject-') as scratch:
        tmp=Path(scratch);bundle=tmp/'functions'
        subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
        proof['functionSources']=json.loads((bundle/'source-manifest.json').read_text())
        with owned_database(load_plan(),output/'private-diagnostics',staging_gateway=True) as db:
          proof['componentImages']={**db.stack['images'],'database':db.stack['image']}
          proof['forwardUpdates']=db.apply(load_plan())
          fixture=seed_roles(db,mastery=True);seed_four_subjects(db,fixture)
          print('PASS full isolated baseline, four common programmes, eight contexts and twelve fictional accounts',flush=True)
          with service_runtime(db,bundle,run_id,source,output/'private-diagnostics') as backend:
            fixture.update(runId=run_id,sourceCommit=source,fixtureVersion=proof['fixtureVersion'],
              backendOrigin=backend,anonKey=db.stack['anonToken'],screenshotDir=str(output/'private-diagnostics/screenshots'))
            input_file=tmp/'fixture.json';input_file.write_text(json.dumps(fixture));input_file.chmod(0o600)
            result_file=tmp/'journey.json'
            proof['executionRunnerSources']={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in runner_files}
            try:
              subprocess.run(['node','scripts/run-four-subject-browser.mjs',str(input_file),str(result_file)],cwd=ROOT,check=True,timeout=1200)
            finally:
              if result_file.exists():proof['journey']=json.loads(result_file.read_text())
              proof['runnerUnchangedDuringBrowserExecution']=proof['executionRunnerSources']=={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in runner_files}
            assert proof['runnerUnchangedDuringBrowserExecution']
            assert proof['journey']['passed'] and proof['journey']['browserShutdownVerified']
            with db.connect() as connection:proof.update(verify(connection,fixture))
            print('PASS independent database bindings, unique answers, subject tasks and original control preservation',flush=True)
          docker,network=db.stack['docker'],db.stack['network']
        assert not docker('network','inspect','--format','{{.Name}}',network,check=False)
        assert not docker('ps','-aq','--filter','name='+network)
        proof['ownedCleanupVerified']=True
      proof['passed']=True
      print('PASS owned containers/network, browser and temporary credentials removed',flush=True)
    except Exception as error:
      proof['failureType']=type(error).__name__
      raise
    finally:
      proof['finishedAt']=datetime.now(timezone.utc).isoformat()
      (output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')


if __name__=='__main__':main()
