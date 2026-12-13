#!/usr/bin/env python3
"""Owned managed-Auth compatibility qualification; no target/DSN is accepted."""
import argparse
from datetime import datetime,timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time
import traceback
from uuid import uuid4
import psycopg
from psycopg import sql

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests/fixtures')]
import managed_auth_locks
from managed_auth_profile import managed_auth,role_matrix,denied_replica,auth_runtime_identity,require
from fresh_update_bridge import load_plan,owned_database
from fresh_baseline_stack import request

def module(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

core=module('managed_auth_commit_helpers','tests/curriculum-commit-integration.py')
api=module('managed_auth_http_helpers','tests/curriculum-transition-api-integration.py')
ui=module('managed_auth_mfa_helpers','tests/curriculum-transition-ui-integration.py')
preview=module('managed_auth_preview_helpers','tests/curriculum-transition-preview-integration.py')
compat,reversal=core.compat,core.reversal
PROFILE='supabase/proposals/curriculum-transition/managed-auth-transition.sql'
MANIFEST='supabase/proposals/curriculum-transition/managed-auth-transition.manifest.json'
SELF='tests/managed-auth-profile-integration.py'
HELPER='tests/fixtures/managed_auth_profile.py'

def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def fingerprint(value):return hashlib.sha256(json.dumps(value,sort_keys=True,default=str).encode()).hexdigest()
def account():return {'email':secrets.token_hex(12)+'@example.invalid','password':secrets.token_urlsafe(30)}
def signin(stack,actor):return ui.signin_full(stack,actor)
def auth_create(profile,*,signup=False):
    actor=account();status,value=request(profile.stack['auth'],'POST','/signup' if signup else '/admin/users',
      {**actor,**({} if signup else {'email_confirm':True})},token=profile.stack['anonToken' if signup else 'serviceToken'])
    require(status==200,'managed_auth_creation_failed:'+str(status));user=value.get('user',value);actor['id']=user['id']
    with profile.connect() as c:require(c.execute('SELECT role::text,account_status FROM public.profiles WHERE id=%s',[actor['id']]).fetchone()==('student','active'),'managed_profile_trigger_failed')
    return actor,value

def catalogue(profile,manifest):
    actual=[]
    with profile.connect() as c:
        for row in manifest['triggerProfile']['relations']:
            values=c.execute('SELECT tgname,tgtype,tgenabled FROM pg_trigger WHERE tgrelid=%s::regclass AND tgname=ANY(%s) ORDER BY tgname',[row['relation'],list(row['triggers'])]).fetchall()
            require(len(values)==3 and all(row['triggers'][name]==kind and enabled==row['enabled'] for name,kind,enabled in values),'managed_trigger_catalogue_wrong:'+row['relation'])
            actual.extend(values)
        for row in manifest['triggerProfile']['additionalAlwaysGuardsUnchanged']:
            require(c.execute('SELECT tgenabled FROM pg_trigger WHERE tgrelid=%s::regclass AND tgname=%s',[row['relation'],row['name']]).fetchone()==('A',),'managed_extra_guard_changed')
        functions=[]
        for name in ('private.ct_writer_statement_guard','private.ct_writer_row_guard'):
            expected=next(v for v in manifest['sourceEquivalence']['runtimeFunctions'] if v['name']==name)
            row=c.execute("SELECT p.prosecdef,p.proconfig,pg_get_userbyid(p.proowner),encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') FROM pg_proc p WHERE p.oid=%s::regprocedure",[name+'()']).fetchone()
            require(row[0] and 'search_path=""' in row[1] and row[2]=='postgres' and row[3]==expected['bodySha256'],'managed_trigger_function_changed')
            functions.append({'name':name,'securityDefiner':row[0],'searchPathEmpty':True,'owner':row[2],'bodySha256':row[3]})
    return {'authOriginGuards':sum(x[2]=='O' for x in actual),'applicationAlwaysGuards':sum(x[2]=='A' for x in actual),'additionalAlwaysGuards':len(manifest['triggerProfile']['additionalAlwaysGuardsUnchanged']),'triggerFunctions':functions}

def install_snapshot(profile):
    with profile.connect() as c,c.transaction():
        app=core.comparison.baseline.digest(core.capture(c))
        auth=c.execute("""SELECT c.oid::regclass::text,c.relacl::text,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid,true)
          FROM pg_class c LEFT JOIN pg_trigger t ON t.tgrelid=c.oid
          WHERE c.oid IN('auth.users'::regclass,'auth.sessions'::regclass) ORDER BY c.oid,t.tgname""").fetchall()
    return {'applicationCatalogueSha256':app,'applicationRowsSha256':core.work.app_hash(profile),'authTriggerAclSha256':fingerprint(auth)}

def refused_install(profile,source,expected):
    error=None
    with profile.deploy() as c:
        c.execute('BEGIN')
        try:c.execute(source)
        except psycopg.Error as failed:error=failed.diag.message_primary
        finally:c.execute('ROLLBACK')
    require(error==expected,'managed_install_control_wrong_refusal:'+str(error))
    return error

def installation_controls(profile,order):
    original=install_snapshot(profile);values=[];source=(ROOT/PROFILE).read_text()
    with profile.connect() as c:c.execute('CREATE TRIGGER "000000_ct_gate_before" BEFORE UPDATE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user()')
    try:
        seeded=install_snapshot(profile)
        refused_install(profile,source,'managed_auth_transition_existing_auth_guard')
        require(install_snapshot(profile)==seeded,'residue_refusal_changed_catalogue_or_rows')
        values.append({'case':'existing_auth_guard','fixedRefusal':True,'seededCatalogueAndRowsUnchanged':True})
    finally:
        with profile.connect() as c:c.execute('DROP TRIGGER "000000_ct_gate_before" ON auth.users')
    require(install_snapshot(profile)==original,'residue_control_not_restored')
    with profile.connect() as c:c.execute('REVOKE TRIGGER ON auth.sessions FROM postgres')
    try:
        seeded=install_snapshot(profile)
        refused_install(profile,source,'managed_auth_transition_auth_trigger_privilege_required')
        require(install_snapshot(profile)==seeded,'privilege_refusal_changed_catalogue_or_rows')
        values.append({'case':'missing_trigger_privilege','fixedRefusal':True,'seededCatalogueAndRowsUnchanged':True})
    finally:
        with profile.connect() as c:c.execute('GRANT TRIGGER ON auth.sessions TO postgres')
    require(install_snapshot(profile)==original,'privilege_control_not_restored')
    error=None
    with profile.deploy() as c:
        c.execute('BEGIN');c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'")
        try:
            for row in order:c.execute((ROOT/row['path']).read_text())
            c.execute("DO $failure$ BEGIN RAISE EXCEPTION 'managed_fixture_after_all12';END;$failure$")
        except psycopg.Error as failed:error=failed.diag.message_primary
        finally:c.execute('ROLLBACK')
    require(error=='managed_fixture_after_all12','full12_control_did_not_reach_late_failure:'+str(error))
    require(install_snapshot(profile)==original,'late_failure_left_candidate_catalogue_or_rows')
    values.append({'case':'late_after_all12','actualRestrictedDeployer':True,'all12ExecutedBeforeFailure':True,'completeCatalogueRowsAndAuthGuardsRestored':True})
    return {'cases':values,'beforeAndAfter':original,'privilegeOrResidueChangesFixtureControlOnly':True}

def held_auth_and_replica(profile,programme,session):
    before=None
    with profile.connect() as holder:
        holder.execute('BEGIN');holder.execute('SELECT private.ct_gate_programme(%s,true)',[programme])
        try:
            with profile.connect() as c:before=c.execute('SELECT count(*) FROM auth.users').fetchone()[0]
            actor=account();status,_=request(profile.stack['auth'],'POST','/admin/users',{**actor,'email_confirm':True},token=profile.stack['serviceToken'])
            require(status>=400,'held_gate_allowed_auth_creation')
            with profile.connect() as c:require(c.execute('SELECT count(*) FROM auth.users').fetchone()[0]==before and c.execute('SELECT count(*) FROM auth.users WHERE email=%s',[actor['email']]).fetchone()[0]==0,'failed_auth_creation_left_partial_user')
            with profile.auth_connection() as c:
                error=None
                try:c.execute('UPDATE auth.sessions SET id=id WHERE id=%s',[session])
                except psycopg.Error as failed:error=failed.diag.message_primary
                require(error=='curriculum_transition_busy','restricted_auth_write_not_fenced')
            # Deliberately privileged, rolled-back unsupported-mode control.
            # No runtime is given SET privilege or a role escape.
            with profile.connect() as c,c.transaction(force_rollback=True):
                c.execute("SET LOCAL session_replication_role='replica'")
                require(c.execute('UPDATE auth.sessions SET id=id WHERE id=%s RETURNING id',[session]).fetchone() is not None,'replica_negative_control_not_bypassed')
            return {'authCreateStatus':status,'authCreateFullyRolledBack':True,'ordinaryRestrictedAuthWriteRefused':True,
              'replicaNegativeControl':{'fixtureControlOnly':True,'ordinaryAuthGuardsBypassed':True,'rolledBack':True,'unsupportedModeProtected':False}}
        finally:holder.execute('ROLLBACK')

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
    out=args.evidence_dir.resolve();require(not out.exists() or not any(out.iterdir()),'evidence_directory_not_empty')
    os.umask(0o077);out.mkdir(parents=True,exist_ok=True);private=out/'private-diagnostics';private.mkdir()
    proof={'schemaVersion':1,'kind':'managed-origin-auth-local-qualification','passed':False,'qualificationComplete':False,
      'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'checks':[],
      'startedAt':datetime.now(timezone.utc).isoformat(),'sourceCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()}
    def save():(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
    def check(name):proof['checks'].append({'name':name,'passed':True});save();print('PASS '+name,flush=True)
    save()
    try:
        manifest=json.loads((ROOT/MANIFEST).read_text());order=manifest['localInstallOrder'];require(len(order)==12,'managed_install_order_not12')
        files=tuple(dict.fromkeys((*core.FILES,*ui.FILES,*managed_auth_locks.SOURCES,SELF,HELPER,PROFILE,MANIFEST,'scripts/build-managed-auth-transition.py',*[x['path'] for x in order])))
        pins={name:sha(ROOT/name) for name in files};proof['runnerSources']=pins;proof['managedManifestSha256']=sha(ROOT/MANIFEST)
        proof['reusedEvidence']=[{'path':name,'sha256':sha(ROOT/name),'scope':scope} for name,scope in [
          ('docs/evidence/sprint-18-erasure-file-checkpoint-20261207.json','Historical unchanged executor/file lease phase only; no managed Auth-role or new uploaded-file claim.'),
          ('docs/evidence/sprint-18-promotion-provider-20261212.json','Unchanged runtime-body preservation and deferred-expiry qualification only; prior ALWAYS Auth mode is excluded from transfer.')]]
        require(all(sha(ROOT/x['path'])==x['sha256'] for x in order),'managed_install_input_drift')
        plan=load_plan();run=secrets.token_hex(12)
        with tempfile.TemporaryDirectory(prefix='haiedu-managed-auth-') as temp:
            bundle=Path(temp)/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            proof['functionSources']=json.loads((bundle/'source-manifest.json').read_text())
            with owned_database(plan,private,staging_gateway=True) as original:
                proof['forwardUpdates']=original.apply(plan)
                proof['componentImages']={**original.stack['images'],'database':original.stack['image'],'edge':core.EDGE_IMAGE}
                with managed_auth(original,private) as profile:
                    proof['roleModel']=role_matrix(profile)
                    roles=core.seed_roles(profile,assessment_files=True);setup=core.seed_revision_contexts(profile,roles)
                    first,other=setup['contexts'];successor=core.create_successor(profile,first);target=compat.target_context(first,successor)
                    admin=core.work.erasure.create_global_admin(profile);admin['school']=None;roles['accounts'].append(admin)
                    with profile.connect() as c:c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
                    proof['installationControls']=installation_controls(profile,order)
                    check('existing Auth guard and missing TRIGGER refuse while full12 late failure restores every application row catalogue and Auth guard')
                    with profile.deploy() as c,c.transaction():
                        require(c.execute('SELECT current_user,session_user,(SELECT rolsuper FROM pg_roles WHERE rolname=current_user)').fetchone()==('postgres','postgres',False),'install_role_wrong')
                        c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'")
                        for row in order:c.execute((ROOT/row['path']).read_text())
                        c.execute("NOTIFY pgrst,'reload schema'")
                    proof['installation']={'inputs':order,'oneTransaction':True,'actualDeployer':'postgres','superuser':False,'authOwnerRoleEscalationUsed':False}
                    proof['catalogue']=catalogue(profile,manifest);require(proof['catalogue']['authOriginGuards']==6 and proof['catalogue']['applicationAlwaysGuards']==309,'managed_guard_counts_wrong')
                    proof['replicaRuntimeDenials']=denied_replica(profile)
                    check('restricted deployer installs12-input profile atomically with6ordinary Auth and309ALWAYS application coordination guards')
                    actors=[auth_create(profile)[0] for _ in range(5)]
                    snapshots=managed_auth_locks.exercise(profile,actors,first['programme'])
                    check('original inbox conflict reproduced and follow-on admits concurrent password grants and refresh while fencing all commit paths')
                    signup,signup_reply=auth_create(profile,signup=True);created,_=auth_create(profile)
                    first_session=signin(profile.stack,signup);created_session=signin(profile.stack,created)
                    status,user=request(profile.stack['auth'],'GET','/user',token=first_session['access_token']);require(status==200 and user['id']==signup['id'],'managed_get_user_failed')
                    status,refresh=request(profile.stack['auth'],'POST','/token?grant_type=refresh_token',{'refresh_token':first_session['refresh_token']},token=profile.stack['anonToken'])
                    require(status==200 and refresh.get('refresh_token') and refresh['user']['id']==signup['id'],'managed_refresh_failed')
                    proof['authLifecycle']={'actualSelfSignupAutoconfirm':True,'actualAdminCreate':True,'passwordSignIn':True,'getUser':True,'refreshTokenGrant':True,'normalStudentProfileCreated':True,'authDatabaseRole':'supabase_auth_admin','applicationTableRights':0}
                    proof['authRuntimeBackend']=auth_runtime_identity(profile,private)
                    proof['ownedManagedAuth']=profile.owned_auth
                    check('actual restricted GoTrue signup admin creation sign-in get-user and refresh preserve ordinary profile creation')
                    with core.service_runtime(profile,bundle,run,proof['sourceCommit'],private) as base:
                        tokens={actor['id']:reversal.signin(profile.stack,actor) for actor in roles['accounts']}
                        elevated,factor=ui.elevate_full(profile,admin,{'access_token':tokens[admin['id']]});admin_token=elevated['access_token'];tokens[admin['id']]=admin_token
                        proof['heldAuthGate']=held_auth_and_replica(profile,first['programme'],compat.claims(admin_token)['session_id'])
                        check('actual Auth mutation and restricted SQL write refuse held transition gate while privileged replica control explicitly demonstrates unsupported bypass')
                        with profile.auth_connection() as c:c.execute('DELETE FROM auth.sessions WHERE id=%s',[compat.claims(created_session['access_token'])['session_id']])
                        status,_=core.api(base,profile.stack,created_session['access_token'],'get-my-privacy',{});require(status in(401,403),'deleted_session_kept_application_authority')
                        saved={ctx['studentId']:reversal.saved_work(base,profile.stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
                        for ctx in(first,other):core.preflight.finish_practice(base,profile.stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
                        version=preview.accepted_version(profile,base,profile.stack,admin_token,first,target)
                        common=core.scope(first,target,[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)])
                        status,observed=api.call(base,profile.stack,admin_token,'preview',common);require(status==200,'managed_preview_failed');core.require_ready(observed)
                        request_payload=core.commit_payload(common,observed);before=core.unchanged_learning(profile,[ctx['studentId'] for ctx in(first,other)])
                        with profile.connect() as holder:
                            holder.execute('BEGIN');holder.execute('SELECT private.ct_gate_global(true)')
                            try:
                                status,busy=api.call(base,profile.stack,admin_token,'commit',request_payload);require(status==503 and busy=={'error':'curriculum_transition_busy'},'managed_transition_not_busy')
                            finally:holder.execute('ROLLBACK')
                        with profile.connect() as c:
                            original_deadline=c.execute('SELECT not_after FROM auth.sessions WHERE id=%s',[compat.claims(admin_token)['session_id']]).fetchone()[0]
                            c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 second' WHERE id=%s",[compat.claims(admin_token)['session_id']])
                        status,_=api.call(base,profile.stack,admin_token,'preview',common);require(status==403,'managed_expired_authority_allowed')
                        with profile.connect() as c:c.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s',[original_deadline,compat.claims(admin_token)['session_id']])
                        status,observed=api.call(base,profile.stack,admin_token,'preview',common);require(status==200,'managed_restored_preview_failed');core.require_ready(observed)
                        request_payload=core.commit_payload(common,observed)
                        status,result=api.call(base,profile.stack,admin_token,'commit',request_payload);require(status==200 and result['idempotent'] is False,'managed_commit_failed')
                        require(core.unchanged_learning(profile,[ctx['studentId'] for ctx in(first,other)])==before,'managed_commit_changed_original_learning')
                        proof['transition']={'actualTwoSchoolForward':True,'busyRefusal':True,'controlledExpiredSessionRefused':True,'deadlineRestored':True,'originalLearningExact':True,'receiptId':result['receipt']['id']}
                        check('restricted Auth session deletion loses authority and current MFA transition preserves original two-school results with busy and expiry refusals')
                        status,_=request(profile.stack['auth'],'POST','/logout?scope=global',token=admin_token);require(status in(200,204),'managed_admin_logout_failed')
                        status,_=api.call(base,profile.stack,admin_token,'commit',request_payload);require(status in(401,403),'managed_revoked_replay_allowed')
                        elevated,_=ui.elevate_full(profile,admin,signin(profile.stack,admin),factor);admin_token=elevated['access_token'];tokens[admin['id']]=admin_token
                        status,replayed=api.call(base,profile.stack,admin_token,'commit',request_payload);require(status==200 and replayed['idempotent'] and replayed['receipt']==result['receipt'],'managed_new_session_recovery_failed')
                        proof['recovery']={'actualGlobalLogout':True,'revokedReplayDenied':True,'sameActorNewActualMfaSession':True,'exactReceiptRecovered':True}
                        check('actual restricted Auth logout and new MFA session recover the exact immutable receipt without stale-session authority')
                        status,deletion=core.api(base,profile.stack,tokens[other['studentId']],'manage-my-privacy',{'action':'request_deletion'});require(status==200,'managed_erasure_request_failed')
                        status,_=core.api(base,profile.stack,admin_token,'manage-admin-account',{'action':'approve_deletion','requestId':deletion['request']['id']});require(status==200,'managed_erasure_approval_failed')
                        status,erased=core.api(base,profile.stack,admin_token,'manage-admin-account',{'action':'execute_deletion','requestId':deletion['request']['id'],'executionProtocol':'teacher-task-privacy-v1'})
                        require(status==200 and erased.get('completed') is True,'managed_prepared_erasure_failed')
                        with profile.connect() as c:
                            require(c.execute('SELECT count(*) FROM auth.users WHERE id=%s',[other['studentId']]).fetchone()==(0,) and c.execute('SELECT count(*) FROM public.profiles WHERE id=%s',[other['studentId']]).fetchone()==(0,),'managed_erasure_left_identity')
                            require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts WHERE id=%s',[result['receipt']['id']]).fetchone()==(1,),'managed_erasure_lost_shared_receipt')
                        proof['erasure']={'normalPreparedMfaProtocol':True,'noFilesUploaded':True,'authAndProfileRemoved':True,'sharedReceiptRetained':True}
                        check('actual normal prepared no-file erasure succeeds through restricted Auth while shared transition receipt survives')
                        for identity,token in tokens.items():
                            if identity==other['studentId']:continue
                            status,_=request(profile.stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'managed_cleanup_logout_failed')
                        status,_=request(profile.stack['auth'],'POST','/logout?scope=global',token=refresh['access_token']);require(status in(200,204),'managed_signup_logout_failed')
                        with profile.connect() as c:require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'managed_auth_sessions_survived')
                    proof['authLocks']=managed_auth_locks.restore(profile,snapshots)
                    check('follow-on survived managed lifecycle and emergency restore returned the exact original guards')
                    proof['finalRoleModel']=role_matrix(profile);proof['finalCatalogue']=catalogue(profile,manifest)
                    require(proof['finalRoleModel']==proof['roleModel'] and proof['finalCatalogue']==proof['catalogue'],'managed_runtime_altered_role_or_trigger_profile')
            proof['ownedCleanupVerified']=True
        require(all(sha(ROOT/name)==value for name,value in pins.items()),'managed_source_changed_during_run')
        check('all actual Auth sessions closed source role and trigger profile unchanged and only owned runtime containers network bundles removed')
        proof['limits']=['Explicit local role model; hosted roles/grants/installer transport were not queried or changed.','Ordinary origin/local Auth mode only; privileged replica/disabled-trigger maintenance is excluded and replica bypass was observed in a rolled-back negative control.','Natural deferred expiry/capacity/15-minute uploaded-file erasure are reused only as unchanged-body historical evidence, not freshly rerun.','No content human production or release approval. Production QA remains paused.']
        proof.update(passed=True,qualificationComplete=True,finishedAt=datetime.now(timezone.utc).isoformat());save();return 0
    except Exception as failed:
        proof['failure']={'type':type(failed).__name__,'message':str(failed) if isinstance(failed,RuntimeError) else 'Private diagnostic retained'}
        (private/'failure.private.log').write_text(traceback.format_exc());proof['finishedAt']=datetime.now(timezone.utc).isoformat();save()
        print('FAIL managed profile: '+proof['failure']['message'],flush=True);return 1

if __name__=='__main__':raise SystemExit(main())
