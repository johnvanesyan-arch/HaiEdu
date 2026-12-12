#!/usr/bin/env python3
"""Qualify read-only learner curriculum history on a newly owned local stack.

No DSN, hosted project, existing container, token, credentials or activation plan
is accepted. Real Auth/REST/Edge and intact SQL constraints use fictional data.
Retirement/rollback and closed-school states are disposable-fixture changes.
Legacy pagination headers are synthetic records, not delivered assessment work.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
from threading import Event
import time
import traceback
import urllib.error
import urllib.request
from uuid import uuid4

import psycopg
from psycopg import sql
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests/fixtures')]
from fresh_update_bridge import load_plan, owned_database, capture, comparison
from fresh_baseline_stack import request
from staging_stack import seed_roles, service_runtime, EDGE_IMAGE
from staging_curriculum_revision import seed_revision_contexts, create_successor, add_fresh_learner

spec = importlib.util.spec_from_file_location('history_compat_helpers', ROOT / 'tests/baseline-compatibility-integration.py')
compat = importlib.util.module_from_spec(spec); spec.loader.exec_module(compat)
reversal, require, digest = compat.reversal, compat.require, compat.digest
HISTORY_SQL = 'supabase/proposals/student-history/history.sql'
PRIOR = (*compat.CANDIDATES, 'supabase/proposals/baseline-compatibility/erasure.sql')
RUNNER_FILES = (*compat.RUNNER_FILES, 'supabase/proposals/baseline-compatibility/erasure.sql', HISTORY_SQL,
                'tests/learner-history-integration.py')
ROUTES = frozenset(('get-student-history', 'get-student-dashboard', 'get-student-classes',
                   'start-learning-session', 'get-session-item', 'submit-answer', 'manage-written-work'))
VERSION = 'student-curriculum-history-v1'
PRIVATE_CANARY = 'HISTORY_PRIVATE_DRAFT_CANARY_8d3b9f'
RAW_CANARY = 'HISTORY_RAW_METADATA_AND_ANSWER_KEY_CANARY_63a41c'
SUBMITTED_TEXT = 'This original fictional classroom response must remain unchanged after curriculum retirement.'
FEEDBACK = 'Synthetic published return: retain the original response and explain your choice.'


def hashes():
    return {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest() for name in RUNNER_FILES}


def call(base, stack, token, route, body):
    require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', base), 'nonlocal_gateway')
    require(route in ROUTES, 'unreviewed_function')
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    headers = {'apikey': stack['anonToken'], 'Content-Type': 'application/json'}
    if token is not None:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(base + '/functions/v1/' + route, method='POST', headers=headers,
                                 data=json.dumps(body).encode())
    try:
        response = opener.open(req, timeout=45)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, json.loads(response.read())


def history(base, stack, token, action='list', payload=None, status=200):
    actual, value = call(base, stack, token, 'get-student-history', {'action': action, 'payload': payload or {}})
    require(actual == status, 'history_unexpected_status:' + action + ':' + str(actual))
    if status == 200:
        require(value.get('version') == VERSION and value.get('readOnly') is True, 'history_contract_invalid')
        encoded = json.dumps(value)
        require(PRIVATE_CANARY not in encoded and RAW_CANARY not in encoded, 'history_leaked_private_canary')
    return value


def assert_saved_report(actual, original, *, bound_criteria=True):
    require(isinstance(actual,dict) and actual.get('schemaVersion')==original.get('schemaVersion'),'saved_report_format_changed')
    for field in ('overallScore','score','passed'):
        if field in original:
            require(actual.get(field)==original[field],'saved_report_value_changed:'+field)
    require(len(actual.get('groups',[]))==len(original.get('groups',[])),'saved_report_groups_changed')
    for saved, returned in zip(original.get('groups',[]),actual.get('groups',[])):
        for field in ('key','label','determinesPass','correct','answered','total','earned','possible','percent'):
            if field in saved:
                require(returned.get(field)==saved[field],'saved_group_value_changed:'+field)
    if 'passCriteria' in original:
        for field in (('minimumPercent','minimumCorrectBySkill') if bound_criteria else ('minimumPercent',)):
            require(actual.get('passCriteria',{}).get(field)==original['passCriteria'].get(field),'saved_pass_criteria_changed')
        if not bound_criteria:
            require('minimumCorrectBySkill' not in actual.get('passCriteria',{}),'legacy_minima_invented_verified_scope')


def all_history(base, stack, token, filters=None):
    rows, offset = [], 0
    for _ in range(10):
        page = history(base, stack, token, payload={**(filters or {}), 'offset': offset})
        require(isinstance(page.get('items'), list) and len(page['items']) <= 25, 'history_page_unbounded')
        rows.extend(page['items'])
        if not page.get('hasMore'):
            break
        require(type(page.get('nextOffset')) is int and page['nextOffset'] > offset, 'history_cursor_invalid')
        offset = page['nextOffset']
    else:
        raise RuntimeError('synthetic_history_page_limit')
    require(len({(r['kind'], r['id']) for r in rows}) == len(rows), 'history_duplicate_page_record')
    return rows


def complete(base, stack, token, context, mode, correct=True):
    status, value = call(base, stack, token, 'start-learning-session', {**reversal.selection(context), 'mode': mode})
    require(status == 200 and value.get('session', {}).get('mode') == mode, 'learning_launch_failed:' + mode)
    identity = value['session']['id']
    for ordinal in range(101):
        status, question = call(base, stack, token, 'get-session-item', {'sessionId': identity})
        require(status == 200, 'learning_item_failed')
        if question.get('complete'):
            return identity
        require(ordinal < 100, 'synthetic_learning_completion_unbounded')
        payload = reversal.answer_payload(identity, question)
        desired = correct[ordinal] if isinstance(correct, list) else correct
        if not desired:
            payload['response']['value'] = next(o['option_key'] for o in question['item']['options']
                                               if o['content_hy'].startswith('Other '))
        status, saved = call(base, stack, token, 'submit-answer', payload)
        require(status == 200 and saved.get('attemptId'), 'learning_answer_failed')
    raise RuntimeError('learning_session_not_completed')


def seed_writing(database, context, reviewer, key):
    identity = str(uuid4())
    definition = {'schemaVersion': 'extended-text-v1', 'title': 'Synthetic saved history writing',
        'prompt': 'Explain a fictional classroom choice.', 'locale': 'en', 'minWords': 5, 'maxWords': 100,
        'wordCountConvention': 'unicode-whitespace-v1', 'baselineRequired': True,
        'assistance': {'spellcheck': False, 'platformHints': False}, 'source': {'synthetic': True},
        'outcomes': ['fictional-description'], 'criteria': [
            {'key': 'clarity', 'label': 'Clarity', 'descriptors': ['No evidence', 'Limited', 'Meets']} ]}
    with database.connect() as connection, connection.transaction():
        connection.execute('''INSERT INTO public.written_task_versions(id,task_key,version_no,subject_program_id,
          curriculum_release_id,unit_id,definition,status,reviewed_by,reviewed_at,review_evidence)
          VALUES (%s,%s,1,%s,%s,%s,%s::jsonb,'approved',%s,clock_timestamp(),%s::jsonb)''',
          [identity, key, context['programme'], context['release'], context['unit'], json.dumps(definition), reviewer,
           json.dumps({'synthetic': True, 'qaPassed': True, 'reviewReference': 'Synthetic fixture; human review deferred',
                       'sourceComparisonReference': 'Synthetic local fixture only'})])
    return identity


def written(base, stack, token, context, action, payload, teacher=False):
    selection = reversal.selection(context)
    if teacher:
        selection.pop('enrollmentId'); selection['assignmentId'] = context['assignment']
    status, value = call(base, stack, token, 'manage-written-work', {'action': action, 'context': selection, 'payload': payload})
    require(status == 200, 'writing_fixture_failed:' + action + ':' + str(status))
    return value


def readonly_delta(before, after, source):
    declarations = {tuple(p.sval for p in raw.stmt.funcname) for raw in parse_sql(source)
                    if isinstance(raw.stmt, CreateFunctionStmt)}
    changes = {}
    for category in ('schemas','enums','defaultPrivileges'):
        require(before[category]==after[category],'history_changed_existing_catalogue:'+category)
    for category in ('relations','functions','triggers'):
        def key(row):
            return (row['schema'],row['name'],row.get('arguments',''),row.get('table',''))
        old={key(row):row for row in before[category] or []}
        new={key(row):row for row in after[category] or []}
        require(set(old) <= set(new), 'history_removed_catalogue:' + category)
        require(all(old[key] == new[key] for key in old), 'history_changed_existing_catalogue:' + category)
        added = set(new) - set(old)
        if added:
            require(category == 'functions' and all(key[:2] in declarations for key in added),
                    'history_nonfunction_catalogue_change:' + category)
        changes[category] = {'added': [list(k) for k in sorted(added)]}
    return changes


def immutable_evidence(database, students):
    with database.connect() as connection:
        return digest({table: [row[0] for row in connection.execute(query, [students])]
            for table, query in {
                'sessions': 'SELECT to_jsonb(s) FROM public.learning_sessions s WHERE student_id=ANY(%s) ORDER BY id',
                'attempts': 'SELECT to_jsonb(a) FROM public.attempts a WHERE student_id=ANY(%s) ORDER BY id',
                'submissions': 'SELECT to_jsonb(s) FROM public.written_submissions s JOIN public.written_work w ON w.id=s.work_id WHERE w.student_id=ANY(%s) ORDER BY s.id',
                'releaseMastery': 'SELECT to_jsonb(m) FROM public.student_skill_mastery_by_release m WHERE student_id=ANY(%s) ORDER BY student_id,curriculum_release_id,skill_id',
            }.items()})


def close_context(database, context, admin):
    with database.connect() as connection, connection.transaction():
        require(connection.execute('SELECT public.service_end_institutional_membership_14b(%s,%s,%s)',
                                  [admin, context['studentMember'], 'year_end']).fetchone() == (True,), 'normal_membership_end_failed')
        connection.execute('''UPDATE public.teacher_assignments SET status='ended',valid_to=clock_timestamp(),
          ended_by=%s,end_reason='year_end' WHERE id=%s''', [admin, context['assignment']])
        connection.execute('UPDATE public.classes SET is_active=false WHERE id=%s', [context['class']])
        connection.execute("UPDATE public.academic_years SET status='closed' WHERE id=%s", [context['year']])


def seed_legacy_headers(database, context, count=26):
    identities = []
    saved_v2={'schemaVersion':'haiedu-assessment-result-v2',
        'overallScore':{'correct':2,'answered':2,'percent':100},
        'groups':[{'key':'saved_v2','label':'Synthetic saved selected response','skillIds':[context['skill']],
                   'determinesPass':True,'correct':2,'total':2,'percent':100}],
        'score':{'correct':2,'answered':2,'percent':100},'passed':True,
        'passCriteria':{'minimumPercent':80,'minimumCorrectBySkill':{context['skill']:1},'scoredSkillIds':[context['skill']]}}
    v3={'schemaVersion':'haiedu-assessment-result-v3','scoringStrategy':'normalized-item-score-v1','itemWeight':1,
        'overallScore':{'earned':1.5,'possible':2,'correct':1,'answered':2,'percent':75},
        'groups':[{'key':'saved','label':'Synthetic saved points','skillIds':[context['skill']], 'determinesPass':True,
                   'earned':1.5,'possible':2,'correct':1,'answered':2,'percent':75}],
        'score':{'earned':1.5,'possible':2,'correct':1,'answered':2,'percent':75},'passed':False,
        'passCriteria':{'minimumPercent':80,'minimumCorrectBySkill':{context['skill']:1},'scoredSkillIds':[context['skill']]}}
    with database.connect() as connection, connection.transaction():
        for number in range(count):
            identity = str(uuid4()); identities.append(identity)
            report=(json.loads(json.dumps(saved_v2)) if number==0 else json.loads(json.dumps(v3)) if number==1
                    else {'schemaVersion':'unknown-history-result'})
            report['answerKey']=RAW_CANARY
            metadata = {'syntheticHistoryHeader': True, 'privatePayload': {'answerKey': RAW_CANARY},
                        'assessmentResultReporting': report}
            connection.execute('''INSERT INTO public.learning_sessions(id,student_id,unit_code,mode,status,
              planned_item_count,answered_count,correct_count,metadata,completed_at,curriculum_release_id,
              assessment_blueprint_id,score_percent,started_at) VALUES (%s,%s,%s,'mastery_check','completed',2,2,1,%s::jsonb,
              clock_timestamp()-interval '2 days'-(%s*interval '1 second'),%s,%s,50,clock_timestamp()-interval '3 days')''',
              [identity, context['studentId'], context['unitCode'], json.dumps(metadata), number,
               context['release'], context['blueprints']['mastery_check']])
    return identities,[saved_v2,v3]


def expired_wait_probe(database, student, token):
    session = compat.claims(token)['session_id']
    before = compat.application_rows_hash(database)
    with database.connect() as holder, database.connect() as observer:
        original = observer.execute('SELECT not_after FROM auth.sessions WHERE id=%s AND user_id=%s', [session, student]).fetchone()[0]
        holder.execute('BEGIN'); held = True
        try:
            holder.execute('SELECT id FROM public.profiles WHERE id=%s FOR UPDATE', [student])
            observer.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '2 seconds' WHERE id=%s AND user_id=%s", [session, student])
            ready, state = Event(), {}
            def read():
                with database.connect() as connection:
                    state['pid'] = connection.info.backend_pid; ready.set()
                    try:
                        with connection.transaction():
                            connection.execute("SET LOCAL lock_timeout='8s'")
                            connection.execute('SELECT public.service_student_history(%s,%s,%s,%s::jsonb)', [student, session, 'list', '{}'])
                    except psycopg.Error as error:
                        return error.sqlstate, error.diag.message_primary
                    return None
            with ThreadPoolExecutor(max_workers=1) as pool:
                pending = pool.submit(read)
                try:
                    require(ready.wait(2) and 'pid' in state, 'history_expiry_reader_not_started')
                    compat.wait_for_lock(observer, state['pid'], holder.info.backend_pid)
                    require(observer.execute('SELECT clock_timestamp()<not_after FROM auth.sessions WHERE id=%s', [session]).fetchone() == (True,), 'session_expired_before_observed_wait')
                    deadline = time.monotonic()+4
                    while observer.execute('SELECT clock_timestamp()>=not_after FROM auth.sessions WHERE id=%s', [session]).fetchone() != (True,):
                        require(time.monotonic()<deadline, 'history_expiry_deadline')
                        time.sleep(.02)
                finally:
                    holder.execute('ROLLBACK'); held = False
                result = pending.result(timeout=10)
            require(result and result[0] == 'P0001' and result[1] in ('learning_context_unavailable', 'student_history_forbidden'),
                    'history_waiting_expired_actor_not_refused')
        finally:
            if held:
                holder.execute('ROLLBACK')
            observer.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s AND user_id=%s', [original, session, student])
    require(compat.application_rows_hash(database) == before, 'history_expiry_probe_changed_learning')
    return {'actualProviderSession': True, 'independentLockWaitObservedBeforeExpiry': True,
            'expiredWaitingActorRefused': True, 'originalExpiryRestored': True, 'applicationRowsUnchanged': True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path)
    parser.add_argument('--validate-only', action='store_true')
    args = parser.parse_args()
    sources = [(name, (ROOT/name).read_text()) for name in (*PRIOR, HISTORY_SQL)]
    for _, text in sources:
        require(bool(parse_sql(text)), 'empty_candidate_sql')
    if args.validate_only:
        print('Parsed prior local candidates and new read-only history proposal; no services started.'); return
    require(args.evidence_dir is not None, 'evidence_directory_required')
    os.umask(0o077); output=args.evidence_dir.resolve(); output.mkdir(parents=True, exist_ok=True)
    private=output/'private-diagnostics'; private.mkdir(exist_ok=True)
    source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(); run=secrets.token_hex(12)
    proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'startedAt':datetime.now(timezone.utc).isoformat(),
           'productionTouched':False,'hostedTestTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,
           'humanReview':'deferred','boundary':'Owned actual Auth/REST/Edge read-only prior-curriculum history with synthetic records. Legacy pagination headers are constraint-valid fixture setup, not delivered assessment work. No browser/production/human acceptance claimed.',
           'runnerSources':hashes(),'checks':[]}
    def check(name):
        proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
    try:
        plan=load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-history-') as temporary:
            scratch=Path(temporary);bundle=scratch/'functions'
            subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            functions=json.loads((bundle/'source-manifest.json').read_text())
            require('get-student-history' in {f['name'] for f in functions}, 'history_route_not_staged')
            proof['functionSources']={'manifestSha256':digest(functions),'bundles':[{k:v for k,v in f.items() if k!='inputs'} for f in functions],
                'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
            with owned_database(plan,private,staging_gateway=True) as database:
                stack=database.stack;proof['componentImages']={**stack['images'],'database':stack['image'],'edge':EDGE_IMAGE}
                proof['forwardUpdates']=database.apply(plan)
                with database.connect() as connection,connection.transaction():
                    require(comparison.baseline.digest(capture(connection))==plan['headCatalogueSha256'],'starting_catalogue_not_plan_head')
                    for _,text in sources[:-1]:connection.execute(text)
                    before=capture(connection);connection.execute(sources[-1][1]);after=capture(connection)
                    proof['historyCatalogueDelta']=readonly_delta(before,after,sources[-1][1])
                    catalogue_hash=comparison.baseline.digest(after)
                    connection.execute("NOTIFY pgrst,'reload schema'")
                fixture=seed_roles(database,assessment_files=True,mastery=True)
                setup=seed_revision_contexts(database,fixture);first,other=setup['contexts'];control=setup['control']
                successor=create_successor(database,first);target=compat.target_context(first,successor)
                with database.connect() as connection:
                    first['unitCode']=connection.execute('SELECT unit_code_snapshot FROM public.curriculum_release_units WHERE curriculum_release_id=%s AND unit_id=%s',[first['release'],first['unit']]).fetchone()[0]
                admin=next(a['id'] for a in fixture['accounts'] if a['role']=='school_admin' and a['school']==first['schoolLabel'])
                reviewer=compat.create_admin(database);reviewer['school']=None;fixture['accounts'].append(reviewer)
                task=seed_writing(database,first,reviewer['id'],'history_submitted_'+run)
                draft_task=seed_writing(database,first,reviewer['id'],'history_draft_'+run)
                with service_runtime(database,bundle,run,source,private) as base:
                    tokens={a['id']:reversal.signin(stack,a) for a in fixture['accounts']}
                    original={}
                    for context in (first,other,control):
                        token=tokens[context['studentId']]
                        original[context['release']+context['studentId']]=[complete(base,stack,token,context,'diagnostic'),complete(base,stack,token,context,'practice')]
                    token=tokens[first['studentId']]
                    original[first['release']+first['studentId']]+=[complete(base,stack,token,first,'mastery_check',[True,False]),
                        complete(base,stack,token,first,'chapter_review'),complete(base,stack,token,first,'mastery_check')]
                    submitted=written(base,stack,token,first,'submit',{'taskId':task,'expectedRevision':0,'text':SUBMITTED_TEXT})
                    work=submitted['work'];submission=submitted['submissions'][0]
                    reviewed=written(base,stack,tokens[first['teacherId']],first,'review',{'workId':work['id'],'expectedRevision':work['revision'],
                        'decision':'return','feedback':FEEDBACK},teacher=True)
                    written(base,stack,token,first,'save',{'taskId':task,'expectedRevision':reviewed['work']['revision'],'text':PRIVATE_CANARY})
                    draft_only=written(base,stack,token,first,'save',{'taskId':draft_task,'expectedRevision':0,'text':PRIVATE_CANARY})
                    evidence_before=immutable_evidence(database,[first['studentId'],other['studentId']])
                    with database.connect() as connection:
                        original_report=connection.execute("SELECT metadata->'assessmentResultReporting' FROM public.learning_sessions WHERE id=%s",[original[first['release']+first['studentId']][0]]).fetchone()[0]
                    check('actual two-school/two-programme original learning, failed Mastery/required Review/retest and submitted writing/public return plus private drafts established')
                    before_reads=compat.application_rows_hash(database)
                    initial=all_history(base,stack,token)
                    ids={(row['kind'],row['id']) for row in initial}
                    require({('session',s) for s in original[first['release']+first['studentId']]} <= ids,'original_sessions_missing')
                    require(('writing',submission['id']) in ids,'submitted_writing_missing')
                    foreign_ids=set(original[other['release']+other['studentId']]+original[control['release']+control['studentId']])
                    require(not foreign_ids & {row['id'] for row in initial},'cross_school_or_subject_history_leak')
                    baseline=history(base,stack,token,'detail',{'kind':'session','id':original[first['release']+first['studentId']][0]})['item']
                    if original_report is not None:assert_saved_report(baseline['result']['reporting'],original_report)
                    else:require(baseline['result']['reporting'] is None and baseline['result']['basis']=='saved_summary','unreported_original_result_was_invented')
                    require(baseline['context']['curriculumReleaseId']==first['release'] and baseline['context']['enrollmentId']==first['enrollment'],'original_context_relabelled')
                    require(baseline['provenance']['policyBindingId'] and baseline['policy'],'original_policy_missing')
                    saved_details={}
                    for session_id in original[first['release']+first['studentId']]:
                        detail=history(base,stack,token,'detail',{'kind':'session','id':session_id})['item']
                        with database.connect() as connection:
                            saved_report,outcome,saved_policy,fingerprint,correct_n,answered_n,planned_n,percent=connection.execute("SELECT s.metadata->'assessmentResultReporting',s.assessment_result,b.policy_snapshot,b.snapshot_fingerprint,s.correct_count,s.answered_count,s.planned_item_count,s.score_percent FROM public.learning_sessions s JOIN public.assessment_policy_bindings b ON b.id=s.assessment_policy_binding_id WHERE s.id=%s",[session_id]).fetchone()
                        if saved_report is not None:assert_saved_report(detail['result']['reporting'],saved_report)
                        else:
                            require(detail['result']['basis']=='saved_summary' and detail['result']['reporting'] is None,'unreported_result_recomputed')
                            require((detail['result']['correct'],detail['result']['answered'],detail['result']['planned'],detail['result']['percent'])==(correct_n,answered_n,planned_n,percent),'saved_summary_counters_changed')
                        require(detail['result']['outcome']==outcome,'saved_assessment_outcome_changed')
                        require(detail['provenance']['policyFingerprint']==fingerprint,'saved_policy_fingerprint_changed')
                        require(all(detail['policy'].get(key)==saved_policy.get(key) for key in ('schemaVersion','policyKey','version','mode','scoringStrategy','plannedQuestionCount','minimumPercent')),'original_policy_replaced_by_current_rules')
                        saved_details[session_id]=detail
                    writing=history(base,stack,token,'detail',{'kind':'writing','id':submission['id']})['item']
                    require(writing['responseText']==SUBMITTED_TEXT and writing['writing']['submissionVersion']==1,'original_submission_changed')
                    require(any(r['feedback']==FEEDBACK for r in writing['reviews']),'published_review_missing')
                    require({row['id'] for row in initial if row['kind']=='writing'}=={submission['id']},'draft_or_non_submission_work_listed')
                    history(base,stack,token,'detail',{'kind':'writing','id':draft_only['work']['id']},status=404)
                    filtered=all_history(base,stack,token,{'enrollmentId':first['enrollment'],'unitId':first['unit']})
                    require({(r['kind'],r['id']) for r in filtered}==ids,'exact_current_course_filter_mismatch')
                    require(initial==all_history(base,stack,token),'identical_history_read_changed_result')
                    require(compat.application_rows_hash(database)==before_reads,'history_reads_wrote_application_data')
                    check('owned exact original result/policy/submission and published review readable; private drafts and other-school records excluded with identical immutable application state')
                    with database.connect() as connection,connection.transaction():reversal.swap(connection,first['release'],target['release'])
                    fresh,fresh_context=add_fresh_learner(database,fixture,target);tokens[fresh['id']]=reversal.signin(stack,fresh)
                    fresh_session=complete(base,stack,tokens[fresh['id']],fresh_context,'diagnostic')
                    status,unfinished=call(base,stack,tokens[fresh['id']],'start-learning-session',{**reversal.selection(fresh_context),'mode':'practice'})
                    require(status==200 and unfinished.get('session'),'unfinished_fixture_launch_failed')
                    unfinished_id=unfinished['session']['id'];reversal.answer(base,stack,tokens[fresh['id']],unfinished_id)
                    require(('session',unfinished_id) not in {(row['kind'],row['id']) for row in all_history(base,stack,tokens[fresh['id']])},'unfinished_session_listed_as_completed_history')
                    history(base,stack,tokens[fresh['id']],'detail',{'kind':'session','id':unfinished_id},status=404)
                    before_reads=compat.application_rows_hash(database)
                    require(all(history(base,stack,token,'detail',{'kind':'session','id':identity})['item']==saved for identity,saved in saved_details.items()),'retirement_changed_original_history')
                    for route,payload in [('get-student-dashboard',reversal.selection(first)),('start-learning-session',{**reversal.selection(first),'mode':'practice'}),
                                          ('get-session-item',{'sessionId':baseline['id']})]:
                        status,_=call(base,stack,token,route,payload);require(status==403,'retired_delivery_access_widened:'+route)
                    history(base,stack,token,'detail',{'kind':'session','id':fresh_session},status=404)
                    require(compat.application_rows_hash(database)==before_reads,'retired_history_or_denials_wrote_learning')
                    check('retired R1 remains readable while retired dashboard/start/serve remain denied; fresh successor learner stays separate')
                    with database.connect() as connection,connection.transaction():reversal.swap(connection,target['release'],first['release'])
                    require(history(base,stack,token,'detail',{'kind':'session','id':baseline['id']})['item']==baseline,'rollback_changed_original_result')
                    require(history(base,stack,tokens[fresh['id']],'detail',{'kind':'session','id':fresh_session})['item']['context']['curriculumReleaseId']==target['release'],'rollback_hid_successor_history')
                    evidence_after_reversal=immutable_evidence(database,[first['studentId'],other['studentId']])
                    require(evidence_after_reversal==evidence_before,'history_or_swaps_rewrote_original_evidence')
                    check('rollback keeps both original and now-retired successor results under their actual curriculum identities without evidence rewriting')
                    close_context(database,first,admin)
                    before_reads=compat.application_rows_hash(database)
                    require(history(base,stack,token,'detail',{'kind':'session','id':baseline['id']})['item']==baseline,'closed_context_hid_original_history')
                    require(history(base,stack,token,'detail',{'kind':'writing','id':submission['id']})['item']==writing,'closed_context_hid_original_submission')
                    status,_=call(base,stack,token,'start-learning-session',{**reversal.selection(first),'mode':'practice'});require(status==403,'closed_enrollment_launch_allowed')
                    status,nav=call(base,stack,token,'get-student-classes',{});require(status==200 and not nav.get('contexts'),'closed_learner_has_active_context')
                    require(compat.application_rows_hash(database)==before_reads,'closed_history_reads_wrote_application_data')
                    check('ended membership/enrollment, ended teacher assignment, archived class and closed year retain self-history with no active course or launch entitlement')
                    legacy,recognized_legacy_reports=seed_legacy_headers(database,first)
                    before_reads=compat.application_rows_hash(database)
                    page=history(base,stack,token,payload={'offset':0});require(len(page['items'])==25 and page['hasMore'] is True and page['nextOffset']==25,'first_history_page_boundary_invalid')
                    all_rows=all_history(base,stack,token)
                    require(set(legacy)<={r['id'] for r in all_rows},'unbound_legacy_dropped_from_global_history')
                    for ordinal,identity in enumerate(legacy[:2]):
                        row=history(base,stack,token,'detail',{'kind':'session','id':identity})['item']
                        require(row['provenance']['status']=='unavailable' and row['context']['status']=='unavailable','legacy_context_invented')
                        assert_saved_report(row['result']['reporting'],recognized_legacy_reports[ordinal],bound_criteria=False)
                        require(row['result']['basis']=='saved_reporting','recognized_legacy_result_uses_raw_summary')
                    malformed=history(base,stack,token,'detail',{'kind':'session','id':legacy[-1]})['item']
                    require(malformed['provenance']['status']=='unavailable' and malformed['context']['status']=='unavailable' and malformed['result']['reporting'] is None,'legacy_provenance_invented_or_unknown_report_exposed')
                    require(malformed['result']['basis']=='unavailable' and all(malformed['result'].get(key) is None for key in ('correct','answered','planned','percent','outcome')),'malformed_explicit_report_fell_back_to_raw_grade')
                    filtered=all_history(base,stack,token,{'enrollmentId':first['enrollment'],'unitId':first['unit']})
                    require(not set(legacy)&{r['id'] for r in filtered},'legacy_attached_to_current_enrollment')
                    require(compat.application_rows_hash(database)==before_reads,'paginated_history_reads_wrote_application_data')
                    check('25-row pagination is deterministic/duplicate-free; explicit synthetic legacy headers remain globally visible with unavailable provenance and no guessed course attachment/private metadata')
                    before_reads=compat.application_rows_hash(database)
                    for alien in foreign_ids|{fresh_session,str(uuid4())}:
                        history(base,stack,token,'detail',{'kind':'session','id':alien},status=404)
                    foreign_filter=history(base,stack,token,payload={'enrollmentId':other['enrollment'],'unitId':other['unit']})
                    require(foreign_filter['items']==[] and foreign_filter['hasMore'] is False and foreign_filter['nextOffset'] is None,'foreign_filter_leaked_or_invented_history')
                    for account in fixture['accounts']:
                        if account['role']!='student':history(base,stack,tokens[account['id']],status=403)
                    history(base,stack,None,status=401)
                    for body in ({'action':'list','studentId':other['studentId']},{'action':'list','payload':{'studentId':other['studentId']}},
                                 {'action':'save','payload':{}},{'action':'list','payload':{'offset':-1}},
                                 {'action':'list','payload':{'offset':1.5}},{'action':'list','payload':{'enrollmentId':first['enrollment']}},
                                 {'action':'detail','payload':{'kind':'session','id':baseline['id'],'answerKey':RAW_CANARY}}):
                        status,_=call(base,stack,token,'get-student-history',body);require(status==400,'history_invalid_or_spoofed_request_allowed')
                    for ordinary in (token,tokens[first['teacherId']]):
                        status,_=request(stack['rest'],'POST','/rpc/service_student_history',{'p_student_id':first['studentId'],'p_auth_session_id':compat.claims(token)['session_id'],'p_action':'list','p_payload':{}},ordinary)
                        require(status in (401,403,404),'ordinary_direct_history_rpc_allowed')
                    require(compat.application_rows_hash(database)==before_reads,'history_refusals_wrote_application_data')
                    check('anonymous/nonstudent/spoofed actor/malformed payload/foreign or nonexistent details/direct ordinary RPC are refused uniformly without application writes')
                    proof['expiredSessionAfterWait']=expired_wait_probe(database,first['studentId'],token)
                    check('actual Auth-session expiry after independently observed lock wait is rechecked and refused; original expiry/application rows restored')
                    with database.connect() as connection:
                        proof['preservation']={'applicationRowsSha256':compat.application_rows_hash(database),
                            'originalLearningEvidenceBeforeRetirementSha256':evidence_before,'originalLearningEvidenceAfterRollbackSha256':evidence_after_reversal,
                            'finalLearningEvidenceIncludingSyntheticHeadersSha256':immutable_evidence(database,[first['studentId'],other['studentId']]),
                            'originalResultJsonSha256':digest(original_report),'ownSubmittedTextSha256':hashlib.sha256(SUBMITTED_TEXT.encode()).hexdigest(),
                            'realCompletedLearningSessions':connection.execute("SELECT count(*) FROM public.learning_sessions WHERE assessment_policy_binding_id IS NOT NULL AND status='completed'").fetchone()[0],
                            'unfinishedPracticePreserved':connection.execute("SELECT status,answered_count FROM public.learning_sessions WHERE id=%s",[unfinished_id]).fetchone()==('active',1),
                            'answers':connection.execute('SELECT count(*) FROM public.attempts').fetchone()[0],
                            'syntheticUnboundPaginationHeaders':len(legacy),'syntheticRecognizedLegacyReportFormats':['v2 selected response','v3 normalized points'],'submittedWritingVersions':connection.execute('SELECT count(*) FROM public.written_submissions').fetchone()[0],
                            'allHistoryReadBatchesPreservedApplicationRows':True}
                    for actor,credential in tokens.items():
                        status,_=request(stack['auth'],'POST','/logout?scope=global',token=credential);require(status in (200,204),'local_logout_failed')
                    status,revoked=call(base,stack,token,'get-student-history',{'action':'list','payload':{}})
                    require(status in (401,403) and revoked.get('error') in ('unauthorized','student_history_forbidden'),'revoked_session_history_allowed')
                    check('revoked real Auth session loses history immediately; all owned Auth sessions closed')
                with database.connect() as connection,connection.transaction():
                    require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'auth_sessions_left_open')
                    require(comparison.baseline.digest(capture(connection))==catalogue_hash,'candidate_catalogue_changed_during_run')
                docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
            require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'owned_container_survived')
            result=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True)
            require(result.returncode==1 and not result.stdout.strip() and ('no such network' in result.stderr.lower() or 'not found' in result.stderr.lower()),'network_cleanup_unverified')
        require(not scratch.exists(),'temporary_bundle_survived')
        require(proof['runnerSources']==hashes(),'runner_or_candidate_changed_during_execution')
        require(all(hashlib.sha256((ROOT/path).read_bytes()).hexdigest()==value for path,value in proof['functionSources']['inputs'].items()),'edge_input_changed_during_execution')
        proof['runnerAndCandidateUnchangedDuringExecution']=True;proof['ownedCleanupVerified']=True
        check('source hashes/catalogue stable; all actual Auth sessions and only owned containers/network/temporary bundles removed')
        proof['passed']=True
    except Exception as error:
        proof['failureType']=type(error).__name__; (private/'failure.txt').write_text(traceback.format_exc())
        print('FAIL local learner history; private diagnosis retained',flush=True)
    finally:
        proof['finishedAt']=datetime.now(timezone.utc).isoformat();(output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
