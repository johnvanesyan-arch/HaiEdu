#!/usr/bin/env python3
"""Qualify observational unfinished-work records on an owned local stack only.

No project, DSN, imported credentials, existing container or activation plan is
accepted. Learners, curricular decisions and reviews are fictional. Holds do not
clear transition blockers or change source learning evidence. Actual file cleanup
is reused only within its unchanged source scope; this runner uploads no files.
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
from threading import Event
import traceback
from uuid import uuid4

import psycopg
from psycopg import sql
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt, CreateStmt

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests/fixtures')]
from fresh_update_bridge import load_plan,owned_database,capture,comparison
from fresh_baseline_stack import request
from staging_stack import seed_roles,service_runtime,EDGE_IMAGE
from staging_curriculum_revision import seed_revision_contexts,create_successor


def module(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value


history=module('unfinished_history_helpers','tests/learner-history-integration.py')
erasure=module('unfinished_erasure_helpers','tests/baseline-compatibility-erasure.py')
compat,reversal=history.compat,history.reversal
require,digest=history.require,history.digest
WORK_SQL=('supabase/proposals/curriculum-work/work.sql','supabase/proposals/curriculum-work/serialization.sql')
PRIOR=(*history.PRIOR,history.HISTORY_SQL)
FILES=tuple(dict.fromkeys((*history.RUNNER_FILES,'tests/baseline-compatibility-erasure.py',*WORK_SQL,'scripts/build-curriculum-work-patches.py','tests/curriculum-work-integration.py')))
VERSION='curriculum-work-v1'
REASON='Synthetic local observation only; no clearance, completion or curriculum acceptance.'
ROUTES=history.ROUTES|{'manage-curriculum-work','manage-baseline-compatibility','get-my-privacy','manage-my-privacy','manage-admin-account'}
DRAFT_A='A fictional original unfinished classroom explanation that must stay private.'
DRAFT_B='A second fictional unfinished response whose original text must be preserved.'
DRAFT_CHANGED='A changed fictional draft saved by the normal API before a waiting observation.'


def hashes():
    return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}


def call(base,stack,token,route,body):
    require(route in ROUTES,'unreviewed_function')
    old=history.ROUTES
    # The imported transport validates an exact static route set. Use its
    # implementation with this runner's fixed allowlist, never caller input.
    history.ROUTES=ROUTES
    try:return history.call(base,stack,token,route,body)
    finally:history.ROUTES=old


def work(base,stack,token,action='list',payload=None,status=200):
    actual,result=call(base,stack,token,'manage-curriculum-work',{'action':action,'payload':payload or {}})
    require(actual==status,'work_unexpected_status:'+action+':'+str(actual))
    if status==200:require(result.get('version')==VERSION,'work_version_invalid')
    return result


def all_work(base,stack,token,filters=None):
    result=[];offset=0
    for _ in range(10):
        page=work(base,stack,token,payload={**(filters or {}),'offset':offset})
        require(page.get('readOnly') is True and isinstance(page.get('items'),list) and len(page['items'])<=25,'work_page_invalid')
        result.extend(page['items'])
        if not page['hasMore']:break
        require(page['nextOffset']==offset+25,'work_cursor_invalid');offset=page['nextOffset']
    else:raise RuntimeError('synthetic_work_page_limit')
    require(len({(r['kind'],r['id']) for r in result})==len(result),'duplicate_work_item')
    return result


def select_item(rows,kind,identity):
    matches=[row for row in rows if row.get('kind')==kind and row.get('id')==identity]
    require(len(matches)==1,'expected_work_item_missing:'+kind);return matches[0]


def expected(item):
    return {'kind':item['kind'],'id':item['id'],'expectedFingerprint':item['fingerprint'],'expectedRevision':item['revision']}


def hold_payload(item,request_id=None):
    return {**expected(item),'reason':REASON,'requestId':request_id or str(uuid4())}


def assert_no_active_grades(value):
    if isinstance(value,dict):
        require(not set(value)&{'correct','percent','score','reporting','assessmentResult','options','answerKey','stimulus','correctAnswer'},'unfinished_inventory_disclosed_protected_grade_or_bank')
        for child in value.values():assert_no_active_grades(child)
    elif isinstance(value,list):
        for child in value:assert_no_active_grades(child)


def seed_task(database,context,reviewer,key,baseline=True):
    identity=str(uuid4())
    definition={'schemaVersion':'extended-text-v1','title':'Synthetic unfinished curriculum writing','prompt':'Explain a fictional classroom choice.',
        'locale':'en','minWords':5,'maxWords':100,'wordCountConvention':'unicode-whitespace-v1','baselineRequired':baseline,
        'assistance':{'spellcheck':False,'platformHints':False},'source':{'synthetic':True},'outcomes':['fictional-description'],
        'criteria':[{'key':'clarity','label':'Clarity','descriptors':['No evidence','Limited','Meets']}]}
    with database.connect() as connection,connection.transaction():
        connection.execute('''INSERT INTO public.written_task_versions(id,task_key,version_no,subject_program_id,curriculum_release_id,unit_id,
          definition,status,reviewed_by,reviewed_at,review_evidence) VALUES(%s,%s,1,%s,%s,%s,%s::jsonb,'approved',%s,clock_timestamp(),%s::jsonb)''',
          [identity,key,context['programme'],context['release'],context['unit'],json.dumps(definition),reviewer,
           json.dumps({'synthetic':True,'qaPassed':True,'reviewReference':'Synthetic local fixture; human review deferred','sourceComparisonReference':'Fictional fixture only'})])
    return identity


def application_rows(database,exclude=()):
    with database.connect() as connection,connection.transaction():
        tables=connection.execute("SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN('public','private') AND c.relkind='r' ORDER BY 1,2").fetchall()
        return {schema+'.'+table:[r[0] for r in connection.execute(sql.SQL('SELECT to_jsonb(r)::text FROM {} r ORDER BY to_jsonb(r)::text').format(sql.Identifier(schema,table)))]
                for schema,table in tables if schema+'.'+table not in exclude}


def app_hash(database,exclude=()):return digest(application_rows(database,exclude))


def candidate_delta(before,after,sources):
    functions={tuple(p.sval for p in node.stmt.funcname) for text in sources for node in parse_sql(text) if isinstance(node.stmt,CreateFunctionStmt)}
    tables={(node.stmt.relation.schemaname,node.stmt.relation.relname) for text in sources for node in parse_sql(text) if isinstance(node.stmt,CreateStmt)}
    changes={}
    for category in ('schemas','enums','defaultPrivileges'):
        require(before[category]==after[category],'unrelated_catalogue_change:'+category)
    for category in ('relations','functions','triggers'):
        key=lambda row:(row['schema'],row['name'],row.get('arguments',''),row.get('table',''))
        old={key(row):row for row in before[category] or []};new={key(row):row for row in after[category] or []}
        require(set(old)<=set(new),'candidate_removed_catalogue:'+category)
        changed={k for k in old if old[k]!=new[k]};added=set(new)-set(old)
        if category=='functions':require(all(k[:2] in functions for k in changed|added),'undeclared_function_mutation')
        elif category=='relations':require(not changed and all(k[:2] in tables and k[0]=='private' for k in added),'unrelated_relation_mutation')
        else:require(not changed and all(k[0]=='private' for k in added),'unrelated_trigger_mutation')
        changes[category]={'added':[list(k) for k in sorted(added)],'changed':[list(k) for k in sorted(changed)]}
    return changes,{schema+'.'+table for schema,table in tables}


def readonly_snapshot(database,student):
    with database.connect() as connection,connection.transaction():
        result={}
        for name,query in {
            'sessions':'SELECT to_jsonb(s) FROM public.learning_sessions s WHERE student_id=%s ORDER BY id',
            'items':'SELECT to_jsonb(i) FROM public.learning_session_items i JOIN public.learning_sessions s ON s.id=i.session_id WHERE s.student_id=%s ORDER BY i.id',
            'answers':'SELECT to_jsonb(a) FROM public.attempts a WHERE student_id=%s ORDER BY id',
            'responseDrafts':'SELECT to_jsonb(d) FROM public.learning_response_drafts d WHERE student_id=%s ORDER BY session_item_id',
            'work':'SELECT to_jsonb(w) FROM public.written_work w WHERE student_id=%s ORDER BY id',
            'submissions':'SELECT to_jsonb(su) FROM public.written_submissions su JOIN public.written_work w ON w.id=su.work_id WHERE w.student_id=%s ORDER BY su.id',
            'mastery':'SELECT to_jsonb(m) FROM public.student_skill_mastery_by_release m WHERE student_id=%s ORDER BY curriculum_release_id,skill_id',
        }.items():result[name]=[r[0] for r in connection.execute(query,[student])]
        return digest(result)


def sql_race(database,holder_fn,waiter_fn,expected_error):
    ready,state=Event(),{}
    with database.connect() as holder,database.connect() as observer:
        holder.execute('BEGIN');held=True
        try:
            holder.execute("SET LOCAL statement_timeout='12s'");holder_fn(holder)
            def wait():
                with database.connect() as connection:
                    state['pid']=connection.info.backend_pid;ready.set()
                    try:
                        with connection.transaction():
                            connection.execute("SET LOCAL lock_timeout='8s'")
                            connection.execute("SET LOCAL statement_timeout='10s'")
                            value=waiter_fn(connection)
                            return {'response':value}
                    except psycopg.Error as error:return {'error':error.diag.message_primary,'sqlstate':error.sqlstate}
            with ThreadPoolExecutor(max_workers=1) as pool:
                pending=pool.submit(wait)
                try:
                    require(ready.wait(2) and 'pid' in state,'race_not_started')
                    compat.wait_for_lock(observer,state['pid'],holder.info.backend_pid)
                finally:holder.execute('COMMIT');held=False
                result=pending.result(timeout=12)
            require(result.get('sqlstate')=='P0001' and result.get('error')==expected_error,'waiting_operation_not_freshly_refused:'+str(result.get('error')))
        finally:
            if held:holder.execute('ROLLBACK')
    return {'independentLockWaitObserved':True,'committedWriterRechecked':True,'error':expected_error}


def source_bound_file_phase(proof):
    path=ROOT/'docs/evidence/sprint-18-erasure-file-checkpoint-20261207.json';data=path.read_bytes();old=json.loads(data)
    require(hashlib.sha256(data).hexdigest()=='2300fceee000b8c3aafe79c6c4f645666856f66c87a91a267998444d808b13fe','historical_file_receipt_changed')
    require(old['passed'] and all(old['targetFile'].get(k) is True for k in ('actualStudentApiUpload','actualSubmit','activeLeaseReturned202','naturalExpiryWait','actualStorageRemovalAndListAck','queueIdentifiersCleared','bytesNoLongerReadable')),'historical_file_phase_unverified')
    names=('supabase/functions/manage-admin-account/index.ts','supabase/functions/_shared/teacher-task-privacy.mjs','supabase/functions/_shared/auth.ts','tests/fixtures/staging-gateway.ts')
    matched={}
    for name in names:
        current=hashlib.sha256((ROOT/name).read_bytes()).hexdigest()
        require(current==old['functionSources']['inputs'].get(name,old['runnerSources'].get(name)),'file_phase_business_input_changed:'+name)
        matched[name]=current
    require(proof['componentImages']==old['componentImages'],'file_phase_provider_images_changed')
    require(proof['forwardUpdates']==old['forwardUpdates'],'file_phase_forward_update_head_changed')
    proof['filePhaseReuse']={'artifactSha256':hashlib.sha256(data).hexdigest(),'unchangedBusinessInputs':matched,
        'scope':'Earlier actual natural-lease Storage phase only. Current no-file erasure/hold cascade is independently executed; no single-run file claim.',
        'registryDelta':'Rate-budget route registry and staged service list have new endpoints; whole Edge manifest is not claimed byte-identical.',
        'freshTargetUploads':0}


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path);parser.add_argument('--validate-only',action='store_true')
    args=parser.parse_args();sources=[(name,(ROOT/name).read_text()) for name in (*PRIOR,*WORK_SQL)]
    for _,text in sources:require(bool(parse_sql(text)),'empty_candidate_sql')
    if args.validate_only:print('Parsed explicit local candidates; no services started.');return
    require(args.evidence_dir is not None,'evidence_directory_required')
    os.umask(0o077);output=args.evidence_dir.resolve();output.mkdir(parents=True,exist_ok=True);private=output/'private-diagnostics';private.mkdir(exist_ok=True)
    run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'startedAt':datetime.now(timezone.utc).isoformat(),
        'productionTouched':False,'hostedTestTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
        'boundary':'Newly owned actual Auth/REST/Edge unfinished-work inventory, observational holds, exact no-create resume, writing/grant races and populated-hold no-file erasure. Fictional learners/reviews/compatibility decisions only; no activation guard or production approval claimed.',
        'runnerSources':hashes(),'checks':[]}
    def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
    try:
        plan=load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-curriculum-work-') as temporary:
            scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            functions=json.loads((bundle/'source-manifest.json').read_text());require('manage-curriculum-work' in {f['name'] for f in functions},'work_route_not_staged')
            proof['functionSources']={'manifestSha256':digest(functions),'bundles':[{k:v for k,v in row.items() if k!='inputs'} for row in functions],
                'inputs':dict(sorted({k:v for row in functions for k,v in row['inputs'].items()}.items()))}
            with owned_database(plan,private,staging_gateway=True) as database:
                stack=database.stack;proof['componentImages']={**stack['images'],'database':stack['image'],'edge':EDGE_IMAGE};proof['forwardUpdates']=database.apply(plan)
                source_bound_file_phase(proof)
                with database.connect() as connection,connection.transaction():
                    require(comparison.baseline.digest(capture(connection))==plan['headCatalogueSha256'],'starting_catalogue_not_plan_head')
                    for _,text in sources[:len(PRIOR)]:connection.execute(text)
                    before=capture(connection)
                    for _,text in sources[len(PRIOR):]:connection.execute(text)
                    after=capture(connection);proof['candidateCatalogueDelta'],hold_tables=candidate_delta(before,after,[text for _,text in sources[len(PRIOR):]])
                    catalogue_hash=comparison.baseline.digest(after);proof['candidateCatalogueSha256']=catalogue_hash
                    connection.execute("NOTIFY pgrst,'reload schema'")
                fixture=seed_roles(database,assessment_files=True)
                setup=seed_revision_contexts(database,fixture);first,other=setup['contexts'];control=setup['control'];successor=create_successor(database,first)
                target=compat.target_context(first,successor);other_target=compat.target_context(other,successor)
                admin=erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
                source_task=seed_task(database,first,admin['id'],'source_work_'+run)
                target_task=seed_task(database,target,admin['id'],'target_optional_'+run,baseline=False)
                with service_runtime(database,bundle,run,source,private) as base:
                    tokens={actor['id']:reversal.signin(stack,actor) for actor in fixture['accounts']}
                    aal1=tokens[admin['id']];aal2=compat.elevate_mfa(database,admin,aal1);tokens[admin['id']]=aal2
                    saved={context['studentId']:reversal.saved_work(base,stack,tokens[context['studentId']],context) for context in (first,other)}
                    control_saved=reversal.saved_work(base,stack,tokens[control['studentId']],control)
                    source_a=history.written(base,stack,tokens[first['studentId']],first,'save',{'taskId':source_task,'expectedRevision':0,'text':DRAFT_A})
                    source_b=history.written(base,stack,tokens[other['studentId']],other,'save',{'taskId':source_task,'expectedRevision':0,'text':DRAFT_B})
                    first_token=tokens[first['studentId']];other_token=tokens[other['studentId']]
                    check('actual two-school/two-programme original baselines, partial Practice and private writing drafts established under original active release')
                    before_reads=app_hash(database)
                    try:
                        items_a=all_work(base,stack,first_token);items_b=all_work(base,stack,other_token)
                    except RuntimeError:
                        # Private diagnosis preserves the provider error boundary
                        # without printing SQL details or source learner data.
                        with database.connect() as connection:
                            try:
                                value=connection.execute('SELECT public.service_curriculum_work(%s,%s,%s,%s::jsonb)',
                                  [first['studentId'],compat.claims(first_token)['session_id'],'list','{}']).fetchone()[0]
                                diagnostic={'directRpcSucceeded':True,'version':value.get('version')}
                            except psycopg.Error as error:
                                diagnostic={'sqlstate':error.sqlstate,'primary':error.diag.message_primary,'context':error.diag.context}
                        (private/'rpc-failure.json').write_text(json.dumps(diagnostic,indent=2)+'\n')
                        raise
                    active_a=select_item(items_a,'session',saved[first['studentId']]['practice'])
                    draft_a=select_item(items_a,'writing',source_a['work']['id'])
                    active_b=select_item(items_b,'session',saved[other['studentId']]['practice'])
                    draft_b=select_item(items_b,'writing',source_b['work']['id'])
                    require(active_a['progress']['answered']==1 and active_a['progress']['planned']==2 and active_a['canContinue'] is True,'active_original_progress_invalid')
                    require(draft_a['canContinue'] is True,'active_original_draft_not_continuable')
                    detail_a=work(base,stack,first_token,'detail',{'kind':'writing','id':draft_a['id']})['item']
                    require(detail_a['draftText']==DRAFT_A,'private_original_draft_changed')
                    assert_no_active_grades(work(base,stack,first_token,'detail',{'kind':'session','id':active_a['id']}))
                    require(select_item(items_b,'session',control_saved['practice'])['context']['subjectProgramId']==control['programme'],'separate_programme_inventory_missing')
                    require(not {row['id'] for row in items_a}&{row['id'] for row in items_b},'cross_learner_inventory')
                    before_count=None
                    with database.connect() as connection:before_count=connection.execute('SELECT count(*) FROM public.learning_sessions').fetchone()[0]
                    resumed=work(base,stack,first_token,'resume',expected(active_a))
                    require(resumed['session']['id']==active_a['id'] and resumed['writing'] is None and resumed['readOnly'] is True,'exact_existing_session_resume_invalid')
                    resumed_writing=work(base,stack,first_token,'resume',expected(draft_a))
                    require(resumed_writing['writing']['workId']==draft_a['id'] and resumed_writing['writing']['taskId']==source_task,'exact_existing_writing_resume_invalid')
                    require(app_hash(database)==before_reads,'inventory_or_resume_changed_application_data')
                    with database.connect() as connection:require(connection.execute('SELECT count(*) FROM public.learning_sessions').fetchone()[0]==before_count,'resume_created_session')
                    check('self inventory/detail and exact no-create resume preserve all application rows, private drafts, tenant/programme scope and active assessment secrecy')

                    # A normal first-party save holds the same learner fence as
                    # a concurrent observation; stale evidence must be refused.
                    old_hold=hold_payload(draft_a)
                    student_session=compat.claims(first_token)['session_id']
                    def save_source(connection):
                        connection.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
                          [first['studentId'],student_session,'save',json.dumps(reversal.selection(first)),
                           json.dumps({'taskId':source_task,'expectedRevision':source_a['work']['revision'],'text':DRAFT_CHANGED})])
                    def observe_old(connection):
                        return connection.execute('SELECT public.service_curriculum_work(%s,%s,%s,%s::jsonb)',
                          [first['studentId'],student_session,'record_hold',json.dumps(old_hold)]).fetchone()[0]
                    proof['holdWriterRace']=sql_race(database,save_source,observe_old,'curriculum_work_conflict')
                    fresh_draft=work(base,stack,first_token,'detail',{'kind':'writing','id':draft_a['id']})['item']
                    require(fresh_draft['fingerprint']!=draft_a['fingerprint'] and fresh_draft['revision']>draft_a['revision'],'committed_save_not_observed')
                    hold_request=hold_payload(fresh_draft)
                    source_before_hold=readonly_snapshot(database,first['studentId']);outside_holds=app_hash(database,hold_tables)
                    held=work(base,stack,first_token,'record_hold',hold_request)
                    require(held.get('observational') is True and held.get('learningChanged') is False and held.get('blockersCleared') is False and not held['idempotent'],'hold_claims_learning_or_clearance')
                    replay=work(base,stack,first_token,'record_hold',hold_request)
                    require(replay['idempotent'] and replay['hold']['id']==held['hold']['id'],'hold_replay_duplicated')
                    work(base,stack,first_token,'record_hold',{**hold_request,'reason':REASON+' Changed'},status=409)
                    require(readonly_snapshot(database,first['studentId'])==source_before_hold and app_hash(database,hold_tables)==outside_holds,'hold_modified_source_or_other_application_rows')
                    check('real concurrent draft save visibly blocks hold recording; stale fingerprint is refused, fresh observation is immutable/idempotent and clears no blockers')

                    # Finish the original work normally while its real source
                    # release is still active. No reset or exceptional serving.
                    reversal.answer(base,stack,first_token,saved[first['studentId']]['practice'])
                    require(reversal.item(base,stack,first_token,saved[first['studentId']]['practice']).get('complete'),'original_practice_not_completed')
                    before_stale_resume=app_hash(database)
                    work(base,stack,first_token,'resume',expected(active_a),status=409)
                    require(app_hash(database)==before_stale_resume,'stale_completed_uuid_started_or_modified_learning')
                    submitted=history.written(base,stack,first_token,first,'submit',{'taskId':source_task,'expectedRevision':fresh_draft['revision'],'text':DRAFT_CHANGED})
                    pending=select_item(all_work(base,stack,first_token),'writing',draft_a['id'])
                    require(pending['state']=='submitted' and pending['canContinue'] is False and pending['continueReason']=='pending_review','submitted_work_not_pending_blocker')
                    history.written(base,stack,tokens[first['teacherId']],first,'review',{'workId':draft_a['id'],'expectedRevision':submitted['work']['revision'],
                        'decision':'assessed','scores':{'clarity':2},'feedback':'Synthetic published assessment.'},teacher=True)
                    require(('session',active_a['id']) not in {(r['kind'],r['id']) for r in all_work(base,stack,first_token)},'completed_practice_remains_unfinished')
                    require(('writing',draft_a['id']) not in {(r['kind'],r['id']) for r in all_work(base,stack,first_token)},'assessed_writing_remains_unfinished')
                    replay_closed=work(base,stack,first_token,'record_hold',hold_request)
                    require(replay_closed['idempotent'] and replay_closed['hold']['isStale'] is True,'closed_work_idempotency_history_lost')
                    check('normal original ACTIVE serving/answer/submission/review finishes work; submitted review remains pending, completed UUID cannot create a fresh session, old observation remains a stale receipt')

                    # Keep the other school's exact original work snapshot.
                    # Its new cannot-finish observations are recorded AFTER
                    # retirement, when ordinary source continuation is denied.
                    other_source_before=readonly_snapshot(database,other['studentId'])
                    other_holds=[]
                    scope={'sourceReleaseId':first['release'],'targetReleaseId':target['release'],'unitId':first['unit']}
                    preview=compat.manage(base,stack,aal2,'preview',scope)
                    version=compat.manage(base,stack,aal2,'create',{**scope,'sourceFingerprint':preview['sourceFingerprint'],'targetFingerprint':preview['targetFingerprint'],
                        'definition':compat.mapping_definition(database,first['release'],target['release']),'reason':compat.FICTIONAL_REASON})['version']
                    decision={'versionId':version['id'],'fingerprint':version['fingerprint'],'reason':compat.FICTIONAL_REASON}
                    compat.manage(base,stack,aal2,'qualify',decision)
                    compat.manage(base,stack,aal2,'accept',{**decision,'decisionReference':compat.FICTIONAL_REASON})
                    with database.connect() as connection,connection.transaction():reversal.swap(connection,first['release'],target['release'])
                    for original in (active_b,draft_b):
                        retired=work(base,stack,other_token,'detail',{'kind':original['kind'],'id':original['id']})['item']
                        require(retired['canContinue'] is False,'retirement_fixture_still_continuable')
                        response=work(base,stack,other_token,'record_hold',hold_payload(retired))
                        require(response['blockersCleared'] is False and response['learningChanged'] is False
                            and response['item']['canContinue'] is False and response['idempotent'] is False,'retired_new_hold_claimed_clearance')
                        other_holds.append(response['hold']['id'])
                    require(readonly_snapshot(database,other['studentId'])==other_source_before,'retired_new_hold_rewrote_original_work')
                    for item in (active_b,draft_b):
                        current=work(base,stack,other_token,'detail',{'kind':item['kind'],'id':item['id']})['item']
                        require(current['canContinue'] is False and current['continueReason']=='source_context_unavailable','retired_original_continuation_offered')
                        work(base,stack,other_token,'resume',expected(current),status=409)
                    status,_=call(base,stack,other_token,'get-session-item',{'sessionId':active_b['id']});require(status==403,'retired_session_served')
                    status,_=call(base,stack,other_token,'manage-written-work',{'action':'save','context':reversal.selection(other),'payload':{'taskId':source_task,'expectedRevision':source_b['work']['revision'],'text':'Must not persist.'}})
                    require(status==403,'retired_draft_mutation_allowed')
                    grant_b={**decision,'studentId':other['studentId'],'enrollmentId':other['enrollment'],'sourceSessionId':saved[other['studentId']]['baseline']}
                    compat.manage(base,stack,aal2,'grant',grant_b,error='baseline_compatibility_open_work',status=409)
                    require(readonly_snapshot(database,other['studentId'])==other_source_before,'retirement_or_denials_rewrote_original_work')
                    check('cannot-finish observations preserve exact old answers/drafts/rules after retirement; retired serving/save/resume stay denied and holds provide no compatibility clearance')

                    # The target task explicitly has baselineRequired=false.
                    # It is an independent writing activity, not a baseline
                    # workaround or a new default. It exposes the first-insert
                    # race at a time when target compatibility may be granted.
                    grant_a={**decision,'studentId':first['studentId'],'enrollmentId':first['enrollment'],'sourceSessionId':saved[first['studentId']]['baseline']}
                    def first_target_save(connection):
                        connection.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
                          [first['studentId'],student_session,'save',json.dumps(reversal.selection(target)),
                           json.dumps({'taskId':target_task,'expectedRevision':0,'text':DRAFT_A})])
                    def waiting_grant(connection):
                        return connection.execute('SELECT public.service_baseline_compatibility(%s,%s,%s,%s,%s::jsonb)',
                          [admin['id'],compat.claims(aal2)['session_id'],'aal2','grant',json.dumps(grant_a)]).fetchone()[0]
                    proof['grantFirstDraftRace']=sql_race(database,first_target_save,waiting_grant,'baseline_compatibility_open_work')
                    target_draft=next(r for r in all_work(base,stack,first_token) if r['kind']=='writing' and r['context']['curriculumReleaseId']==target['release'])
                    require(target_draft['canContinue'] is True,'optional_task_got_invented_baseline_requirement')
                    target_submitted=history.written(base,stack,first_token,target,'submit',{'taskId':target_task,'expectedRevision':target_draft['revision'],'text':DRAFT_A})
                    compat.manage(base,stack,aal2,'grant',grant_a,error='baseline_compatibility_open_work',status=409)
                    history.written(base,stack,tokens[first['teacherId']],target,'review',{'workId':target_draft['id'],'expectedRevision':target_submitted['work']['revision'],
                        'decision':'return','feedback':'Synthetic return still requires learner work.'},teacher=True)
                    returned=select_item(all_work(base,stack,first_token),'writing',target_draft['id'])
                    require(returned['state']=='changes_requested' and returned['canContinue'] is True,'returned_work_inventory_invalid')
                    compat.manage(base,stack,aal2,'grant',grant_a,error='baseline_compatibility_open_work',status=409)
                    resubmitted=history.written(base,stack,first_token,target,'submit',{'taskId':target_task,'expectedRevision':returned['revision'],'text':DRAFT_CHANGED})
                    history.written(base,stack,tokens[first['teacherId']],target,'review',{'workId':target_draft['id'],'expectedRevision':resubmitted['work']['revision'],
                        'decision':'assessed','scores':{'clarity':2},'feedback':'Synthetic final assessment.'},teacher=True)
                    mapped=compat.manage(base,stack,aal2,'grant',grant_a)['mapping']
                    practice=reversal.launch(base,stack,first_token,target,'practice')['session']['id'];reversal.answer(base,stack,first_token,practice)
                    idempotent=compat.manage(base,stack,aal2,'grant',grant_a)
                    require(idempotent['idempotent'] is True and idempotent['mapping']['id']==mapped['id'],'existing_grant_idempotency_changed_after_target_work')
                    check('real concurrent first writing save blocks initial compatibility grant; draft/submitted/returned states block until normally assessed, while existing grant replay remains idempotent after target work')

                    before_negative=app_hash(database)
                    for payload in ({'kind':'writing','id':draft_b['id']},{'kind':'session','id':active_b['id']},{'kind':'session','id':str(uuid4())}):
                        work(base,stack,first_token,'detail',payload,status=404)
                    for actor in fixture['accounts']:
                        if actor['role']!='student':work(base,stack,tokens[actor['id']],status=403)
                    work(base,stack,None,status=401)
                    for body in ({'action':'list','studentId':other['studentId']},{'action':'list','payload':{'studentId':other['studentId']}},
                        {'action':'record_hold','payload':{**hold_request,'expectedRevision':None}},{'action':'list','payload':{'offset':-1}}):
                        status,_=call(base,stack,first_token,'manage-curriculum-work',body);require(status==400,'invalid_or_spoofed_work_request_allowed')
                    for ordinary in (first_token,tokens[first['teacherId']]):
                        status,_=request(stack['rest'],'POST','/rpc/service_curriculum_work',{'p_student_id':first['studentId'],'p_auth_session_id':student_session,'p_action':'list','p_payload':{}},ordinary)
                        require(status in (401,403,404),'ordinary_direct_work_rpc_allowed')
                    require(app_hash(database)==before_negative,'negative_work_reads_mutated_application_data')
                    for token,minimum in ((first_token,1),(other_token,2)):
                        status,privacy=call(base,stack,token,'get-my-privacy',{'userId':admin['id']})
                        require(status==200 and privacy['account']['id']==compat.claims(token)['sub'] and privacy['dataInventory']['curriculumWork']=={'holds':minimum},'hold_privacy_count_crosses_identity')
                    check('foreign/nonstudent/anonymous/spoofed/direct-RPC access is refused without writes; privacy returns only the verified learner hold count')

                    # Populated observational rows must follow the established
                    # approved erasure path, without replaying a file lease.
                    retained=erasure.retained_rows(application_rows(database),erasure.owned_ids(database,other['studentId']))
                    status,requested=call(base,stack,other_token,'manage-my-privacy',{'action':'request_deletion'})
                    require(status==200 and requested['request']['status']=='pending','self_deletion_request_failed')
                    request_id=requested['request']['id']
                    status,_=call(base,stack,aal2,'manage-admin-account',{'action':'approve_deletion','requestId':request_id});require(status==200,'deletion_approval_failed')
                    executor={'action':'execute_deletion','requestId':request_id,'executionProtocol':'teacher-task-privacy-v1'}
                    status,deleted=call(base,stack,aal2,'manage-admin-account',executor)
                    require(status==200 and deleted.get('completed') is True,'populated_hold_erasure_failed:'+str(deleted.get('error')))
                    require(deleted.get('erasedInventory',{}).get('curriculum_work_holds')==len(other_holds),'erasure_receipt_hold_count_missing')
                    status,again=call(base,stack,aal2,'manage-admin-account',executor)
                    require(status==200 and again.get('completed') is True and again.get('replayed') is True
                        and again.get('request')==deleted.get('request') and again.get('erasedInventory')==deleted.get('erasedInventory'),'hold_erasure_completion_not_idempotent')
                    with database.connect() as connection:
                        require(connection.execute('SELECT count(*) FROM private.curriculum_work_holds WHERE student_id=%s',[other['studentId']]).fetchone()==(0,),'hold_rows_survived_erasure')
                        require(connection.execute('SELECT count(*) FROM auth.users WHERE id=%s',[other['studentId']]).fetchone()==(0,),'erased_auth_user_survived')
                        require(connection.execute('SELECT count(*) FROM public.profiles WHERE id=%s',[other['studentId']]).fetchone()==(0,),'erased_profile_survived')
                    erasure.check_retention(retained,application_rows(database))
                    proof['populatedHoldErasure']={'normalSelfRequestMfaApprovalExecutor':True,'populatedHolds':len(other_holds),'holdRowsErased':True,
                        'profileAndActualAuthErased':True,'aggregateHoldErasureCount':len(other_holds),'unrelatedRowsRetained':True,'completionIdempotent':True,'targetUploads':0,'newObservationsRecordedAfterRetirement':True}
                    proof['evidence']={'heldOtherSourceBeforeAndAfterRetirementSha256':other_source_before,'sourceAHoldBeforeAndAfterSha256':source_before_hold,
                        'holdTableNames':sorted(hold_tables),'retainedUnrelatedRowsSha256':digest(retained),'retainedUnrelatedRowCount':sum(sum(x.values()) for x in retained.values()),
                        'normalSourceCompletion':True,'holdClearsBlockers':False,'exactResumeCreatesSessions':False,'activationGuardImplemented':False}
                    check('actual normal populated-hold no-file erasure deletes owned hold/profile/Auth rows and preserves other learner/shared rows; sanitized completion is idempotent')
                    for actor,token in tokens.items():
                        if actor==other['studentId']:continue
                        status,_=request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in (200,204),'local_logout_failed')
                with database.connect() as connection,connection.transaction():
                    require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'auth_sessions_left_open')
                    require(comparison.baseline.digest(capture(connection))==catalogue_hash,'candidate_catalogue_changed')
                docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
            require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'owned_container_survived')
            result=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True)
            require(result.returncode==1 and not result.stdout.strip() and ('no such network' in result.stderr.lower() or 'not found' in result.stderr.lower()),'network_cleanup_unverified')
        require(not scratch.exists(),'temporary_bundle_survived')
        require(proof['runnerSources']==hashes(),'runner_or_candidate_changed_during_execution')
        require(all(hashlib.sha256((ROOT/path).read_bytes()).hexdigest()==value for path,value in proof['functionSources']['inputs'].items()),'edge_source_changed_during_execution')
        proof['ownedCleanupVerified']=True;proof['runnerAndCandidateUnchangedDuringExecution']=True
        check('exact catalogue/source fingerprints remain stable; all real Auth sessions and owned containers/network/bundles removed')
        proof['passed']=True
    except Exception as error:
        proof['failureType']=type(error).__name__; (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local curriculum work; private diagnosis retained',flush=True)
    finally:
        proof['finishedAt']=datetime.now(timezone.utc).isoformat();(output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
