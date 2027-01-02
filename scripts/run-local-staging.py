"""Build BF-21's disposable local staging journey. No hosted target is accepted."""
import argparse
from datetime import datetime, timezone
import json
import hashlib
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests/fixtures'))
from fresh_update_bridge import load_plan, owned_database
from staging_stack import EDGE_IMAGE, FIXTURE_VERSION, seed_roles, service_runtime
from staging_resources import seed_resource_recipients, verify_resources, verify_resource_storage
from staging_mastery import verify_mastery
from staging_pilot import upload_audio, verify_pilot
from staging_client_failures import seed_reporter_roles, run_reporter_child, verify_reporter
from staging_teacher_workspaces import seed_teacher_workspaces, verify_teacher_workspaces
from staging_class_entry import seed_class_entry, verify_class_entry
from staging_class_learning import seed_class_learning, verify_class_learning
from staging_class_mastery import verify_class_mastery

# The fixed update plan ends before Sprint 18, whose package needs the hosted
# sign-in provider. Its curriculum lock is the only part later packages need here:
# a stand-in lets them install unchanged. The real lock is exercised by the
# integration test of each package, never by these browser journeys.
LOCK_STAND_IN = '''CREATE FUNCTION private.ct_native_entry(text,text,jsonb,jsonb) RETURNS void
  LANGUAGE sql SET search_path='' AS 'SELECT NULL::void';
  REVOKE ALL ON FUNCTION private.ct_native_entry(text,text,jsonb,jsonb) FROM PUBLIC;'''
# The repeat-a-grade package changes functions that only a hosted-order database has.
# These journeys have no repeating pupil, so every start is the current one.
CURRENT_START_STAND_IN = ''.join(f'''CREATE VIEW public.{view} WITH (security_invoker=true) AS SELECT * FROM public.{table};
  REVOKE ALL ON public.{view} FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.{view} TO service_role;'''
    for view, table in (('current_learning_sessions_v', 'learning_sessions'), ('current_attempts_v', 'attempts'),
                        ('current_chapter_mastery_states_v', 'chapter_mastery_states'), ('current_item_exposures_v', 'student_item_exposure_events')))
RELEASES = ('supabase/releases/school-years-1/forward.sql',)
# Sprint 18 also installed a pupil's saved results and the record of guarded functions.
# This source gives the same function bodies as production, so the results package installs unchanged.
RESULTS_BASE = 'supabase/proposals/student-history/history.sql'
BINDINGS_STAND_IN = '''CREATE TABLE private.curriculum_transition_entry_bindings (function_oid oid PRIMARY KEY, guarded_sha256 text NOT NULL);
  REVOKE ALL ON private.curriculum_transition_entry_bindings FROM PUBLIC;'''
RESULTS = 'supabase/releases/pupil-results-1/forward.sql'
# Sent practice installs except its last block, which edits two functions that only a hosted-order database
# has in the expected version: the Home count and account deletion. No journey here sends practice.
PRACTICE = 'supabase/releases/sent-practice-1/forward.sql'
PRACTICE_EDITED = 'supabase/releases/sent-practice-2/forward.sql'
PRACTICE_SKILLS = 'supabase/releases/sent-practice-3/forward.sql'
PRACTICE_HELP = 'supabase/releases/sent-practice-4/forward.sql'
PRACTICE_PUPILS = 'supabase/releases/sent-practice-5/forward.sql'
REGIONS = 'supabase/releases/regions-1/forward.sql'
PLATFORM_LEARNING = 'supabase/releases/platform-learning-1/forward.sql'


def without_hosted_edits(sql):
    start, mark = sql.index('DO $edits$'), '$edits$;'
    end = sql.index(mark, start) + len(mark)
    if sql.count('DO $edits$') != 1 or sql[end:].strip() != 'COMMIT;':
        raise RuntimeError('sent_practice_package_shape_changed')
    return sql[:start] + sql[end:]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path, required=True)
    parser.add_argument('--journey', choices=('dashboards', 'assessment-files', 'mastery', 'pilot-activities', 'resource-assignments', 'client-failures', 'teacher-workspaces', 'class-entry', 'class-learning', 'class-mastery'), default='dashboards')
    args = parser.parse_args()
    client_failures = args.journey == 'client-failures'
    teacher_workspaces = args.journey == 'teacher-workspaces'
    class_entry = args.journey == 'class-entry'
    class_learning = args.journey == 'class-learning'
    class_mastery = args.journey == 'class-mastery'
    summary_key = secrets.token_hex(32) if client_failures else None
    resources = args.journey == 'resource-assignments'
    assessment_files = args.journey == 'assessment-files'
    pilot = args.journey == 'pilot-activities'
    mastery = args.journey == 'mastery'
    fixture_version = 'two-school-class-mastery-v12' if class_mastery else 'two-school-class-learning-v11' if class_learning else 'two-school-class-entry-v10' if class_entry else 'two-school-teacher-workspaces-v9' if teacher_workspaces else 'two-school-client-failures-v7' if client_failures else 'two-school-resources-v6' if resources else 'two-school-pilot-v5' if pilot else 'two-school-mastery-v4' if mastery else 'two-school-assessment-files-v3' if assessment_files else FIXTURE_VERSION
    output = args.evidence_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    run_id = secrets.token_hex(12)
    proof = {'schemaVersion': 1, 'runId': run_id, 'sourceCommit': source,
             'fixtureVersion': fixture_version, 'journeyKind': args.journey, 'edgeImage': EDGE_IMAGE,
             'productionTouched': False, 'hostedTestTouched': False,
             'startedAt': datetime.now(timezone.utc).isoformat(), 'passed': False}
    proof['workingTreeClean'] = not subprocess.check_output(
        ['git', 'status', '--porcelain', '--untracked-files=normal'], cwd=ROOT, text=True).strip()
    runner_files = ['tests/fixtures/client-failure-notification.mjs', 'scripts/client-failure-incidents.mjs', 'supabase/functions/_shared/client-failure-summary.mjs', 'scripts/local-staging-client-failures.mjs', 'tests/fixtures/staging_client_failures.py', 'scripts/local-staging-resources.mjs', 'tests/fixtures/staging_resources.py', 'scripts/run-local-staging.py', 'scripts/local-staging-pilot.mjs', 'scripts/local-staging-browser-network.mjs', 'tests/fixtures/staging_pilot.py', 'scripts/local-staging-journey.mjs',
                    'scripts/local-staging-assessment-files.mjs', 'tests/fixtures/staging_assessments.py',
                    'scripts/local-staging-mastery.mjs', 'tests/fixtures/staging_mastery.py',
                    'tests/fixtures/synthetic-task-documents.mjs', 'tests/fixtures/governed-runtime-model.json',
                    'scripts/staging-target.mjs', 'scripts/build-staging-functions.mjs', 'scripts/local-staging-dashboard-checks.mjs', 'scripts/local-staging-delayed-response.mjs',
                    'scripts/fresh_update_bridge.py', 'tests/fixtures/staging_stack.py', 'tests/fixtures/staging_curriculum.py',
                    'tests/fixtures/staging-gateway.ts', 'tests/fixtures/staging-services.json', 'tests/fixtures/staging-egress.js',
                    'tests/fixtures/fresh_baseline_stack.py', 'tests/fixtures/bf16_maintenance_postgres.py',
                    'tests/fixtures/fixture_diagnostics.py']
    runner_files += ['scripts/local-staging-teacher-workspaces.mjs', 'tests/fixtures/staging_teacher_workspaces.py', 'scripts/teacher-navigation-qa.mjs',
                     'scripts/teacher-library-class-journey.mjs', 'scripts/teacher-class-qa.mjs']
    runner_files += ['scripts/local-staging-class-entry.mjs', 'scripts/class-entry-layout.mjs', 'tests/fixtures/staging_class_entry.py']
    runner_files += ['scripts/local-staging-class-learning.mjs', 'tests/fixtures/staging_class_learning.py']
    runner_files += ['scripts/local-staging-class-mastery.mjs', 'tests/fixtures/staging_class_mastery.py']
    runner_files += (*RELEASES, RESULTS_BASE, RESULTS, PRACTICE, PRACTICE_EDITED, PRACTICE_SKILLS, PRACTICE_HELP, PRACTICE_PUPILS, REGIONS, PLATFORM_LEARNING)
    proof['runnerSources'] = {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest() for name in runner_files}
    # Generated identities, service keys and data exist only in private temporary
    # files/owned containers. Only the sanitized result survives cleanup.
    try:
        with tempfile.TemporaryDirectory(prefix='haiedu-bf21-') as scratch:
            temporary = Path(scratch)
            bundle = temporary / 'functions'
            subprocess.run(['node', 'scripts/build-staging-functions.mjs', str(bundle)], cwd=ROOT, check=True)
            proof['functionSources'] = json.loads((bundle / 'source-manifest.json').read_text())
            with owned_database(load_plan(), output / 'private-diagnostics', staging_gateway=True) as database:
                proof['componentImages'] = {**database.stack['images'], 'database': database.stack['image']}
                proof['forwardUpdates'] = database.apply(load_plan())
                # Database first, then the functions: the order of a hosted release.
                with database.connect() as connection:
                    connection.execute(LOCK_STAND_IN)
                    for package in RELEASES:
                        connection.execute((ROOT / package).read_text())
                    connection.execute(CURRENT_START_STAND_IN)
                    connection.execute((ROOT / RESULTS_BASE).read_text())
                    connection.execute(BINDINGS_STAND_IN)
                    connection.execute((ROOT / RESULTS).read_text())
                    connection.execute(without_hosted_edits((ROOT / PRACTICE).read_text()))
                    connection.execute((ROOT / PRACTICE_EDITED).read_text())
                    connection.execute((ROOT / PRACTICE_SKILLS).read_text())
                    connection.execute((ROOT / PRACTICE_HELP).read_text())
                    connection.execute((ROOT / PRACTICE_PUPILS).read_text())
                    connection.execute((ROOT / REGIONS).read_text())
                    connection.execute((ROOT / PLATFORM_LEARNING).read_text())
                proof['laterReleases'] = {'packages': (*RELEASES, RESULTS, PRACTICE, PRACTICE_EDITED, PRACTICE_SKILLS, PRACTICE_HELP, PRACTICE_PUPILS, REGIONS, PLATFORM_LEARNING), 'curriculumLock': 'stand-in', 'currentStartViews': 'stand-in',
                                          'guardedFunctionRecord': 'stand-in', 'practiceHostedEdits': 'not installed'}
                fixture = seed_roles(database, assessment_files=assessment_files, mastery=mastery or class_learning or class_mastery, pilot=pilot)
                if class_entry:
                    seed_class_entry(database, fixture)
                if class_learning or class_mastery:
                    seed_class_learning(database, fixture)
                if teacher_workspaces:
                    seed_teacher_workspaces(database, fixture)
                if client_failures:
                    seed_reporter_roles(database, fixture)
                if resources:
                    seed_resource_recipients(database, fixture)
                if pilot:
                    upload_audio(database, fixture)
                print('PASS complete baseline and ' + str(len(fixture['accounts'])) + ' fictional accounts in two schools', flush=True)
                with service_runtime(database, bundle, run_id, source, output / 'private-diagnostics', client_failure_summary_key=summary_key) as backend:
                    fixture.update({'runId': run_id, 'sourceCommit': source, 'fixtureVersion': fixture_version,
                                    'backendOrigin': backend, 'anonKey': database.stack['anonToken'],
                                    'screenshotDir': str(output / 'private-diagnostics' / 'screenshots')})
                    private_input = temporary / 'fixture.json'
                    private_input.write_text(json.dumps(fixture))
                    private_input.chmod(0o600)
                    result_file = temporary / 'journey-result.json'
                    if client_failures:
                        run_reporter_child(database, ROOT, private_input, result_file)
                        proof.update(verify_reporter(database, backend, summary_key, output))
                    else:
                        subprocess.run(['node', 'scripts/local-staging-journey.mjs', str(private_input), str(result_file)], cwd=ROOT, check=True, timeout=600)
                    proof['journey'] = json.loads(result_file.read_text())
                    assert proof['journey']['passed'] and proof['journey']['browserShutdownVerified']
                    if pilot:
                        proof['nonLoginSyntheticReviewers'] = 1
                    with database.connect() as connection:
                        assert connection.execute('SELECT count(*) FROM auth.sessions').fetchone()[0] == 0
                        assert connection.execute('SELECT count(*) FROM private.actor_rate_buckets').fetchone()[0] == 0
                        learning_count = connection.execute('SELECT count(*) FROM public.learning_sessions').fetchone()[0]
                        attempt_count = connection.execute('SELECT count(*) FROM public.attempts').fetchone()[0]
                        assert learning_count == (14 if mastery or class_mastery else 4 if assessment_files or pilot or class_learning else 0)
                        assert attempt_count == (28 if mastery or class_mastery else 8 if assessment_files or pilot or class_learning else 0)
                        if resources:
                            proof.update(verify_resources(connection, fixture))
                        if pilot:
                            proof.update(verify_pilot(connection, fixture))
                        if mastery:
                            proof.update(verify_mastery(connection, fixture))
                        if teacher_workspaces:
                            proof.update(verify_teacher_workspaces(connection, fixture))
                        if class_entry:
                            proof.update(verify_class_entry(connection, fixture))
                        if class_learning:
                            proof.update(verify_class_learning(connection, fixture))
                            print('PASS joined learning SQL: 4 completed sessions and 8 unique answers; '
                                  'exact new enrollments/runtime/policy/item versions; '
                                  'same-release control enrollments have no learning writes', flush=True)
                        if class_mastery:
                            proof.update(verify_class_mastery(connection, fixture))
                            print('PASS joined mastery SQL: 14 completed sessions and 28 unique answers; '
                                  '5 mastery attempts, 5 reviews and 3 satisfied requirements; '
                                  'exact new enrollments/runtime/policy/forms; same-release controls have no learning writes', flush=True)
                        if assessment_files:
                            assert connection.execute("SELECT count(*) FROM learning_sessions WHERE status<>'completed'").fetchone()[0] == 0
                            assert connection.execute('SELECT count(*) FROM teacher_task_submissions').fetchone()[0] == 2
                            assert connection.execute('SELECT count(*) FROM teacher_task_reviews').fetchone()[0] == 2
                            assert connection.execute("SELECT count(*) FROM storage.objects WHERE bucket_id='teacher-task-files'").fetchone()[0] == 6
                            assert connection.execute('SELECT count(*) FROM attempts WHERE NOT correct').fetchone()[0] == 0
                            for school in fixture['schools']:
                                actors = {a['role']: a['id'] for a in fixture['accounts'] if a['school'] == school['label']}
                                rows = connection.execute('''SELECT mode,answered_count,correct_count FROM learning_sessions
                                  WHERE student_id=%s AND school_id=%s AND institutional_class_enrollment_id=%s
                                  AND curriculum_release_id=%s ORDER BY mode''',
                                  [actors['student'], school['school'], school['enrollment'], school['release']]).fetchall()
                                assert rows == [('diagnostic', 2, 2), ('practice', 2, 2)]
                                assert connection.execute('''SELECT count(*) FROM attempts
                                  WHERE student_id=%s AND curriculum_release_id=%s''',
                                  [actors['student'], school['release']]).fetchone()[0] == 4
                                assert connection.execute('''SELECT count(*) FROM teacher_task_submissions s
                                  JOIN teacher_task_response_files f ON f.id=s.file_id
                                  JOIN teacher_task_reviews r ON r.submission_id=s.id
                                  WHERE s.student_id=%s AND s.enrollment_id=%s AND f.student_id=s.student_id
                                  AND f.enrollment_id=s.enrollment_id AND f.format='docx'
                                  AND r.teacher_id=%s AND r.version=1''',
                                  [actors['student'], school['enrollment'], actors['teacher']]).fetchone()[0] == 1
                            assert connection.execute('''SELECT count(*) FROM storage.objects o
                              WHERE o.bucket_id='teacher-task-files' AND o.name IN (
                                SELECT object_path FROM teacher_task_source_files WHERE status='ready'
                                UNION SELECT object_path FROM teacher_task_response_files WHERE status='ready')''').fetchone()[0] == 6
                            proof['tenantEvidenceBindingsVerified'] = True
                            proof['privateFilesCreated'] = 6
                            proof['taskSubmissionsCreated'] = 2
                            proof['publishedTaskReviews'] = 2

                    if resources:
                        proof.update(verify_resource_storage(database, fixture))
                        print('PASS exact private objects verified; public and direct learner downloads refused', flush=True)
                    proof['allTestSessionsClosed'] = True
                    proof['rateBudgetCountersCreated'] = 0
                    proof['learningSessionsCreated'] = learning_count
                    proof['assessmentAttemptsCreated'] = attempt_count
                docker, network = database.stack['docker'], database.stack['network']
            assert not docker('network', 'inspect', '--format', '{{.Name}}', network, check=False)
            assert not docker('ps', '-aq', '--filter', 'label=haiedu.staging-run=' + run_id)
            assert not docker('ps', '-aq', '--filter', 'name=' + network)
            proof['ownedCleanupVerified'] = True
        proof['passed'] = True
        print('PASS owned containers, network and temporary credentials removed', flush=True)
    finally:
        proof['finishedAt'] = datetime.now(timezone.utc).isoformat()
        (output / 'result.json').write_text(json.dumps(proof, indent=2) + '\n')


if __name__ == '__main__':
    main()
