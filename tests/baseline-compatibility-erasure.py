#!/usr/bin/env python3
"""Qualify prepared account erasure with real owned Auth/REST/Edge only.

The fixture first reproduces the prior institutional erasure failure through
the normal approved executor, installs only erasure.sql, and retries the same
irreversible request. No production, existing stack, DSN or credentials can be
selected. Human approvals and pilot history below are explicitly fictional.
The learner uploads a PDF through the real task API. Its real upload lease must
expire naturally before deletion; no clock, lease or queue gate is bypassed.
"""
import argparse
from collections import Counter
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
import time
from threading import Event
import traceback
import urllib.error
import urllib.request
from uuid import uuid4

import psycopg
from psycopg import sql
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt, CreateStmt

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests/fixtures')]
from fresh_update_bridge import load_plan, owned_database, capture, comparison
from fresh_baseline_stack import request
from staging_stack import seed_roles, service_runtime, EDGE_IMAGE
from staging_curriculum_revision import seed_revision_contexts, create_successor, add_fresh_learner

spec = importlib.util.spec_from_file_location('erasure_compatibility_helpers', ROOT / 'tests/baseline-compatibility-integration.py')
compat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(compat)
reversal, require, digest = compat.reversal, compat.require, compat.digest
ERASURE = 'supabase/proposals/baseline-compatibility/erasure.sql'
FILES = (*compat.RUNNER_FILES, 'tests/baseline-compatibility-erasure.py', ERASURE,
         'tests/staging-gateway.test.mjs')
ROUTES = compat.ROUTES | {'manage-admin-account', 'manage-my-privacy', 'manage-teacher-task-drafts',
                          'manage-teacher-task-delivery', 'manage-teacher-task-student-work'}


def hashes():
    return {path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest() for path in FILES}


def call(base, stack, token, route, body):
    require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', base) and route in ROUTES, 'nonlocal_or_unreviewed_route')
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    req = urllib.request.Request(base + '/functions/v1/' + route, method='POST',
        headers={'apikey': stack['anonToken'], 'Authorization': 'Bearer ' + token,
                 'Content-Type': 'application/json'}, data=json.dumps(body).encode())
    try:
        response = opener.open(req, timeout=45)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, json.loads(response.read())


def create_global_admin(database):
    account = {'id': None, 'role': 'admin', 'email': secrets.token_hex(12) + '@example.invalid',
               'password': secrets.token_urlsafe(30)}
    status, user = request(database.stack['auth'], 'POST', '/admin/users', {
        'email': account['email'], 'password': account['password'], 'email_confirm': True,
        'role': 'authenticated', 'user_metadata': {'display_name': 'Synthetic local erasure administrator'}}, database.stack['serviceToken'])
    require(status == 200 and user.get('id'), 'global_admin_creation_failed')
    account['id'] = user['id']
    with database.connect() as connection, connection.transaction():
        require(connection.execute('SELECT role::text,account_status FROM public.profiles WHERE id=%s', [account['id']]).fetchone()
                == ('student', 'active'), 'admin_initial_placeholder_invalid')
        require(connection.execute('SELECT count(*) FROM auth.sessions WHERE user_id=%s', [account['id']]).fetchone() == (0,), 'admin_bootstrap_after_activity')
        connection.execute('DELETE FROM public.profiles WHERE id=%s', [account['id']])
        connection.execute("INSERT INTO public.profiles(id,role,display_name) VALUES (%s,'admin','Synthetic local erasure administrator')", [account['id']])
    return account


def complete(base, stack, token, context, mode, correct=True):
    started = reversal.launch(base, stack, token, context, mode)
    session = started['session']['id']
    for ordinal in range(2):
        question = reversal.item(base, stack, token, session)
        payload = reversal.answer_payload(session, question)
        if not (correct[ordinal] if isinstance(correct, list) else correct):
            option = next(o for o in question['item']['options'] if o['content_hy'].startswith('Other '))
            payload['response']['value'] = option['option_key']
        status, response = call(base, stack, token, 'submit-answer', payload)
        require(status == 200 and response.get('attemptId'), 'actual_learning_completion_failed:' + mode)
    require(reversal.item(base, stack, token, session).get('complete'), 'learning_session_not_complete:' + mode)
    return session


def seed_receipts(database, contexts, admin, baselines):
    """Constraint-valid synthetic receipts exercise existing immutable shapes."""
    with database.connect() as connection, connection.transaction():
        pilot = str(uuid4())
        connection.execute('''INSERT INTO public.pilot_runs(id,run_key,target_curriculum_release_id,cohort_label,status,
          privacy_policy_version,notes,created_by,updated_by) VALUES (%s,%s,%s,'Synthetic erasure cohort','planning',
          'synthetic-local-only','Synthetic local retention/erasure fixture; no real human review',%s,%s)''',
          [pilot, 'synthetic_erasure_' + secrets.token_hex(6), contexts[0]['release'], admin['id'], admin['id']])
        for context in contexts:
            connection.execute('''INSERT INTO public.student_account_acceptances(student_id,invitation_id,acceptance_version,display_name_at_acceptance)
                VALUES (%s,%s,'student-school-access-v1','Synthetic consent fixture')''', [context['studentId'], context['invitation']])
            participant = str(uuid4())
            connection.execute('''INSERT INTO public.pilot_participants(id,pilot_run_id,student_id,adult_confirmed,authorization_basis,
              participation_purpose,authorized_scope,operational_owner_id,supervising_teacher_id,authorization_policy_version,
              authorized_at,evidence_start_at) VALUES (%s,%s,%s,true,'Fictional local fixture only','Synthetic erasure test',
              '{}'::jsonb,%s,%s,'synthetic-local-only',clock_timestamp(),clock_timestamp())''',
              [participant, pilot, context['studentId'], admin['id'], context['teacherId']])
            connection.execute('''INSERT INTO public.pilot_participant_events(pilot_participant_id,event_type,effective_at,recorded_by,reason)
              VALUES (%s,'authorized',clock_timestamp(),%s,'Fictional fixture only; no actual participant authorization')''', [participant, admin['id']])
            connection.execute('''INSERT INTO public.recommendation_events(recommendation_instance_id,student_id,event_type,policy_scope,surface,action,
              target_skill_id,curriculum_release_id,assessment_blueprint_id,learning_model_configuration_id,model_provenance_status,learning_session_id,
              state_snapshot,recommendation_snapshot) VALUES (%s,%s,'issued','dashboard_orchestration','synthetic_erasure','continue_current_skill',
              %s,%s,%s,%s,'exact',%s,'{"synthetic":true}'::jsonb,'{"synthetic":true,"purpose":"erasure guard fixture"}'::jsonb)''',
              [str(uuid4()), context['studentId'], context['skill'], context['release'], context['blueprints']['diagnostic'],
               context['model'], baselines[context['studentId']]])
        codes = {}
        for context in contexts:
            code_id = str(uuid4()); codes[context['studentId']] = code_id
            connection.execute('''INSERT INTO public.institutional_join_codes(id,school_id,academic_year_id,class_id,
              teacher_assignment_id,subject_program_id,code_digest,issued_by,expires_at,used_by,used_at)
              VALUES (%s,%s,%s,%s,%s,%s,%s,%s,clock_timestamp()+interval '1 day',%s,clock_timestamp())''',
              [code_id, context['school'], context['year'], context['class'], context['assignment'], context['programme'],
               hashlib.sha256(secrets.token_bytes(32)).hexdigest(), context['teacherId'], context['studentId']])
        pending = str(uuid4()); context = contexts[0]
        connection.execute('''INSERT INTO public.institutional_join_codes(id,school_id,academic_year_id,class_id,
          teacher_assignment_id,subject_program_id,code_digest,issued_by,expires_at)
          VALUES (%s,%s,%s,%s,%s,%s,%s,%s,clock_timestamp()+interval '1 day')''',
          [pending, context['school'], context['year'], context['class'], context['assignment'], context['programme'],
           hashlib.sha256(secrets.token_bytes(32)).hexdigest(), context['teacherId']])
        historical = str(uuid4())
        connection.execute('''INSERT INTO public.academic_identity_events(table_name,row_id,operation,old_value,new_value,actor_id)
          VALUES ('institutional_class_enrollments',%s,'DELETE',%s::jsonb,NULL,%s)''',
          [historical, json.dumps({'id': historical, 'student_id': context['studentId'], 'school_id': context['school']}), admin['id']])
    return {'pilot': pilot, 'consumedCodes': codes, 'pendingTeacherCode': pending, 'historicalRow': historical}


def control_pdf():
    objects = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
               b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>']
    data, offsets = b'%PDF-1.4\n', [0]
    for number, body in enumerate(objects, 1):
        offsets.append(len(data)); data += str(number).encode() + b' 0 obj\n' + body + b'\nendobj\n'
    position = len(data)
    data += b'xref\n0 4\n0000000000 65535 f \n' + b''.join(f'{offset:010d} 00000 n \n'.encode() for offset in offsets[1:])
    return data + b'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n' + str(position).encode() + b'\n%%EOF\n'


def upload_learner_file(base, database, tokens, context):
    stack = database.stack
    teacher = tokens[context['teacherId']]
    selected = {'assignmentId': context['assignment'], 'curriculumReleaseId': context['release'], 'unitId': context['unit']}
    definition = {'schemaVersion': 'teacher-task-v1', 'title': 'Synthetic erasure upload', 'instructions': 'Upload the synthetic PDF.',
                  'source': {'kind': 'text', 'text': 'Synthetic local file task.'},
                  'response': {'kind': 'document', 'allowedFormats': ['pdf']}, 'assessment': {'kind': 'feedback'}}
    status, created = call(base, stack, teacher, 'manage-teacher-task-drafts', {'action': 'create', 'context': selected,
        'payload': {'requestId': str(uuid4()), 'definition': definition}})
    require(status == 200 and created.get('draft'), 'actual_file_task_draft_failed:' + str(status) + ':' + str(created.get('error')))
    draft = created['draft']
    status, preview = call(base, stack, teacher, 'manage-teacher-task-delivery', {'action': 'preview', 'context': selected, 'payload': {'id': draft['id']}})
    require(status == 200, 'actual_file_task_preview_failed')
    status, assigned = call(base, stack, teacher, 'manage-teacher-task-delivery', {'action': 'assign', 'context': selected,
        'payload': {'id': draft['id'], 'expectedRevision': draft['revision'], 'definition': draft['definition'],
                    'requestId': str(uuid4()), 'rosterFingerprint': preview['rosterFingerprint'], 'mode': 'selected', 'enrollmentIds': [context['enrollment']]}})
    require(status == 200 and assigned.get('delivery'), 'actual_file_task_delivery_failed')
    delivery = assigned['delivery']['id']; learner_context = reversal.selection(context)
    boundary = 'haiedu-' + secrets.token_hex(16); content = control_pdf()
    payload = {'action': 'upload', 'context': learner_context, 'payload': {'id': delivery, 'requestId': str(uuid4()), 'format': 'pdf'}}
    body = ('--' + boundary + '\r\nContent-Disposition: form-data; name="request"\r\nContent-Type: application/json\r\n\r\n'
            + json.dumps(payload) + '\r\n--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="synthetic.pdf"\r\nContent-Type: application/pdf\r\n\r\n').encode()
    body += content + ('\r\n--' + boundary + '--\r\n').encode()
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    req = urllib.request.Request(base + '/functions/v1/manage-teacher-task-student-files', method='POST', data=body,
        headers={'apikey': stack['anonToken'], 'Authorization': 'Bearer ' + tokens[context['studentId']], 'Content-Type': 'multipart/form-data; boundary=' + boundary})
    try:
        response = opener.open(req, timeout=45)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        result = json.loads(response.read()); status = response.status
    require(status == 200 and result.get('file'), 'actual_student_file_upload_failed:' + str(status) + ':' + str(result.get('error')))
    file = result['file']
    status, saved = call(base, stack, tokens[context['studentId']], 'manage-teacher-task-student-work', {
        'action': 'save', 'context': learner_context, 'payload': {'id': delivery, 'expectedRevision': 0, 'content': {'kind': 'document', 'fileId': file['id']}}})
    require(status == 200, 'actual_uploaded_file_save_failed')
    status, submitted = call(base, stack, tokens[context['studentId']], 'manage-teacher-task-student-work', {
        'action': 'submit', 'context': learner_context, 'payload': {'id': delivery, 'expectedRevision': saved['work']['revision'],
            'content': {'kind': 'document', 'fileId': file['id']}, 'requestId': str(uuid4())}})
    require(status == 200 and submitted.get('receipt'), 'actual_uploaded_file_submit_failed')
    with database.connect() as connection:
        path, lease = connection.execute('SELECT object_path,upload_lease_until FROM public.teacher_task_response_files WHERE id=%s AND student_id=%s',
                                        [file['id'], context['studentId']]).fetchone()
    status, uploaded = request(stack['storage'], 'GET', '/object/authenticated/teacher-task-files/' + path, token=stack['serviceToken'])
    require(status == 200 and isinstance(uploaded, bytes) and uploaded == content, 'actual_uploaded_file_bytes_mismatch')
    print('INFO actual learner upload lease expires at ' + lease.astimezone(timezone.utc).isoformat(), flush=True)
    return {'path': path, 'lease': lease, 'sha256': hashlib.sha256(content).hexdigest(), 'bytes': len(content)}


def wait_for_real_file_lease(database, request_id):
    with database.connect() as connection:
        deadline = time.monotonic() + 16 * 60
        while True:
            remaining = connection.execute('SELECT greatest(0,extract(epoch FROM max(not_before)-clock_timestamp())) FROM public.teacher_task_storage_deletions WHERE request_id=%s AND deleted_at IS NULL', [request_id]).fetchone()[0]
            if not remaining or remaining <= 0:
                break
            require(time.monotonic() < deadline, 'real_upload_lease_did_not_expire')
            print('INFO waiting for actual upload lease: ' + str(int(remaining)) + ' seconds remaining', flush=True)
            time.sleep(min(30, float(remaining) + .05))


def upload_control(database, context):
    path = context['school'] + '/' + str(uuid4()) + '.pdf'
    content = control_pdf()
    status, _ = request(database.stack['storage'], 'POST', '/object/teacher-task-files/' + path,
                        content, database.stack['serviceToken'], content_type='application/pdf')
    require(status == 200, 'private_control_upload_failed')
    with database.connect() as connection:
        require(connection.execute('UPDATE storage.objects SET owner=%s,owner_id=%s WHERE bucket_id=%s AND name=%s',
            [context['teacherId'], context['teacherId'], 'teacher-task-files', path]).rowcount == 1, 'private_control_owner_missing')
    return path, hashlib.sha256(content).hexdigest()


def verify_control(database, path, expected):
    status, content = request(database.stack['storage'], 'GET', '/object/authenticated/teacher-task-files/' + path,
                              token=database.stack['serviceToken'])
    require(status == 200 and isinstance(content, bytes) and hashlib.sha256(content).hexdigest() == expected, 'other_school_private_bytes_changed')
    status, _ = request(database.stack['storage'], 'GET', '/object/authenticated/teacher-task-files/' + path,
                        token=database.stack['anonToken'])
    require(status >= 400, 'private_control_publicly_readable')


def erasure_catalogue_delta(before, after, text):
    statements = [raw.stmt for raw in parse_sql(text)]
    functions = {'.'.join(part.sval for part in node.funcname) for node in statements if isinstance(node, CreateFunctionStmt)}
    tables = {(node.relation.schemaname, node.relation.relname) for node in statements if isinstance(node, CreateStmt)}
    result = {}
    for category in ('schemas', 'enums', 'defaultPrivileges', 'triggers'):
        require(before[category] == after[category], 'erasure_changed_unregistered_catalogue:' + category)
    for category in ('functions', 'relations'):
        key = lambda row: (row['schema'], row['name'], row.get('arguments', ''))
        old, new = ({key(row): row for row in catalogue[category] or []} for catalogue in (before, after))
        require(set(old) <= set(new), 'erasure_removed_catalogue_object')
        added, changed = set(new) - set(old), {k for k in old if old[k] != new[k]}
        if category == 'functions':
            require(all(k[0] + '.' + k[1] in functions for k in added | changed), 'erasure_changed_undeclared_function')
        else:
            require(not changed and {k[:2] for k in added} == tables, 'erasure_changed_existing_relation_or_fk')
        result[category] = {'added': [list(k) for k in sorted(added)], 'changed': [list(k) for k in sorted(changed)]}
    return result


def application_rows(database):
    with database.connect() as connection, connection.transaction():
        connection.execute("SET LOCAL timezone='UTC'")
        tables = connection.execute("SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private') AND c.relkind='r' ORDER BY 1,2").fetchall()
        return {schema + '.' + table: [row[0] for row in connection.execute(sql.SQL('SELECT to_jsonb(r)::text FROM {} r').format(sql.Identifier(schema, table)))]
                for schema, table in tables}


def owned_ids(database, student):
    result = {student}
    with database.connect() as connection:
        for table, field in (('learning_sessions', 'student_id'), ('attempts', 'student_id'), ('institutional_class_enrollments', 'student_id'),
                ('institutional_memberships', 'person_id'), ('institutional_invitations', 'recipient_user_id'), ('account_deletion_requests', 'user_id'),
                ('written_work', 'student_id'), ('pilot_participants', 'student_id'), ('student_account_acceptances', 'student_id'),
                ('chapter_mastery_states', 'student_id'), ('teacher_task_submissions', 'student_id'), ('teacher_task_response_files', 'student_id')):
            result.update(str(row[0]) for row in connection.execute(sql.SQL('SELECT id FROM public.{} WHERE {}=%s').format(sql.Identifier(table), sql.Identifier(field)), [student]))
        result.update(str(row[0]) for row in connection.execute('SELECT i.id FROM public.learning_session_items i JOIN public.learning_sessions s ON s.id=i.session_id WHERE s.student_id=%s', [student]))
        result.update(str(row[0]) for row in connection.execute('SELECT id FROM private.baseline_compatibility_mappings WHERE student_id=%s', [student]))
    return result


def retained_rows(rows, identities):
    return {table: Counter(hashlib.sha256(row.encode()).hexdigest() for row in values
                          if not any(identity in row for identity in identities)) for table, values in rows.items()}


def check_retention(before, after):
    for table, rows in before.items():
        actual = Counter(hashlib.sha256(row.encode()).hexdigest() for row in after[table])
        require(not (rows - actual), 'erasure_changed_unrelated_rows:' + table)


def academic_audit_guard_probes(database, first, other, admin):
    before = compat.application_rows_hash(database)
    probes = ((first['enrollment'], first['studentId'], other['studentId'], None, 'student_erasure_scope_invalid'),
              (str(uuid4()), other['studentId'], first['studentId'], None, 'student_erasure_scope_invalid'),
              (str(uuid4()), first['studentId'], None, 'teacher', 'staff_offboarding_required'))
    for row_id, old_student, new_student, staff_role, expected in probes:
        with database.connect() as connection, connection.transaction():
            table, key = ('institutional_memberships', 'person_id') if staff_role else ('institutional_class_enrollments', 'student_id')
            old = {'id': row_id, key: old_student}
            if staff_role:
                old['role'] = staff_role
            new = {'id': row_id, key: new_student} if new_student else None
            connection.execute('INSERT INTO public.academic_identity_events(table_name,row_id,operation,old_value,new_value,actor_id) VALUES (%s,%s,%s,%s::jsonb,%s::jsonb,%s)',
                [table, row_id, 'UPDATE' if new else 'DELETE', json.dumps(old), json.dumps(new), admin['id']])
            try:
                with connection.transaction():
                    connection.execute('SELECT public.erase_student_data(%s)', [first['studentId']])
            except psycopg.Error as error:
                require(error.sqlstate == 'P0001' and error.diag.message_primary == expected, 'historical_audit_boundary_not_refused')
            else:
                raise RuntimeError('historical_audit_boundary_allowed')
            raise psycopg.Rollback()
    require(compat.application_rows_hash(database) == before, 'historical_guard_probes_changed_application_rows')
    return {'mixedLiveHistoryRefused': True, 'reassignedDeletedHistoryRefused': True,
            'historicalStaffMembershipRefused': True, 'allProbesRolledBack': True}


def exercise_academic_update_races(database, first, school_admin, *, expected_audit_absent=True, enrollment_only=False):
    results = []
    for kind, function, identity in (
        ('enrollment', 'service_end_institutional_enrollment_14b', first['enrollment']),
        ('membership', 'service_end_institutional_membership_14b', first['studentMember']),
    ):
        if enrollment_only and kind != 'enrollment':
            continue
        ready, state = Event(), {}
        with database.connect() as staff, database.connect() as observer:
            staff.execute('BEGIN')
            held = True
            try:
                staff.execute("SET LOCAL statement_timeout='10s'")
                changed = staff.execute(sql.SQL('SELECT public.{}(%s,%s,%s)').format(sql.Identifier(function)),
                                        [school_admin, identity, 'administrative']).fetchone()[0]
                require(changed is True, 'real_staff_end_operation_failed:' + kind)
                table = 'institutional_class_enrollments' if kind == 'enrollment' else 'institutional_memberships'
                late_event = staff.execute('SELECT max(id) FROM public.academic_identity_events WHERE table_name=%s AND row_id=%s', [table, identity]).fetchone()[0]
                require(late_event is not None, 'staff_update_did_not_emit_audit')
                def erase_probe():
                    with database.connect() as connection:
                        state['pid'] = connection.info.backend_pid; ready.set()
                        with connection.transaction():
                            connection.execute("SET LOCAL lock_timeout='8s'")
                            connection.execute("SET LOCAL statement_timeout='10s'")
                            connection.execute('SELECT public.erase_student_data(%s)', [first['studentId']])
                            count = connection.execute('SELECT count(*) FROM public.academic_identity_events WHERE id=%s', [late_event]).fetchone()[0]
                            require((count == 0) == expected_audit_absent, 'late_audit_regression_control_unexpected:' + kind)
                            require(connection.execute('SELECT count(*) FROM public.profiles WHERE id=%s', [first['studentId']]).fetchone() == (0,), 'probe_did_not_erase_target')
                            state['lateAuditRemovedInsideEraser'] = count == 0
                            raise psycopg.Rollback()
                with ThreadPoolExecutor(max_workers=1) as pool:
                    pending = pool.submit(erase_probe)
                    try:
                        require(ready.wait(2) and 'pid' in state, 'eraser_race_not_started')
                        compat.wait_for_lock(observer, state['pid'], staff.info.backend_pid)
                    finally:
                        staff.execute('COMMIT'); held = False
                    pending.result(timeout=10)
            finally:
                if held:
                    staff.execute('ROLLBACK')
        with database.connect() as connection:
            require(connection.execute('SELECT count(*) FROM public.profiles WHERE id=%s', [first['studentId']]).fetchone() == (1,), 'eraser_probe_not_rolled_back')
            require(connection.execute('SELECT count(*) FROM public.academic_identity_events WHERE id=%s', [late_event]).fetchone() == (1,), 'committed_staff_event_not_restored_by_probe_rollback')
            require(connection.execute('SELECT count(*) FROM private.student_erasure_scopes').fetchone() == (0,), 'race_capability_scope_leaked')
        results.append({'normalStaffRpc': function, 'independentEraserLockWaitObserved': True,
                        'lateAuditRemovedInsideEraser': state['lateAuditRemovedInsideEraser'],
                        'successfulErasureProbeRolledBack': True})
    return results


def function_definition(text, name):
    definitions = []
    for raw in parse_sql(text):
        if isinstance(raw.stmt, CreateFunctionStmt) and '.'.join(p.sval for p in raw.stmt.funcname) == name:
            end = raw.stmt_location + raw.stmt_len if raw.stmt_len else len(text)
            definitions.append(text[raw.stmt_location:end].strip().rstrip(';') + ';')
    require(len(definitions) == 1, 'control_function_not_unique')
    return definitions[0]


def reused_file_phase(path, proof):
    data = path.read_bytes(); previous = json.loads(data)
    file = previous.get('targetFile', {})
    require(all(file.get(key) is True for key in ('actualStudentApiUpload', 'actualSubmit', 'activeLeaseReturned202',
        'naturalExpiryWait', 'actualStorageRemovalAndListAck', 'queueIdentifiersCleared', 'bytesNoLongerReadable')), 'prior_actual_file_phase_not_verified')
    current_inputs = proof['functionSources']['inputs']; old_inputs = previous['functionSources']['inputs']
    sources = [p for p in current_inputs if p.startswith('supabase/functions/')]
    require(all(old_inputs.get(p) == current_inputs[p] for p in sources), 'reused_file_phase_edge_source_drift')
    fixture_sources = ('tests/fixtures/staging-gateway.ts', 'tests/fixtures/staging-services.json',
                      'tests/fixtures/fresh_baseline_stack.py', 'supabase/proposals/baseline-compatibility/schema.sql',
                      'supabase/proposals/baseline-compatibility/consumers.sql')
    require(all(previous['runnerSources'].get(p) == proof['runnerSources'][p] for p in fixture_sources), 'reused_file_phase_fixture_source_drift')
    require(previous['componentImages'] == proof['componentImages'], 'reused_file_phase_provider_image_drift')
    return {'artifactSha256': hashlib.sha256(data).hexdigest(), 'sourceEquivalentEdgeInputs': len(sources),
            'matchedFixtureSha256': {p: proof['runnerSources'][p] for p in fixture_sources},
            'fileSha256': file['sha256'], 'originalLeaseExpiryUtc': file['unchangedLeaseExpiryUtc'],
            'scope': 'Actual upload/lease/Storage phase only, completed before erasure candidate installation; current SQL is independently qualified below.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path)
    parser.add_argument('--validate-only', action='store_true')
    parser.add_argument('--without-target-upload', action='store_true', help='fresh current-SQL qualification with an empty target file queue, without altering file gates')
    parser.add_argument('--reuse-file-phase-evidence', type=Path, help='source-equivalent earlier actual upload/Storage receipt; required for the empty-queue composite run')
    parser.add_argument('--unfenced-control-sql', type=Path, help='previous receipt-pinned candidate used only for a bounded rollback-only regression control')
    args = parser.parse_args()
    sources = compat.candidate_sources()
    erasure_sql = (ROOT / ERASURE).read_text()
    require(bool(parse_sql(erasure_sql)), 'erasure_candidate_empty')
    control_text = args.unfenced_control_sql.resolve().read_text() if args.unfenced_control_sql else None
    if control_text is not None:
        require(args.reuse_file_phase_evidence is not None, 'control_receipt_required')
        previous = json.loads(args.reuse_file_phase_evidence.resolve().read_text())
        require(hashlib.sha256(control_text.encode()).hexdigest() == previous['runnerSources'][ERASURE], 'unfenced_control_not_receipt_pinned')
        function_definition(control_text, 'private.erase_student_data_legacy')
    if args.validate_only:
        print('Parsed all three explicit local candidates; no services started.')
        return
    require(args.evidence_dir is not None, 'evidence_directory_required')
    require(not args.without_target_upload or args.reuse_file_phase_evidence is not None, 'actual_file_phase_receipt_required')
    os.umask(0o077)
    output = args.evidence_dir.resolve(); output.mkdir(parents=True, exist_ok=True)
    private = output / 'private-diagnostics'; private.mkdir(exist_ok=True)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    run = secrets.token_hex(12)
    proof = {'schemaVersion': 1, 'runId': run, 'sourceCommit': source, 'passed': False,
        'startedAt': datetime.now(timezone.utc).isoformat(), 'productionTouched': False, 'hostedTestTouched': False,
        'githubActionsTriggered': False, 'productionQaDispatched': False, 'humanReview': 'deferred',
        'boundary': 'Actual owned local prepared erasure with real MFA/Auth/REST/Edge and real uploaded PDF whose unchanged lease expires naturally. Fictional acceptance/pilot receipts; other-school private PDF preservation control. No production or human-review approval claimed.',
        'runnerSources': hashes(), 'checks': []}
    if args.without_target_upload:
        proof['boundary'] = 'Fresh actual owned Auth/REST/Edge erasure SQL and concurrent staff-update qualification with zero target uploads. Source-equivalent actual upload/lease/Storage checkpoint is separately bound; no single-run full-file claim.'
    def check(name):
        proof['checks'].append({'name': name, 'passed': True}); print('PASS ' + name, flush=True)
    try:
        require(all(hashlib.sha256(text.encode()).hexdigest() == proof['runnerSources'][path] for path, text in [*sources, (ERASURE, erasure_sql)]), 'candidate_changed_after_parse')
        plan = load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-erasure-') as temporary:
            scratch = Path(temporary); bundle = scratch / 'functions'
            subprocess.run(['node', 'scripts/build-staging-functions.mjs', str(bundle)], cwd=ROOT, check=True)
            functions = json.loads((bundle / 'source-manifest.json').read_text())
            require({'manage-admin-account', 'manage-my-privacy'} <= {f['name'] for f in functions}, 'erasure_routes_not_registered')
            proof['functionSources'] = {'manifestSha256': digest(functions), 'bundles': [{k: v for k, v in row.items() if k != 'inputs'} for row in functions],
                                       'inputs': dict(sorted({k: v for row in functions for k, v in row['inputs'].items()}.items()))}
            with owned_database(plan, private, staging_gateway=True) as database:
                stack = database.stack
                proof['componentImages'] = {**stack['images'], 'database': stack['image'], 'edge': EDGE_IMAGE}
                if args.without_target_upload:
                    proof['filePhaseReuse'] = reused_file_phase(args.reuse_file_phase_evidence.resolve(), proof)
                proof['forwardUpdates'] = database.apply(plan)
                with database.connect() as connection, connection.transaction():
                    before = capture(connection)
                    require(comparison.baseline.digest(before) == plan['headCatalogueSha256'], 'starting_catalogue_not_plan_head')
                    for _, text in sources:
                        connection.execute(text)
                    connection.execute("NOTIFY pgrst,'reload schema'")
                    candidate = capture(connection)
                    proof['compatibilityCatalogueDelta'] = compat.catalogue_delta(before, candidate, sources)
                fixture = seed_roles(database, assessment_files=True, mastery=True)
                setup = seed_revision_contexts(database, fixture); contexts = setup['contexts']; control = setup['control']
                successor = create_successor(database, contexts[0])
                first, other = contexts; old, new = first['release'], successor['release']
                target = compat.target_context(first, successor)
                admin = create_global_admin(database)
                path, control_hash = upload_control(database, other)
                verify_control(database, path, control_hash)
                with service_runtime(database, bundle, run, source, private) as base:
                    tokens = {a['id']: reversal.signin(stack, a) for a in fixture['accounts']}
                    aal1 = reversal.signin(stack, admin); aal2 = compat.elevate_mfa(database, admin, aal1)
                    tokens[admin['id']] = aal2
                    learner_file = None if args.without_target_upload else upload_learner_file(base, database, tokens, first)
                    proof['targetFile'] = {'actualStudentApiUpload': False, 'actualSubmit': False, 'targetFileCount': 0} if learner_file is None else {
                        'actualStudentApiUpload': True, 'actualSubmit': True, 'sha256': learner_file['sha256'], 'bytes': learner_file['bytes'],
                        'unchangedLeaseExpiryUtc': learner_file['lease'].astimezone(timezone.utc).isoformat()}
                    supplementary = compat.seed_supplementary_consumers(database, target, admin, aal2)
                    baseline = {}
                    for context in (*contexts, control):
                        token = tokens[context['studentId']]
                        baseline[context['studentId']] = complete(base, stack, token, context, 'diagnostic')
                        complete(base, stack, token, context, 'practice')
                    # Control shares student B with another programme; retain the
                    # shared-programme original baseline separately.
                    with database.connect() as connection:
                        baseline[other['studentId']] = str(connection.execute("SELECT id FROM public.learning_sessions WHERE student_id=%s AND curriculum_release_id=%s AND mode='diagnostic'", [other['studentId'], old]).fetchone()[0])
                    first_token = tokens[first['studentId']]
                    complete(base, stack, first_token, first, 'mastery_check', [True, False])
                    complete(base, stack, first_token, first, 'chapter_review')
                    complete(base, stack, first_token, first, 'mastery_check')
                    seeded = seed_receipts(database, contexts, admin, baseline)
                    with database.connect() as connection:
                        require(connection.execute('SELECT count(*) FROM public.mastery_check_attempts a JOIN public.chapter_mastery_states s ON s.id=a.chapter_mastery_state_id WHERE s.student_id=%s AND a.preceding_required_review_id IS NOT NULL', [first['studentId']]).fetchone()[0] > 0, 'mastery_review_cycle_not_exercised')
                    scope = {'sourceReleaseId': old, 'targetReleaseId': new, 'unitId': first['unit']}
                    preview = compat.manage(base, stack, aal2, 'preview', scope)
                    version = compat.manage(base, stack, aal2, 'create', {**scope, 'sourceFingerprint': preview['sourceFingerprint'],
                        'targetFingerprint': preview['targetFingerprint'], 'definition': compat.mapping_definition(database, old, new), 'reason': compat.FICTIONAL_REASON})['version']
                    decision = {'versionId': version['id'], 'fingerprint': version['fingerprint'], 'reason': compat.FICTIONAL_REASON}
                    compat.manage(base, stack, aal2, 'qualify', decision)
                    compat.manage(base, stack, aal2, 'accept', {**decision, 'decisionReference': compat.FICTIONAL_REASON})
                    with database.connect() as connection, connection.transaction():
                        reversal.swap(connection, old, new)
                    mapping = compat.manage(base, stack, aal2, 'grant', {**decision, 'studentId': first['studentId'],
                        'enrollmentId': first['enrollment'], 'sourceSessionId': baseline[first['studentId']]})['mapping']
                    practice = reversal.launch(base, stack, first_token, target, 'practice')['session']['id']
                    reversal.answer(base, stack, first_token, practice)
                    status, guides = call(base, stack, first_token, 'get-unit-guides', reversal.selection(target))
                    require(status == 200 and guides['availability'] == 'available' and len(guides['guides']) == 1, 'mapped_guides_not_available')
                    status, work = compat.written(base, stack, first_token, target, 'save', {'taskId': supplementary['taskId'], 'expectedRevision': 0, 'text': 'Synthetic private learner draft for authorized erasure.'})
                    require(status == 200 and work['baselineCompleted'], 'mapped_writing_not_created')
                    with database.connect() as connection:
                        proof['targetInventoryBeforeRequest'] = {
                            'learningModes': dict(connection.execute('SELECT mode,count(*) FROM public.learning_sessions WHERE student_id=%s GROUP BY mode', [first['studentId']]).fetchall()),
                            'answers': connection.execute('SELECT count(*) FROM public.attempts WHERE student_id=%s', [first['studentId']]).fetchone()[0],
                            'recommendationEvents': connection.execute('SELECT count(*) FROM public.recommendation_events WHERE student_id=%s', [first['studentId']]).fetchone()[0],
                            'learnerFences': connection.execute("SELECT count(*) FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=%s", [first['studentId']]).fetchone()[0]}
                    check('real MFA admin; original Diagnostic/Practice/failed Mastery/Review/retest; mapped R2 Practice/guides/writing plus synthetic immutable receipts established')
                    retained_from_start = retained_rows(application_rows(database), owned_ids(database, first['studentId']))
                    status, requested = call(base, stack, first_token, 'manage-my-privacy', {'action': 'request_deletion'})
                    require(status == 200 and requested['request']['status'] == 'pending', 'self_deletion_request_failed')
                    cancelled_id = requested['request']['id']
                    status, _ = call(base, stack, aal1, 'manage-admin-account', {'action': 'approve_deletion', 'requestId': cancelled_id})
                    require(status == 403, 'aal1_erasure_admin_allowed')
                    status, _ = call(base, stack, tokens[other['teacherId']], 'manage-admin-account', {'action': 'approve_deletion', 'requestId': cancelled_id})
                    require(status == 403, 'teacher_erasure_admin_allowed')
                    status, approved = call(base, stack, aal2, 'manage-admin-account', {'action': 'approve_deletion', 'requestId': cancelled_id})
                    require(status == 200 and approved.get('irreversible') is False,
                            'deletion_approval_not_reversible:' + str(status) + ':' + str(approved.get('error', 'unexpected_response')))
                    status, cancelled = call(base, stack, first_token, 'manage-my-privacy', {'action': 'cancel_deletion'})
                    require(status == 200 and cancelled['request']['status'] == 'cancelled', 'approved_request_cancellation_failed')
                    status, _ = call(base, stack, first_token, 'get-student-dashboard', reversal.selection(target))
                    require(status == 200, 'cancellation_did_not_restore_learner_access')
                    check('real self-request/admin approval stays cancellable; teacher and aal1 admin denied; cancellation restores mapped learner access')
                    status, requested = call(base, stack, first_token, 'manage-my-privacy', {'action': 'request_deletion'})
                    require(status == 200 and requested['request']['id'] != cancelled_id, 'new_request_after_cancellation_failed')
                    request_id = requested['request']['id']
                    status, _ = call(base, stack, aal2, 'manage-admin-account', {'action': 'approve_deletion', 'requestId': request_id})
                    require(status == 200, 'second_deletion_approval_failed')
                    status, old_client = call(base, stack, aal2, 'manage-admin-account', {'action': 'execute_deletion', 'requestId': request_id})
                    require(status == 409 and old_client['error'] == 'deletion_client_update_required', 'legacy_client_not_refused')
                    reversal.sql_refused(database, 'SELECT public.erase_student_data(%s)', [first['studentId']], 'task_privacy_prepare_required')
                    executor = {'action': 'execute_deletion', 'requestId': request_id, 'executionProtocol': 'teacher-task-privacy-v1'}
                    if learner_file is not None:
                        status, pending = call(base, stack, aal2, 'manage-admin-account', executor)
                        require(status == 202 and pending.get('completed') is False and pending['erasure']['pendingFiles'] == 1, 'active_upload_lease_not_respected')
                        with database.connect() as connection:
                            require(connection.execute('SELECT count(*) FROM public.profiles WHERE id=%s', [first['studentId']]).fetchone() == (1,), 'active_lease_erased_profile_early')
                            require(connection.execute('SELECT count(*) FROM auth.users WHERE id=%s', [first['studentId']]).fetchone() == (1,), 'active_lease_erased_auth_early')
                        check('actual teacher-task PDF upload/submission queues one file; unchanged live lease returns 202 and retains profile/Auth')
                        wait_for_real_file_lease(database, request_id)
                    status, failed = call(base, stack, aal2, 'manage-admin-account', executor)
                    require(status == 503 and failed == {'error': 'student_data_erasure_failed', 'retryable': True}, 'prior_prepared_erasure_failure_not_reproduced')
                    with database.connect() as connection:
                        require(connection.execute('SELECT phase FROM public.teacher_task_erasure_jobs WHERE request_id=%s', [request_id]).fetchone() == ('data_erased',), 'failed_erasure_job_not_retryable')
                        require(connection.execute('SELECT count(*) FROM auth.sessions WHERE user_id=%s', [first['studentId']]).fetchone() == (0,), 'prepared_erasure_did_not_revoke_sessions')
                        require(connection.execute('SELECT banned_until>clock_timestamp() FROM auth.users WHERE id=%s', [first['studentId']]).fetchone() == (True,), 'prepared_erasure_did_not_ban_user')
                    status, rejected = call(base, stack, aal2, 'manage-admin-account', {'action': 'reject_deletion', 'requestId': request_id})
                    require(status == 409 and rejected.get('error') == 'deletion_execution_started', 'prepared_execution_still_reversible')
                    reversal.sql_refused(database, "UPDATE public.account_deletion_requests SET status='cancelled' WHERE id=%s", [request_id], 'deletion_execution_started')
                    try:
                        with database.connect() as connection, connection.transaction():
                            connection.execute('SELECT public.erase_student_data(%s)', [first['studentId']])
                    except psycopg.Error as error:
                        primary = error.diag.message_primary or ''
                        immutable = primary in ('recommendation_events is append-only', 'student account acceptances are immutable',
                                                'pilot_participants is append-only', 'pilot_participant_events is append-only')
                        require(error.sqlstate == '23503' or (error.sqlstate == 'P0001' and immutable), 'unexpected_prior_erasure_blocker')
                        proof['reproducedBlocker'] = {'sqlstate': error.sqlstate, 'schema': error.diag.schema_name,
                                                      'table': error.diag.table_name, 'constraint': error.diag.constraint_name,
                                                      'kind': 'immutable_learner_history' if immutable else 'restrictive_foreign_key'}
                    else:
                        raise RuntimeError('prior_erasure_blocker_missing')
                    check('unchanged real executor reaches prepared/banned/session-revoked state and reproduces protected-history erasure failure without partial profile erasure')
                    if learner_file is not None:
                        with database.connect() as connection:
                            queue = connection.execute('SELECT owner_id,asset_id,object_path,deleted_at IS NOT NULL FROM public.teacher_task_storage_deletions WHERE request_id=%s', [request_id]).fetchall()
                            require(queue == [(None, None, None, True)], 'actual_removed_file_queue_not_sanitized')
                            require(connection.execute('SELECT count(*) FROM storage.objects WHERE bucket_id=%s AND name=%s', ['teacher-task-files', learner_file['path']]).fetchone() == (0,), 'actual_target_storage_object_retained')
                        status, _ = request(stack['storage'], 'GET', '/object/authenticated/teacher-task-files/' + learner_file['path'], token=stack['serviceToken'])
                        require(status >= 400, 'actual_target_storage_bytes_still_readable')
                        proof['targetFile'].update({'activeLeaseReturned202': True, 'naturalExpiryWait': True,
                            'actualStorageRemovalAndListAck': True, 'queueIdentifiersCleared': True, 'bytesNoLongerReadable': True})
                        check('natural lease expiry permits real Storage remove/list/ack; target PDF is absent and queue identifiers clear before profile erasure')
                    else:
                        check('current SQL fixture has no target files; unchanged actual file phase is explicitly source-bound from the earlier receipt')
                    negative = None
                    if control_text is not None:
                        account, context = add_fresh_learner(database, fixture, target)
                        control_token = reversal.signin(stack, account)
                        status, requested_control = call(base, stack, control_token, 'manage-my-privacy', {'action': 'request_deletion'})
                        require(status == 200, 'negative_control_self_request_failed')
                        control_request = requested_control['request']['id']
                        status, _ = call(base, stack, aal2, 'manage-admin-account', {'action': 'approve_deletion', 'requestId': control_request})
                        require(status == 200, 'negative_control_approval_failed')
                        control_executor = {'action': 'execute_deletion', 'requestId': control_request, 'executionProtocol': 'teacher-task-privacy-v1'}
                        status, control_failure = call(base, stack, aal2, 'manage-admin-account', control_executor)
                        require(status == 503 and control_failure.get('error') == 'student_data_erasure_failed', 'negative_control_not_normally_prepared')
                        negative = (context, control_executor)
                    with database.connect() as connection, connection.transaction():
                        before_erasure = capture(connection)
                        connection.execute(erasure_sql)
                        connection.execute("NOTIFY pgrst,'reload schema'")
                        after_erasure = capture(connection)
                        proof['erasureCatalogueDelta'] = erasure_catalogue_delta(before_erasure, after_erasure, erasure_sql)
                        catalogue_hash = comparison.baseline.digest(after_erasure)
                    proof['candidateCatalogueSha256'] = catalogue_hash
                    if negative is not None:
                        control_context, control_executor = negative
                        old_function = function_definition(control_text, 'private.erase_student_data_legacy')
                        final_function = function_definition(erasure_sql, 'private.erase_student_data_legacy')
                        with database.connect() as connection:
                            connection.execute(old_function)
                        try:
                            actor = next(a['id'] for a in fixture['accounts'] if a['role'] == 'school_admin' and a['school'] == first['schoolLabel'])
                            old_race = exercise_academic_update_races(database, control_context, actor, expected_audit_absent=False, enrollment_only=True)
                        finally:
                            with database.connect() as connection:
                                connection.execute(final_function)
                        proof['unfencedCandidateNegativeControl'] = {'sourceSha256': hashlib.sha256(control_text.encode()).hexdigest(),
                            'functionSha256': hashlib.sha256(old_function.encode()).hexdigest(), 'scope': 'Previous local candidate, not main legacy eraser',
                            'observedExpectedLateAuditLeak': old_race, 'eraserProbeRolledBack': True}
                        status, cleaned_control = call(base, stack, aal2, 'manage-admin-account', control_executor)
                        require(status == 200 and cleaned_control.get('completed') is True, 'fixed_source_control_account_cleanup_failed')
                        with database.connect() as connection:
                            require(connection.execute('SELECT count(*) FROM public.profiles WHERE id=%s', [control_context['studentId']]).fetchone() == (0,), 'control_profile_survived_cleanup')
                        check('receipt-pinned unfenced candidate demonstrably leaves late staff audit inside rolled-back erasure; fixed candidate then fully erases the separate control account')
                    for query, params, fragment in (
                        ('DELETE FROM public.recommendation_events WHERE student_id=%s', [first['studentId']], 'append-only'),
                        ('DELETE FROM public.student_account_acceptances WHERE student_id=%s', [first['studentId']], 'immutable'),
                        ('DELETE FROM public.pilot_participants WHERE student_id=%s', [first['studentId']], 'append-only'),
                        ('DELETE FROM public.pilot_participant_events WHERE pilot_participant_id IN (SELECT id FROM public.pilot_participants WHERE student_id=%s)', [first['studentId']], 'append-only'),
                        ('SELECT public.erase_student_data(%s)', [other['studentId']], 'task_privacy_prepare_required'),
                    ):
                        reversal.sql_refused(database, query, params, fragment)
                    proof['academicAuditGuardProbes'] = academic_audit_guard_probes(database, first, other, admin)
                    school_admin = next(a['id'] for a in fixture['accounts'] if a['role'] == 'school_admin' and a['school'] == first['schoolLabel'])
                    proof['academicUpdateRaces'] = exercise_academic_update_races(database, first, school_admin)
                    check('actual enrollment/membership RPC updates visibly block independent erasure; their late committed audit snapshots are removed inside rolled-back probes')
                    status, _ = request(stack['rest'], 'POST', '/rpc/erase_student_data', {'p_student_id': first['studentId']}, aal2)
                    require(status in (401, 403), 'ordinary_direct_erase_rpc_allowed')
                    check('raw immutable deletes/direct erase stay forbidden; mixed/reassigned/historical-staff audit probes fail closed and roll back')
                    identities = owned_ids(database, first['studentId'])
                    before_rows = application_rows(database)
                    retained = retained_rows(before_rows, identities)
                    before_content = {rid: reversal.release_snapshot(database, rid) for rid in (old, new, control['release'])}
                    status, completed = call(base, stack, aal2, 'manage-admin-account', executor)
                    require(status == 200 and completed.get('completed') is True and completed['request']['status'] == 'completed', 'candidate_full_erasure_failed')
                    proof['erasedInventory'] = completed['erasedInventory']
                    after_rows = application_rows(database)
                    check_retention(retained, after_rows)
                    check_retention(retained_from_start, after_rows)
                    require(not any(first['studentId'] in row for values in after_rows.values() for row in values), 'target_uuid_remains_in_application_data')
                    require(before_content == {rid: reversal.release_snapshot(database, rid) for rid in before_content}, 'erasure_changed_shared_curriculum_content')
                    verify_control(database, path, control_hash)
                    with database.connect() as connection:
                        for table, field in (('auth.users', 'id'), ('public.profiles', 'id'), ('auth.sessions', 'user_id'), ('auth.identities', 'user_id'),
                            ('private.baseline_compatibility_mappings', 'student_id'), ('public.learning_sessions', 'student_id'), ('public.written_work', 'student_id'),
                            ('public.institutional_class_enrollments', 'student_id'), ('public.institutional_memberships', 'person_id'), ('public.institutional_invitations', 'recipient_user_id')):
                            require(connection.execute(sql.SQL('SELECT count(*) FROM {} WHERE {}=%s').format(sql.Identifier(*table.split('.')), sql.Identifier(field)), [first['studentId']]).fetchone() == (0,), 'target_child_not_erased:' + table)
                        require(connection.execute('SELECT count(*) FROM private.baseline_compatibility_events WHERE mapping_id=%s', [mapping['id']]).fetchone() == (0,), 'target_mapping_audit_not_erased')
                        require(connection.execute('SELECT status FROM private.baseline_compatibility_versions WHERE id=%s', [version['id']]).fetchone() == ('accepted',), 'shared_version_contract_erased')
                        require(connection.execute("SELECT count(*) FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=%s", [first['studentId']]).fetchone() == (0,), 'unbound_learner_fence_retained')
                        require(connection.execute('SELECT count(*) FROM public.pilot_runs WHERE id=%s', [seeded['pilot']]).fetchone() == (1,), 'shared_pilot_run_erased')
                        require(connection.execute('SELECT count(*) FROM public.institutional_join_codes WHERE id=%s', [seeded['consumedCodes'][first['studentId']]]).fetchone() == (0,), 'target_consumed_code_retained')
                        require(connection.execute('SELECT count(*) FROM public.institutional_join_codes WHERE id=ANY(%s)', [[seeded['consumedCodes'][other['studentId']], seeded['pendingTeacherCode']]]).fetchone() == (2,), 'other_or_unused_code_erased')
                        require(connection.execute('SELECT count(*) FROM private.student_erasure_scopes').fetchone() == (0,), 'erasure_capability_scope_leaked')
                    check('retry of the same approved request deletes target Auth/profile/mapping/audit/private learning children and cycle history; shared content/other rows/private PDF remain exact')
                    status, replay = call(base, stack, aal2, 'manage-admin-account', executor)
                    require(status == 200 and replay.get('completed') is True and replay.get('replayed') is True, 'completed_request_not_idempotent')
                    with database.connect() as connection:
                        require(connection.execute("SELECT count(*) FROM public.security_audit_log WHERE action='admin.student_account_erased' AND target_key=%s", [request_id]).fetchone() == (1,), 'duplicate_completion_audit')
                        require(connection.execute('SELECT user_id,auth_user_id,requester_user_id,status FROM public.account_deletion_requests WHERE id=%s', [request_id]).fetchone() == (None, None, None, 'completed'), 'privacy_receipt_not_sanitized')
                        require(connection.execute('SELECT target_id,phase FROM public.teacher_task_erasure_jobs WHERE request_id=%s', [request_id]).fetchone() == (None, 'completed'), 'erasure_job_not_sanitized')
                        require(connection.execute('SELECT count(*) FROM public.account_deletion_requests WHERE id=%s AND status=%s', [cancelled_id, 'cancelled']).fetchone() == (1,), 'cancelled_privacy_receipt_lost')
                    check('completed execution replays one sanitized receipt; cancelled receipt and other learner/school histories remain retained')
                    proof['preservation'] = {'retainedApplicationRowsSha256': digest({table: sorted(rows.items()) for table, rows in retained.items()}),
                        'retainedApplicationRowCount': sum(sum(rows.values()) for rows in retained.values()),
                        'sharedCurriculumSnapshotsSha256': digest(before_content), 'otherSchoolPrivatePdfSha256': control_hash,
                        'targetFileCount': 0 if learner_file is None else 1, 'positiveFileRemovalExercised': learner_file is not None,
                        'actualLearningModes': ['diagnostic', 'practice', 'mastery_check', 'chapter_review'],
                        'syntheticAdditionalHistory': ['account acceptance', 'recommendation event', 'pilot participant/event', 'consumed join code', 'deleted-row academic audit'],
                        'targetUuidAbsentFromApplicationTables': True, 'sharedCompatibilityVersionRetained': True}
                    for account_id, token in tokens.items():
                        if account_id != first['studentId']:
                            status, _ = request(stack['auth'], 'POST', '/logout?scope=global', token=token)
                            require(status in (200, 204), 'local_logout_failed')
                with database.connect() as connection, connection.transaction():
                    require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone() == (0,), 'auth_sessions_left_open')
                    require(comparison.baseline.digest(capture(connection)) == catalogue_hash, 'catalogue_changed_during_erasure_run')
                docker, network, fixture_run = stack['docker'], stack['network'], stack['diagnostics'].run_id
            require(not docker('ps', '-aq', '--filter', 'label=haiedu.fixture-run=' + fixture_run), 'owned_container_survived')
            inspected = docker('network', 'inspect', '--format', '{{.Name}}', network, check=False, return_result=True)
            require(inspected.returncode == 1 and not inspected.stdout.strip() and ('no such network' in inspected.stderr.lower() or 'not found' in inspected.stderr.lower()), 'network_cleanup_unverified')
        require(not scratch.exists(), 'temporary_bundle_survived')
        require(proof['runnerSources'] == hashes(), 'runner_or_candidate_changed_during_execution')
        require(all(hashlib.sha256((ROOT / path).read_bytes()).hexdigest() == value for path, value in proof['functionSources']['inputs'].items()), 'edge_input_changed_during_execution')
        proof['runnerAndCandidateUnchangedDuringExecution'] = True; proof['ownedCleanupVerified'] = True
        check('all actual Auth sessions closed; only owned containers/network/bundle removed; candidate and source hashes stayed frozen')
        proof['passed'] = True
    except Exception as error:
        proof['failureType'] = type(error).__name__; (private / 'failure.txt').write_text(traceback.format_exc())
        print('FAIL local prepared erasure; private diagnosis retained', flush=True)
    finally:
        proof['finishedAt'] = datetime.now(timezone.utc).isoformat(); (output / 'result.json').write_text(json.dumps(proof, indent=2) + '\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__ == '__main__':
    main()
