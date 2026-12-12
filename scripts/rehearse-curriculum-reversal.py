#!/usr/bin/env python3
"""Exercise successor delivery/reversal on a newly owned fictional stack only.

Never accepts a project, DSN, existing container, credentials or activation plan.
Direct status swaps below are fault-injection exercises in a disposable fixture,
not a deployer or permission to ignore the readiness manifest's blocking reasons.
"""
import argparse
import base64
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import traceback
import urllib.error
import urllib.request
from uuid import UUID

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests/fixtures'))
from fresh_update_bridge import load_plan, owned_database, capture, comparison
from fresh_baseline_stack import request
from staging_stack import seed_roles, service_runtime, EDGE_IMAGE
from staging_curriculum_revision import seed_revision_contexts, create_successor, add_fresh_learner
from curriculum_transition_readiness import assess_transition


def require(ok, code):
    if not ok:
        raise RuntimeError(code)


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'), default=str).encode()).hexdigest()


def call(base, stack, token, function, body):
    require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', base), 'nonlocal_gateway')
    require(function in ('get-student-dashboard', 'start-learning-session', 'get-session-item',
                         'submit-answer', 'get-teacher-student'), 'unreviewed_function')
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    req = urllib.request.Request(base + '/functions/v1/' + function, method='POST',
        headers={'apikey': stack['anonToken'], 'Authorization': 'Bearer ' + token,
                 'Content-Type': 'application/json'}, data=json.dumps(body).encode())
    try:
        response = opener.open(req, timeout=45)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, json.loads(response.read())


def signin(stack, account):
    status, response = request(stack['auth'], 'POST', '/token?grant_type=password',
        {'email': account['email'], 'password': account['password']}, stack['anonToken'])
    require(status == 200 and response.get('user', {}).get('id') == account['id'], 'local_signin_failed')
    return response['access_token']


def selection(context):
    return {name: context[key] for name, key in
            (('enrollmentId', 'enrollment'), ('curriculumReleaseId', 'release'), ('unitId', 'unit'))}


def launch(base, stack, token, context, mode):
    status, response = call(base, stack, token, 'start-learning-session', {**selection(context), 'mode': mode})
    require(status == 200 and response.get('session', {}).get('mode') == mode, 'local_launch_failed')
    return response


def item(base, stack, token, session):
    status, response = call(base, stack, token, 'get-session-item', {'sessionId': session})
    require(status == 200, 'local_item_failed')
    return response


def answer_payload(session, question):
    answer = next(o for o in question['item']['options'] if o['content_hy'].startswith('Correct '))
    return {'sessionId': session, 'sessionItemId': question['sessionItemId'], 'itemId': question['item']['id'],
            'response': {'value': answer['option_key']}, 'hintUsed': False, 'responseTimeMs': 1200}


def answer(base, stack, token, session):
    question = item(base, stack, token, session)
    require(not question.get('complete'), 'unexpected_completed_session')
    payload = answer_payload(session, question)
    status, response = call(base, stack, token, 'submit-answer', payload)
    require(status == 200 and response.get('attemptId'), 'local_answer_failed')
    return payload


def saved_work(base, stack, token, context):
    baseline = launch(base, stack, token, context, 'diagnostic')['session']['id']
    for _ in range(2):
        answer(base, stack, token, baseline)
    require(item(base, stack, token, baseline).get('complete'), 'baseline_not_completed')
    practice = launch(base, stack, token, context, 'practice')['session']['id']
    answer(base, stack, token, practice)
    next_item = item(base, stack, token, practice)
    return {'baseline': baseline, 'practice': practice, 'next': next_item}


def rows_for_release(database, release):
    """Exact in-memory hashes of release content and its learner evidence.

    Relation/column names come only from the owned catalogue. Session, attempt
    and item references also cover private receipts and presentation records.
    Deliberate release status/updated_at changes are compared separately.
    """
    with database.connect() as connection, connection.transaction():
        connection.execute("SET LOCAL timezone='UTC'")
        sessions = [r[0] for r in connection.execute('SELECT id FROM learning_sessions WHERE curriculum_release_id=%s', [release])]
        attempts = [r[0] for r in connection.execute('SELECT id FROM attempts WHERE curriculum_release_id=%s', [release])]
        session_items = [r[0] for r in connection.execute('SELECT id FROM learning_session_items WHERE session_id=ANY(%s)', [sessions])]
        items = [r[0] for r in connection.execute('''SELECT DISTINCT i.item_id FROM assessment_blueprint_items i
             JOIN assessment_blueprints b ON b.id=i.assessment_blueprint_id WHERE b.curriculum_release_id=%s''', [release])]
        header = connection.execute("SELECT to_jsonb(r)-'status'-'updated_at' FROM curriculum_releases r WHERE id=%s", [release]).fetchone()[0]
        result = {'public.curriculum_releases.frozenHeader': {'count': 1, 'hashes': [(digest(header), 1)]}}
        tables = connection.execute("""SELECT n.nspname,c.relname,array_agg(a.attname ORDER BY a.attnum)
            FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
            WHERE n.nspname IN ('public','private') AND c.relkind='r'
            GROUP BY n.nspname,c.relname ORDER BY 1,2""").fetchall()
        for schema, table, columns in tables:
            # The active delivery pointer is deliberately moved by the normal
            # release triggers and independently checked by assert_claim().
            if (schema, table) == ('private', 'active_curriculum_release_units'):
                continue
            conditions, values = [], []
            for column, identities in [('curriculum_release_id', [release]), ('reference_curriculum_release_id', [release]),
                    ('learning_session_id', sessions), ('session_id', sessions), ('attempt_id', attempts),
                    ('learning_session_item_id', session_items), ('session_item_id', session_items), ('item_id', items)]:
                if column in columns:
                    conditions.append(sql.SQL('{}=ANY(%s)').format(sql.Identifier(column)))
                    values.append(identities)
            if schema == 'public' and table == 'items':
                conditions.append(sql.SQL('id=ANY(%s)')); values.append(items)
            if not conditions:
                continue
            query = sql.SQL('SELECT to_jsonb(r)::text FROM (SELECT {} FROM {} WHERE {}) r').format(
                sql.SQL(',').join(map(sql.Identifier, columns)), sql.Identifier(schema, table),
                sql.SQL(' OR ').join(conditions))
            rows = Counter(hashlib.sha256(row[0].encode()).hexdigest() for row in connection.execute(query, values))
            result[schema + '.' + table] = {'count': sum(rows.values()), 'hashes': sorted(rows.items())}
        return result


def release_snapshot(database, release):
    with database.connect() as connection:
        header = connection.execute('SELECT subject_program_id,predecessor_release_id FROM curriculum_releases WHERE id=%s', [release]).fetchone()
        require(header is not None, 'missing_release')
        groups = {}
        for key, table, identity in [('units','curriculum_release_units','unit_id'),
                ('outcomes','curriculum_release_outcomes','learning_outcome_id'),
                ('skills','curriculum_release_skills','skill_id'),
                ('families','curriculum_release_item_families','item_family_id')]:
            query = sql.SQL('SELECT {},to_jsonb(r)-\'curriculum_release_id\' FROM public.{} r WHERE curriculum_release_id=%s').format(
                sql.Identifier(identity), sql.Identifier(table))
            groups[key] = {str(i): row for i, row in connection.execute(query, [release])}
        items = {}
        for identity, version, snapshot in connection.execute('''SELECT DISTINCT i.item_id,i.item_version_snapshot,v.snapshot
            FROM assessment_blueprint_items i JOIN assessment_blueprints b ON b.id=i.assessment_blueprint_id
            JOIN item_versions v ON v.item_id=i.item_id AND v.version_no=i.item_version_snapshot
            WHERE b.curriculum_release_id=%s''', [release]):
            items[str(identity)] = {'version': version, 'snapshotSha256': digest(snapshot)}
        gates = dict(connection.execute('SELECT gate_code,status FROM curriculum_release_gate_checks WHERE curriculum_release_id=%s', [release]).fetchall())
        sme = gates.pop('external_sme_approved', 'pending') == 'passed'
        return {'schemaVersion': 1, 'releaseId': release, 'predecessorReleaseId': str(header[1]) if header[1] else None,
                'subjectProgramId': str(header[0]), **groups, 'items': items, 'pilotGates': gates, 'externalSmeApproved': sme}


def impacts(database, contexts):
    with database.connect() as connection:
        return [{'studentId': c['studentId'], 'schoolId': c['school'],
            'completedBaseline': connection.execute("SELECT EXISTS(SELECT 1 FROM learning_sessions WHERE student_id=%s AND curriculum_release_id=%s AND mode='diagnostic' AND status='completed')", [c['studentId'], c['release']]).fetchone()[0],
            'openSessionCount': connection.execute("SELECT count(*) FROM learning_sessions WHERE student_id=%s AND curriculum_release_id=%s AND status='active'", [c['studentId'], c['release']]).fetchone()[0]} for c in contexts]


def swap(connection, old, new):
    """Fixture-only fault injection. Never write the private claim directly."""
    connection.execute("SET LOCAL lock_timeout='5s'")
    connection.execute("SET LOCAL statement_timeout='30s'")
    connection.execute("UPDATE curriculum_releases SET status='retired' WHERE id=%s", [old])
    connection.execute("UPDATE curriculum_releases SET status='pilot' WHERE id=%s", [new])


def assert_claim(database, unit, release):
    with database.connect() as connection:
        require(connection.execute('SELECT curriculum_release_id FROM private.active_curriculum_release_units WHERE unit_id=%s', [unit]).fetchall()
                == [(UUID(release),)], 'unexpected_active_claim')


def sql_refused(database, query, params, fragment):
    try:
        with database.connect() as connection, connection.transaction():
            connection.execute(query, params)
    except psycopg.Error as error:
        require(error.sqlstate in ('P0001','23505','23514','42501') and fragment in (error.diag.message_primary or ''),
                'unexpected_sql_refusal')
    else:
        raise RuntimeError('expected_sql_refusal_missing')


def teacher_history(base, stack, token, context, expected_ids, *, retired=False):
    status, response = call(base, stack, token, 'get-teacher-student', {
        'studentId': context['studentId'], 'classId': context['class'], 'assignmentId': context['assignment'],
        'curriculumReleaseId': context['release'], 'unitId': context['unit']})
    require(status == 200 and response.get('curriculumReleaseId') == context['release'], 'teacher_release_history_failed')
    require({s['id'] for s in response['sessions']} == set(expected_ids), 'teacher_history_relabelled_or_missing')
    require(response['academicContext']['readOnlyHistory'] == retired, 'teacher_history_mode_mismatch')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', required=True, type=Path)
    output = parser.parse_args().evidence_dir.resolve()
    os.umask(0o077); output.mkdir(parents=True, exist_ok=True)
    private = output / 'private-diagnostics'; private.mkdir(exist_ok=True)
    run = secrets.token_hex(12)
    source = subprocess.check_output(['git','rev-parse','HEAD'], cwd=ROOT, text=True).strip()
    runner_files = ['scripts/rehearse-curriculum-reversal.py','scripts/curriculum_transition_readiness.py',
        'tests/fixtures/staging_curriculum_revision.py','tests/fixtures/staging_assessments.py',
        'tests/fixtures/staging_stack.py','tests/fixtures/staging_curriculum.py',
        'scripts/fresh_update_bridge.py','tests/fixtures/fresh_baseline_stack.py',
        'tests/fixtures/bf16_maintenance_postgres.py','scripts/build-staging-functions.mjs']
    proof = {'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,
        'recordDateAsiaYerevan':'2026-12-07','startedAt':datetime.now(timezone.utc).isoformat(),
        'productionTouched':False,'hostedTestTouched':False,'githubActionsTriggered':False,
        'productionQaDispatched':False,'humanReview':'deferred',
        'policy':'Preserve original starting assessment; explicit compatibility mapping required before learner migration.',
        'boundary':'Disposable two-school successor/reversal exercise; direct status changes are local fault injection. No production-safe migration, compatibility approval, content review, browser acceptance or hosted activation claimed.',
        'checks':[], 'runnerSources':{p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in runner_files}}
    def check(name):
        proof['checks'].append({'name':name,'passed':True}); print('PASS '+name,flush=True)
    try:
        plan=load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-reversal-') as temporary:
            scratch=Path(temporary); bundle=scratch/'functions'
            subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            functions=json.loads((bundle/'source-manifest.json').read_text())
            proof['functionSources']={'manifestSha256':digest(functions),'bundles':[
                {k:v for k,v in f.items() if k!='inputs'} for f in functions],
                'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
            with owned_database(plan,private,staging_gateway=True) as database:
                stack=database.stack; proof['componentImages']={**stack['images'],'database':stack['image'],'edge':EDGE_IMAGE}
                proof['forwardUpdates']=database.apply(plan)
                fixture=seed_roles(database,assessment_files=True)
                setup=seed_revision_contexts(database,fixture); contexts=setup['contexts']; control=setup['control']
                with database.connect() as connection:
                    require({str(r[0]) for r in connection.execute(
                        "SELECT DISTINCT student_id FROM institutional_class_enrollments WHERE subject_program_id=%s AND status='active'",
                        [setup['programme']])} == {c['studentId'] for c in contexts}, 'learner_impact_inventory_incomplete')
                successor=create_successor(database,contexts[0])
                old,new=setup['oldRelease'],successor['release']
                old_snapshot=release_snapshot(database,old); new_snapshot=release_snapshot(database,new)
                require(not set(old_snapshot['items']) & set(new_snapshot['items']), 'successor_reuses_old_live_items')
                check('same programme and unit in two schools; draft successor has distinct source/content/model/runtime identities')
                with service_runtime(database,bundle,run,source,private) as base:
                    tokens={a['id']:signin(stack,a) for a in fixture['accounts']}
                    saved={c['studentId']:saved_work(base,stack,tokens[c['studentId']],c) for c in contexts}
                    control_saved=saved_work(base,stack,tokens[control['studentId']],control)
                    before=rows_for_release(database,old); control_before=rows_for_release(database,control['release'])
                    readiness=assess_transition(old_snapshot,new_snapshot,impacts(database,contexts))
                    require(not readiness['localCutoverReady'], 'unmapped_learner_cutover_not_blocked')
                    proof['readiness']=readiness
                    check('read-only diff and learner-impact manifest block unmapped baselines and unfinished work')
                    for c in contexts:
                        candidate={**c,'release':new}
                        status,_=call(base,stack,tokens[c['studentId']],'start-learning-session',{**selection(candidate),'mode':'diagnostic'})
                        require(status==403,'draft_release_playable')
                    for account in fixture['accounts']:
                        status,_=request(stack['rest'],'PATCH','/curriculum_releases?id=eq.'+new+'\u0026select=id',
                            {'status':'pilot'},tokens[account['id']])
                        require(status in (200,204,401,403),'unexpected_governance_write_status')
                    assert_claim(database,setup['unit'],old)
                    with database.connect() as connection:
                        require(connection.execute('SELECT status FROM curriculum_releases WHERE id=%s',[new]).fetchone()==('draft',),
                                'ordinary_role_activated_release')
                    sql_refused(database,"UPDATE curriculum_release_skills SET name_hy_snapshot='changed' WHERE curriculum_release_id=%s",[old],'snapshot_is_immutable')
                    sql_refused(database,"UPDATE item_versions SET snapshot='{}'::jsonb WHERE item_id=(SELECT item_id FROM assessment_blueprint_items WHERE assessment_blueprint_id=%s LIMIT 1)",
                        [contexts[0]['blueprints']['diagnostic']],'immutable')
                    require(rows_for_release(database,old)==before,'negative_probe_changed_old_evidence')
                    check('draft launch, ordinary governance writes and historical snapshot edits are refused without learner changes')
                    with database.connect() as connection:
                        connection.execute("UPDATE curriculum_release_gate_checks SET status='pending',checked_at=NULL WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[new])
                        try:
                            with connection.transaction(): swap(connection,old,new)
                        except psycopg.Error as error:
                            require('curriculum_release_gate_failure' in (error.diag.message_primary or ''),'unexpected_gate_failure')
                        else: raise RuntimeError('missing_gate_did_not_rollback')
                        connection.execute("UPDATE curriculum_release_gate_checks SET status='passed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[new])
                        with connection.transaction():
                            swap(connection,old,new)
                            raise psycopg.Rollback()
                    assert_claim(database,setup['unit'],old)
                    require(rows_for_release(database,old)==before,'rollback_changed_old_evidence')
                    check('failed activation and deliberate transaction rollback restore original release claim and all original evidence')
                    sql_refused(database,"UPDATE curriculum_releases SET status='production' WHERE id=%s",[old],'curriculum_release_gate_failure')
                    check('production promotion remains blocked by the independent SME gate')
                    # The readiness guard intentionally blocks this operation.
                    # Exercise it only in this newly owned fixture to measure
                    # the existing fail-closed learner contract and reversal.
                    with database.connect() as connection,connection.transaction(): swap(connection,old,new)
                    assert_claim(database,setup['unit'],new)
                    for c in contexts:
                        token=tokens[c['studentId']]; pending=saved[c['studentId']]
                        status,nav=call(base,stack,token,'get-student-dashboard',{'navigation':True})
                        require(status==200 and any(x['curriculumReleaseId']==new for x in nav['contexts'])
                                and not any(x['curriculumReleaseId']==old for x in nav['contexts']),'navigation_did_not_switch_exactly')
                        for endpoint,payload in [('get-student-dashboard',selection(c)),
                            ('get-session-item',{'sessionId':pending['practice']}),
                            ('submit-answer',answer_payload(pending['practice'],pending['next']))]:
                            status,_=call(base,stack,token,endpoint,payload);require(status==403,'retired_release_write_or_serve_allowed')
                        candidate={**c,'release':new}
                        status,_=call(base,stack,token,'start-learning-session',{**selection(candidate),'mode':'diagnostic'})
                        require(status==403,'unmapped_governed_baseline_transition_allowed')
                        status,response=call(base,stack,token,'start-learning-session',{**selection(candidate),'mode':'practice'})
                        require(status==409 and response.get('error')=='chapter_diagnostic_required','old_baseline_silently_reused')
                        auth_id=json.loads(base64.urlsafe_b64decode(token.split('.')[1]+'==='))['session_id']
                        sql_refused(database,'SELECT public.service_launch_governed_learning(%s,%s,%s,%s)',
                            [c['studentId'],auth_id,c['enrollment'],successor['blueprints']['diagnostic']],
                            'diagnostic_baseline_requires_governed_mapping')
                        teacher_history(base,stack,tokens[c['teacherId']],c,[pending['baseline'],pending['practice']],retired=True)
                    require(rows_for_release(database,old)==before,'cutover_rewrote_old_history')
                    check('committed local cutover preserves old rows; retired work pauses and unmapped learners cannot inherit or repeat baseline')
                    fresh=[]
                    for c in contexts:
                        candidate={**c,**{key:successor[key] for key in
                            ('release','curriculumReleaseId','blueprints','itemIds','model','runtime','sourceDocument','reconciliation')}}
                        account,fresh_context=add_fresh_learner(database,fixture,candidate)
                        token=signin(stack,account);tokens[account['id']]=token
                        work=saved_work(base,stack,token,fresh_context)
                        fresh.append((fresh_context,work))
                    new_before=rows_for_release(database,new)
                    require(rows_for_release(database,old)==before,'new_release_learning_changed_original_history')
                    require(rows_for_release(database,control['release'])==control_before,'unrelated_programme_changed')
                    check('two fresh learners create separate successor results and unfinished work without copying old baseline or mastery')
                    with database.connect() as connection,connection.transaction(): swap(connection,new,old)
                    assert_claim(database,setup['unit'],old)
                    require(rows_for_release(database,new)==new_before and rows_for_release(database,old)==before,'reversal_rewrote_evidence')
                    for c in contexts:
                        token=tokens[c['studentId']];pending=saved[c['studentId']]
                        resumed=launch(base,stack,token,c,'practice')
                        require(resumed.get('resumed') and resumed['session']['id']==pending['practice'],'original_session_not_resumed')
                        require(item(base,stack,token,pending['practice'])==pending['next'],'saved_question_or_options_changed')
                        status,dashboard=call(base,stack,token,'get-student-dashboard',selection(c))
                        require(status==200 and [s['id'] for s in dashboard['history']]==[pending['baseline']], 'original_history_not_restored')
                        other=next(x for x in contexts if x['school']!=c['school'])
                        status,_=call(base,stack,token,'get-student-dashboard',selection(other));require(status==403,'foreign_school_history_allowed')
                        answer(base,stack,token,pending['practice'])
                        require(item(base,stack,token,pending['practice']).get('complete'),'original_work_not_completable')
                        teacher_history(base,stack,tokens[c['teacherId']],c,[pending['baseline'],pending['practice']])
                    for c,work in fresh:
                        teacher_history(base,stack,tokens[c['teacherId']],c,[work['baseline'],work['practice']],retired=True)
                        status,_=call(base,stack,tokens[c['studentId']],'get-session-item',{'sessionId':work['practice']})
                        require(status==403,'retired_successor_still_playable')
                        other=next(x for x in contexts if x['school']!=c['school'])
                        status,_=call(base,stack,tokens[other['teacherId']],'get-teacher-student',{
                            'studentId':c['studentId'],'classId':c['class'],'assignmentId':c['assignment'],
                            'curriculumReleaseId':new,'unitId':c['unit']})
                        require(status==403,'foreign_teacher_archived_history_allowed')
                    require(rows_for_release(database,new)==new_before,'reversal_or_readback_changed_successor_evidence')
                    require(rows_for_release(database,control['release'])==control_before,'reversal_changed_control_programme')
                    check('reversal resumes original exact work and preserves successor histories; teachers retain authorized archived reads and cross-school denials')
                    for token in tokens.values():
                        status,_=request(stack['auth'],'POST','/logout?scope=global',token=token)
                        require(status in (200,204),'local_logout_failed')
                with database.connect() as connection, connection.transaction():
                    require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone()[0]==0,'auth_sessions_left_open')
                    require(comparison.baseline.digest(capture(connection))==plan['headCatalogueSha256'],
                            'application_schema_changed')
                    proof['learningInventory']={'sessions':connection.execute('SELECT count(*) FROM public.learning_sessions').fetchone()[0],
                        'answers':connection.execute('SELECT count(*) FROM public.attempts').fetchone()[0],
                        'distinctAnswerItems':connection.execute('SELECT count(DISTINCT learning_session_item_id) FROM public.attempts').fetchone()[0],
                        'originalEvidenceSha256':digest(before),'successorEvidenceSha256':digest(new_before),
                        'controlEvidenceSha256':digest(control_before),'releases':[{'label':label,'status':connection.execute(
                            'SELECT status FROM public.curriculum_releases WHERE id=%s',[rid]).fetchone()[0]} for label,rid in [('original',old),('successor',new)]]}
                docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
            remaining=docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run)
            require(not remaining,'owned_container_survived')
            result=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True)
            require(result.returncode==1 and not result.stdout.strip() and
                    ('no such network' in result.stderr.lower() or 'not found' in result.stderr.lower()),'network_cleanup_unverified')
        require(not scratch.exists(),'temporary_bundle_survived')
        require(proof['runnerSources']=={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in runner_files},'runner_changed_during_execution')
        proof['runnerUnchangedDuringExecution']=True;proof['ownedCleanupVerified']=True
        check('schema unchanged; all own sessions closed; owned containers/network and temporary bundles removed')
        proof['passed']=True
    except Exception as error:
        proof['failureType']=type(error).__name__
        (private/'failure.txt').write_text(traceback.format_exc())
        print('FAIL local curriculum reversal; private diagnosis retained',flush=True)
    finally:
        proof['finishedAt']=datetime.now(timezone.utc).isoformat()
        (output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':
    main()
