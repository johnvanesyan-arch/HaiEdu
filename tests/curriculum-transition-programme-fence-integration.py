#!/usr/bin/env python3
"""Qualify mandatory programme APPLY gates in one newly owned local provider.

No hosted target/DSN, existing container, credentials or activation plan accepted.
Historical runners/receipts stay unchanged. Controlled transaction holds and
fault seams are functional proofs and never natural performance samples.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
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
import traceback
from uuid import uuid4
import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt,CreateStmt,GrantStmt
from pglast.enums import ObjectType
from pglast.stream import RawStream
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('programme_apply_helpers',ROOT/'tests/curriculum-transition-apply-integration.py')
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
from programme_entry_race import valid_entry_holds_scope
from programme_fresh_target import create_fresh_target
p=a.p;core,require,digest=a.core,a.require,a.digest
capacity,work,compat,reversal,history=a.capacity,a.work,a.compat,a.reversal,a.history
OLD_SQL='tests/fixtures/curriculum-transition-apply-global-v1.sql'
OLD_SHA='aea47cd5555c717923fda34921f2c733aa33fc865dafb618e446d3e684a54cd4'
ADDITIONS=('supabase/proposals/curriculum-transition/coordination.sql','supabase/proposals/curriculum-transition/apply-scope.sql',
 'supabase/proposals/curriculum-transition/footprint.sql','supabase/proposals/curriculum-transition/entries.sql',OLD_SQL,
 'tests/curriculum-transition-programme-fence-integration.py','tests/fixtures/programme_entry_race.py','tests/fixtures/programme_fresh_target.py')
FILES=tuple(dict.fromkeys((*a.FILES,*ADDITIONS)))
INTERNAL=('private.ct_gate_registry','private.ct_footprint_transactions','private.ct_footprint_permits','private.ct_footprint_mapping_links')
TRIGGERS={'000000_ct_gate_statement':62,'000000_ct_gate_before':31,'zzzzzz_ct_gate_after':29}
ENTRY_FILE='supabase/proposals/curriculum-transition/entries.sql'
BASELINE_MANIFEST=Path('/workspace/work/sprint-18/programme-fence/evidence/baseline-manifest.json')

def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def archive_sources(out,bindings):
 folder=out/'sources';folder.mkdir()
 for name,h in bindings.items():
  body=(ROOT/name).read_bytes();require(hashlib.sha256(body).hexdigest()==h,'source_changed_before_archive')
  path=folder/h
  if not path.exists():path.write_bytes(body)
 (out/'source-bindings.json').write_text(json.dumps(bindings,indent=2)+'\n')
def ms(start):return round((time.perf_counter()-start)*1000,3)
def protected(database):return work.app_hash(database,exclude=('private.actor_rate_buckets',*INTERNAL))
def original_rows(database,students):return core.unchanged_learning(database,students)
def ready(*args):return p.ready(*args)
def call(*args,**kwargs):return p.call(*args,**kwargs)
def relation_names():
 text=(ROOT/OLD_SQL).read_text();body=text.split('CREATE OR REPLACE FUNCTION private.curriculum_transition_lock_closure()',1)[1]
 body=body.split(']::text[] LOOP',1)[0];names=re.findall(r"'(auth\.[a-z_]+|private\.[a-z_]+|public\.[a-z_]+)'",body)
 require(len(names)==105 and len(set(names))==105,'fixed105_reference_invalid');return names

def begin(c):c.execute('BEGIN');c.execute("SET LOCAL statement_timeout='5s'");c.execute("SET LOCAL lock_timeout='400ms'")
def registry(c):
 row=c.execute('SELECT backend_pid,transaction_id,shared_keys,exclusive_keys FROM private.ct_gate_registry WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current()').fetchone()
 require(row is not None,'own_gate_attestation_missing');return {'backendPid':row[0],'transactionId':row[1],'sharedKeys':list(row[2]),'exclusiveKeys':list(row[3])}
def gate_keys(c,programme):
 return c.execute("SELECT hashtextextended('haiedu-curriculum-transition-global-writer-v1',0),hashtextextended('haiedu-curriculum-transition-programme-writer-v1:'||%s::uuid::text,0)",[programme]).fetchone()
def marker(c):
 row=c.execute('SELECT phase,programme_id,transaction_id,(SELECT count(*) FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current()),(SELECT count(*) FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current()) FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current()').fetchone()
 require(row is not None,'footprint_marker_missing');return {'phase':row[0],'programmeId':str(row[1]),'fullTransactionId':row[2],'remainingPermits':row[3],'remainingMappingLinks':row[4]}
def expect_error(database,operation,expected,*,timeout='3s'):
 before=protected(database);error=None;started=time.perf_counter()
 with database.connect() as c:
  begin(c);c.execute("SELECT set_config('statement_timeout',%s,true)",[timeout])
  try:operation(c)
  except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
  finally:c.execute('ROLLBACK')
 require(error is not None and error['message'] in expected,'programme_expected_refusal_missing_or_wrong:'+str(error))
 require(protected(database)==before,'refused_operation_changed_application_rows')
 return {'error':error,'clientWallMs':ms(started),'applicationRowsUnchanged':True}

def old_rows_snapshot(database):
 with database.connect() as c:
  names=c.execute("SELECT n.nspname,t.relname FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname IN('public','private') AND t.relkind='r' ORDER BY 1,2").fetchall()
 return {(s+'.'+t):None for s,t in names}
def old_rows_hash(database,names):
 with database.connect() as c:
  values={}
  for name in names:
   q=sql.SQL("SELECT encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(r)-'digest_version' ORDER BY(to_jsonb(r)-'digest_version')::text COLLATE \"C\"),'[]'::jsonb)::text,'UTF8')),'hex') FROM {} r").format(sql.Identifier(*name.split('.')))
   values[name]=c.execute(q).fetchone()[0]
 return digest(values)

def entry_specs():
 result=re.findall(r"\('([^']+)','([a-f0-9]{64})','private\.ct_native_entry",(ROOT/ENTRY_FILE).read_text())
 require(len(result)==76 and len(dict(result))==76,'fixed76_entry_source_invalid');return dict(result)
def entry_metadata(c,identity):
 row=c.execute('''SELECT p.oid,encode(sha256(convert_to(p.prosrc,'UTF8')),'hex'),jsonb_build_object(
 'owner',p.proowner,'securityDefiner',p.prosecdef,'volatility',p.provolatile,'parallel',p.proparallel,'strict',p.proisstrict,'leakproof',p.proleakproof,
 'arguments',pg_get_function_arguments(p.oid),'result',pg_get_function_result(p.oid),'returnsSet',p.proretset,
 'config',p.proconfig,'acl',p.proacl,'cost',p.procost,'rows',p.prorows) FROM pg_proc p WHERE p.oid=%s::regprocedure''',[identity]).fetchone()
 require(row is not None,'writer_entry_identity_missing');return {'oid':row[0],'sourceSha256':row[1],'metadata':row[2]}
def table_catalogue(c,name):
 return c.execute('''SELECT jsonb_build_object('owner',c.relowner,'acl',c.relacl,'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,
 'columns',(SELECT jsonb_agg(jsonb_build_array(a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
 'constraints',(SELECT jsonb_agg(jsonb_build_array(x.conname,pg_get_constraintdef(x.oid,true),x.convalidated,x.condeferrable,x.condeferred) ORDER BY x.conname) FROM pg_constraint x WHERE x.conrelid=c.oid),
 'triggers',coalesce((SELECT jsonb_agg(jsonb_build_object('name',t.tgname,'definition',pg_get_triggerdef(t.oid,true),'enabled',t.tgenabled,'internal',t.tgisinternal,'type',t.tgtype,'function',t.tgfoid::regprocedure::text) ORDER BY t.tgname) FROM pg_trigger t WHERE t.tgrelid=c.oid),'[]')) FROM pg_class c WHERE c.oid=%s::regclass''',[name]).fetchone()[0]

def upgrade(database,private):
 old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text();before_rows=old_rows_snapshot(database);before_hash=old_rows_hash(database,before_rows)
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog');before_catalogue={n:table_catalogue(c,n) for n in relation_names()}
  before_entries={identity:entry_metadata(c,identity) for identity in entry_specs()}
  kernel=c.execute("SELECT private.curriculum_transition_state('{}'::jsonb)").fetchone()[0]
 old_ast=parse_sql(old);new_ast=parse_sql(new);existing_tables={r.stmt.relation.schemaname+'.'+r.stmt.relation.relname for r in old_ast if isinstance(r.stmt,CreateStmt)}
 def replaceable(stmt):return isinstance(stmt,CreateFunctionStmt) or isinstance(stmt,GrantStmt) and stmt.objtype==ObjectType.OBJECT_FUNCTION
 unchanged={RawStream()(r.stmt) for r in old_ast if not replaceable(r.stmt)};raw=new.encode();applied=[];skipped=[]
 with database.connect() as c,c.transaction():
  c.execute("SET LOCAL statement_timeout='30s'");c.execute('SET LOCAL search_path=pg_catalog')
  c.execute("ALTER TABLE private.curriculum_transition_receipts ADD COLUMN digest_version text NOT NULL DEFAULT 'global-v1' CHECK(digest_version IN ('global-v1','scoped-v2'))")
  for node in new_ast:
   stmt=node.stmt;canonical=RawStream()(stmt)
   if isinstance(stmt,CreateStmt) and stmt.relation.schemaname+'.'+stmt.relation.relname in existing_tables or canonical in unchanged:
    skipped.append(type(stmt).__name__);continue
   start=node.stmt_location;end=start+node.stmt_len if node.stmt_len else len(raw)
   c.execute(raw[start:end].decode()+';');applied.append(type(stmt).__name__)
  c.execute("NOTIFY pgrst,'reload schema'")
 require(old_rows_hash(database,before_rows)==before_hash,'programme_upgrade_changed_old_row_projection')
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog');after_catalogue={n:table_catalogue(c,n) for n in relation_names()}
  require(c.execute("SELECT private.curriculum_transition_state('{}'::jsonb)").fetchone()[0]==kernel,'global_v1_reference_kernel_changed_at_upgrade')
 (private/'old-table-catalogue.json').write_text(json.dumps(before_catalogue,indent=2)+'\n');(private/'new-table-catalogue.json').write_text(json.dumps(after_catalogue,indent=2)+'\n')
 for name,value in after_catalogue.items():
  guards=[t for t in value['triggers'] if t['name'] in TRIGGERS];require(len(guards)==3,'mandatory_105_trigger_gap:'+name)
  for t in guards:require(t['enabled']=='A' and t['type']==TRIGGERS[t['name']],'mandatory_trigger_mode_or_events_wrong:'+name)
  without={**value,'triggers':[t for t in value['triggers'] if t['name'] not in TRIGGERS]}
  require(without==before_catalogue[name],'existing_105_table_or_business_trigger_changed:'+name)
  users=[t['name'] for t in value['triggers'] if not t['internal']]
  require(min(users)=='000000_ct_gate_before' or min(users)=='000000_ct_gate_statement','earliest_gate_trigger_not_first')
  require(max(users)=='zzzzzz_ct_gate_after','final_gate_trigger_not_last')
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog')
  after_entries={identity:entry_metadata(c,identity) for identity in before_entries}
  (private/'old-entry-metadata.json').write_text(json.dumps(before_entries,indent=2)+'\n');(private/'new-entry-metadata.json').write_text(json.dumps(after_entries,indent=2)+'\n')
  bindings={identity:(oid,source_sha,guarded,metadata) for identity,oid,source_sha,guarded,metadata in c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings')}
  require(len(bindings)==76 and set(bindings)==set(before_entries),'writer_entry_binding_gap')
  for identity,old_entry in before_entries.items():
   current=after_entries[identity];bound=bindings[identity]
   require(old_entry['sourceSha256']==entry_specs()[identity]==bound[1] and current['sourceSha256']==bound[2],'entry_source_attestation_wrong')
   require(old_entry['oid']==current['oid']==bound[0] and old_entry['metadata']==current['metadata']==bound[3],'entry_oid_privileges_or_behavior_metadata_changed:'+identity)
  private_tables=['private.ct_gate_registry','private.ct_footprint_transactions','private.ct_footprint_permits','private.ct_footprint_mapping_links','private.curriculum_transition_entry_bindings']
  for role in ['anon','authenticated','service_role']:
   for name in private_tables:require(c.execute("SELECT has_table_privilege(%s,%s,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')",[role,name]).fetchone()==(False,),'private_gate_or_permit_table_exposed')
 return {'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(raw).hexdigest(),'oldRowsProjectedExactly':True,'globalV1ReferenceKernelExact':True,
 'appliedStatementTypes':applied,'skippedExistingStatementTypes':skipped,'receiptUpgradeAddsExplicitDefaultGlobalV1':True,
 'protectedRelations':105,'alwaysStatementAndBeforeAndAfterGuards':315,'authRelationsFreshlyChecked':2,'originalTableAndTriggerMetadataUnchanged':True,
 'entryBindings':76,'entryOidOwnerAclSettingsDefaultsPreserved':True,'privateGateAndFootprintTablesDenied':True}

def gate_matrix(database,first,control):
 before=protected(database);proof=[]
 with database.connect() as holder:
  begin(holder)
  try:
   holder.execute('SELECT private.ct_gate_programme(%s,true)',[first['programme']]);held=registry(holder);global_key,a_key=gate_keys(holder,first['programme']);_,b_key=gate_keys(holder,control['programme'])
   require(global_key in held['sharedKeys'] and a_key in held['exclusiveKeys'] and b_key not in held['exclusiveKeys'],'A_gate_attestation_wrong')
   proof.append(expect_error(database,lambda c:c.execute('SELECT private.ct_gate_programme(%s,false)',[first['programme']]),{'curriculum_transition_busy'}))
   proof.append(expect_error(database,lambda c:c.execute('SELECT private.ct_gate_global(true)'),{'curriculum_transition_busy'}))
   with database.connect() as independent:
    begin(independent)
    try:
     independent.execute('SELECT private.ct_gate_programme(%s,false)',[control['programme']]);b=registry(independent)
     require(global_key in b['sharedKeys'] and b_key in b['sharedKeys'] and a_key not in b['sharedKeys'],'B_gate_not_disjoint')
    finally:independent.execute('ROLLBACK')
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'gate_probe_changed_business_rows')
 return {'AExclusiveAttestation':held,'disjointBSharedAttestation':b,'sameProgrammeAndGlobalExclusiveRefusals':proof,
 'registryReadInOwningTransaction':True,'pgLocksUsedAsAuthority':False,'applicationRowsUnchanged':True}

def raw_statement(c,text,params=()):return c.execute(text,params)
def direct_matrix(database,first,control,fresh,task,work_id,baseline,practice):
 cases=[
 ('sharedProfile',lambda c:c.execute('UPDATE public.profiles SET id=id WHERE id=%s',[fresh['studentId']])),
 ('authUser',lambda c:c.execute('UPDATE auth.users SET id=id WHERE id=%s',[fresh['studentId']])),
 ('authSession',lambda c:c.execute('UPDATE auth.sessions SET id=id WHERE user_id=%s',[fresh['studentId']])),
 ('nativeARow',lambda c:c.execute('UPDATE public.units SET code=code WHERE id=%s',[first['unit']])),
 ('ordinaryDelete',lambda c:c.execute('DELETE FROM public.learning_session_items WHERE session_id=%s',[baseline])),
 ('parentRoutingMoveWithinB',lambda c:c.execute('UPDATE public.learning_session_items SET session_id=%s WHERE id=(SELECT id FROM public.learning_session_items WHERE session_id=%s ORDER BY ordinal LIMIT1)'.replace('LIMIT1','LIMIT 1'),[practice,baseline])),
 ('missingParent',lambda c:c.execute("INSERT INTO public.learning_session_items SELECT(jsonb_populate_record(NULL::public.learning_session_items,to_jsonb(s)||jsonb_build_object('id',%s::uuid,'session_id',%s::uuid,'attempt_id',NULL))).* FROM public.learning_session_items s WHERE session_id=%s ORDER BY ordinal LIMIT1".replace('LIMIT1','LIMIT 1'),[str(uuid4()),str(uuid4()),baseline])),
 ('legacyUnboundProvenance',lambda c:c.execute("INSERT INTO public.learning_sessions SELECT(jsonb_populate_record(NULL::public.learning_sessions,to_jsonb(s)||jsonb_build_object('id',%s::uuid,'assessment_policy_binding_id',NULL))).* FROM public.learning_sessions s WHERE id=%s",[str(uuid4()),baseline])),
 ('onConflictShared',lambda c:c.execute("INSERT INTO public.profiles(id,role,account_status) VALUES(%s,'student','active') ON CONFLICT(id)DO UPDATE SET account_status=EXCLUDED.account_status",[fresh['studentId']])),
 ('mergeShared',lambda c:c.execute('MERGE INTO public.profiles p USING(SELECT %s::uuid id) s ON p.id=s.id WHEN MATCHED THEN UPDATE SET display_name=p.display_name',[fresh['studentId']])),
 ('erasureEntry',lambda c:c.execute('SELECT public.erase_student_data(%s)',[fresh['studentId']])),
 ('AEntryBeforeInvalidContext',lambda c:capacity.writer_sql(c,'placeholder',first,task,0,'not executed'))]
 # The last native entry uses real claims below; all others are raw mandatory
 # guards, not voluntary API gating or accepted malformed-history fixtures.
 cases.pop()
 def copy_shared(c):
  with c.cursor().copy('COPY public.profiles(id,role,account_status) FROM STDIN') as copy:
   copy.write_row((fresh['studentId'],'student','active'))
 cases.append(('copyShared',copy_shared));values=[]
 with database.connect() as holder:
  begin(holder);holder.execute('SELECT private.ct_gate_programme(%s,true)',[first['programme']])
  try:
   for name,operation in cases:values.append({'case':name,**expect_error(database,operation,{'curriculum_transition_busy'})})
   values.append({'case':'truncateStatement',**expect_error(database,lambda c:c.execute('TRUNCATE private.curriculum_work_holds'),{'curriculum_transition_busy'})})
  finally:holder.execute('ROLLBACK')
 return {'controlledGateHolder':True,'cases':values,'allExistingTriggersEnabled':True,
 'scope':'Actual rejected DML paths, COPY/MERGE/ONCONFLICT/DELETE/TRUNCATE and unknown provenance; no malformed row was admitted or existing guard disabled.'}

def preflight_read_locks(database,base,stack,token,common,first,version,source_session):
 cases=[('release','SELECT id FROM public.curriculum_releases WHERE id=%s FOR UPDATE',common['fromReleaseId']),
 ('releaseUnit','SELECT unit_id FROM public.curriculum_release_units WHERE curriculum_release_id=%s FOR UPDATE',common['toReleaseId']),
 ('unit','SELECT id FROM public.units WHERE id=%s FOR UPDATE',first['unit']),
 ('enrollment','SELECT id FROM public.institutional_class_enrollments WHERE id=%s FOR UPDATE',first['enrollment']),
 ('sourceSession','SELECT id FROM public.learning_sessions WHERE id=%s FOR UPDATE',source_session),
 ('version','SELECT id FROM private.baseline_compatibility_versions WHERE id=%s FOR UPDATE',version['id']),
 ('actorProfile','SELECT id FROM public.profiles WHERE id=%s FOR UPDATE',compat.claims(token)['sub'])]
 results=[]
 for name,query,value in cases:
  observed,_=ready(base,stack,token,common);payload=core.commit_payload(common,observed);before=protected(database)
  with database.connect() as holder:
   begin(holder)
   try:
    require(holder.execute(query,[value]).fetchone() is not None,'preflight_fixture_row_missing')
    result,elapsed=call(base,stack,token,'commit',payload,database=database,expected=503,error='curriculum_transition_busy')
   finally:holder.execute('ROLLBACK')
  require(protected(database)==before,'preflight_busy_changed_rows');results.append({'case':name,'httpMs':elapsed,'fixedBusy503':True,'applicationRowsUnchanged':True})
 return {'uncooperativeForUpdateHasNoGate':True,'cases':results,'preflightNowaitBeforeMutation':True}

def own_transaction_denial(database,token,payload,mutation,*,immediate_before=False,immediate_after=False):
 before=protected(database);returned=False;failure=None;seen=None
 with database.connect() as c:
  begin(c)
  try:
   if immediate_before:c.execute('SET CONSTRAINTS ALL IMMEDIATE')
   result=core.service_in_transaction(c,token,'commit',payload);returned=True;c.execute('RESET ROLE');seen=marker(c)
   require(seen['phase']=='sealed' and seen['remainingPermits']==seen['remainingMappingLinks']==0,'footprint_not_sealed_or_personal_journal_retained')
   if immediate_after:c.execute('SET CONSTRAINTS ALL IMMEDIATE');require(marker(c)['phase']=='sealed','early_finalizer_unsealed_marker')
   mutation(c);c.execute('COMMIT')
  except psycopg.Error as failed:failure={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
  finally:c.execute('ROLLBACK')
 if immediate_before and not returned and failure is not None and failure['sqlstate']=='P0001' and failure['message'].startswith(('curriculum_','baseline_','active_','assessment_')):
  require(protected(database)==before,'preset_immediate_constraint_refusal_left_rows')
  return {'rpcReturned':False,'setConstraintsImmediateBeforeRpc':True,'existingForcedEarlyConstraintRefusedBeforeReturn':True,'sealedMarkerTestClaimed':False,'error':failure,'fullApplicationTransactionRolledBack':True}
 require(returned and failure is not None and failure['message']=='curriculum_transition_footprint_forbidden','same_tx_write_not_firewalled:'+str(failure))
 require(protected(database)==before,'same_tx_footprint_failure_not_rolled_back')
 return {'rpcReturned':True,'marker':seen,'setConstraintsImmediateBeforeRpc':immediate_before,'setConstraintsImmediateAfterRpc':immediate_after,
 'error':failure,'fullApplicationTransactionRolledBack':True}

def nested_sideeffect(database,token,common,b_work,*,event=False,deferred=False):
 with database.connect() as c,c.transaction():catalogue=core.comparison.baseline.digest(core.capture(c))
 name='programme_fixture_event' if event else 'programme_fixture_write'
 table='private.curriculum_transition_receipts' if deferred else 'public.curriculum_releases'
 body=("INSERT INTO private.baseline_compatibility_events SELECT(jsonb_populate_record(NULL::private.baseline_compatibility_events,to_jsonb(e)||jsonb_build_object('id',gen_random_uuid()))).* FROM private.baseline_compatibility_events e ORDER BY created_at LIMIT1;".replace('LIMIT1','LIMIT 1') if event else "UPDATE public.written_work SET revision=revision WHERE id='"+b_work+"'::uuid;")
 try:
  with database.connect() as c,c.transaction():
   c.execute('CREATE FUNCTION private.'+name+"()RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$BEGIN "+body+' RETURN NEW;END;$f$')
   c.execute('REVOKE ALL ON FUNCTION private.'+name+'() FROM PUBLIC,anon,authenticated,service_role')
   if deferred:c.execute('CREATE CONSTRAINT TRIGGER zzzzzz_'+name+' AFTER INSERT ON '+table+' DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.'+name+'()')
   else:c.execute('CREATE TRIGGER zzzzzy_'+name+' AFTER UPDATE ON '+table+' FOR EACH ROW EXECUTE FUNCTION private.'+name+'()')
  observed=core.service(database,token,'preview',common);core.require_ready(observed);payload=core.commit_payload(common,observed)
  before=protected(database);failure=None
  with database.connect() as c:
   begin(c)
   try:core.service_in_transaction(c,token,'commit',payload);c.execute('COMMIT')
   except psycopg.Error as failed:failure=failed.diag.message_primary
   finally:c.execute('ROLLBACK')
  require(failure=='curriculum_transition_footprint_forbidden','nested_sideeffect_not_forbidden:'+str(failure))
  require(protected(database)==before,'nested_sideeffect_left_partial_rows')
  return {'seam':'Additional trigger attempts '+('undeclared audit event' if event else 'B work mutation'),'deferredAfterCandidateFinalizer':deferred,'existingTriggersDisabled':False,'footprintForbidden':True,'entireTransactionRolledBack':True}
 finally:
  with database.connect() as c,c.transaction():
   c.execute('DROP TRIGGER IF EXISTS '+('zzzzzz_' if deferred else 'zzzzzy_')+name+' ON '+table);c.execute('DROP FUNCTION IF EXISTS private.'+name+'()')
   require(core.comparison.baseline.digest(core.capture(c))==catalogue,'nested_fixture_catalogue_not_restored')


def entry_before_validation(database,token,common,context,task,student_token):
 real=compat.claims(student_token)
 with database.connect() as holder:
  begin(holder);holder.execute('SELECT private.ct_gate_programme(%s,true)',[context['programme']])
  try:
   invalid={**reversal.selection(context),'enrollmentId':str(uuid4())}
   denied=expect_error(database,lambda c:c.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',[real['sub'],real['session_id'],'save',Jsonb(invalid),Jsonb({'taskId':task,'expectedRevision':0,'text':'Synthetic denied before context lookup.'})]),{'curriculum_transition_busy'})
  finally:holder.execute('ROLLBACK')
 return {'AEntryWithInvalidNativeContextStillBusyFirst':denied,'scope':'Root IDs identify A while enrollment lookup is invalid; guard busy occurs before original business validation. No claim that the former global105 fence had a DML-only race.'}

def feedback_draft(database,teacher_token,context,work_id,revision):
 claims=compat.claims(teacher_token)
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL ROLE service_role')
  result=c.execute('SELECT public.service_teacher_feedback(%s,%s,%s,%s::jsonb,%s::jsonb)',[claims['sub'],claims['session_id'],'save_draft',Jsonb({'assignmentId':context['assignment'],'curriculumReleaseId':context['release'],'unitId':context['unit']}),Jsonb({'workId':work_id,'expectedRevision':revision,'draftRevision':0,'data':{'scores':{'clarity':2},'feedback':'Synthetic private draft must be invalidated.','changeReason':'Local revision check.'}})]).fetchone()[0]
 require(result.get('draft',{}).get('revision')==1,'normal_feedback_draft_not_created')

def concurrent_native_b(database,base,stack,token,payload,first,target,fresh,student_token,teacher_token,draft_task,review_work,review_revision):
 with database.connect() as c:students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 original=original_rows(database,students);before_global=a.exact_state(database,{})
 with database.connect() as executor:
  begin(executor);executor.execute("SET LOCAL statement_timeout='15s'")
  try:
   at=time.perf_counter();result=core.service_in_transaction(executor,token,'commit',payload);rpc_ms=ms(at);executor.execute('RESET ROLE')
   mark=marker(executor);held=registry(executor);global_key,a_key=gate_keys(executor,first['programme']);_,b_key=gate_keys(executor,fresh['programme'])
   require(mark['phase']=='sealed' and mark['remainingPermits']==mark['remainingMappingLinks']==0,'successful_apply_not_sealed')
   require(global_key in held['sharedKeys'] and a_key in held['exclusiveKeys'] and global_key not in held['exclusiveKeys'],'apply_not_programme_scoped')
   started=time.perf_counter()
   written=history.written(base,stack,student_token,fresh,'save',{'taskId':draft_task,'expectedRevision':0,'text':'Synthetic B draft saved while A apply has not committed.'})
   draft_ms=ms(started)
   started=time.perf_counter()
   reviewed=history.written(base,stack,teacher_token,fresh,'review',{'workId':review_work,'expectedRevision':review_revision,'decision':'assessed','scores':{'clarity':2},'feedback':'Synthetic updated review during independent A apply.','changeReason':'Local revision preserves concurrency.'},teacher=True)
   review_ms=ms(started)
   require(executor.execute('SELECT txid_current()').fetchone()[0]==mark['fullTransactionId'],'A_transaction_ended_before_B_saves')
   with database.connect() as c:
    require(c.execute('SELECT count(*) FROM private.teacher_feedback_drafts WHERE work_id=%s',[review_work]).fetchone()==(0,),'B_feedback_leaf_not_invalidated')
    active=c.execute('SELECT backend_pid,transaction_id,shared_keys,exclusive_keys FROM private.ct_gate_registry WHERE %s=ANY(shared_keys) ORDER BY transaction_id DESC LIMIT1'.replace('LIMIT1','LIMIT 1'),[b_key]).fetchone()
    require(active is not None and global_key in active[2] and a_key not in active[2] and not active[3],'B_committed_gate_attestation_wrong')
   at=time.perf_counter();executor.execute('COMMIT');outer_ms=ms(at)
  finally:executor.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256'])
 with database.connect() as c:
  version=c.execute('SELECT digest_version FROM private.curriculum_transition_receipts WHERE id=%s',[result['receipt']['id']]).fetchone()[0]
 require(version=='scoped-v2','new_receipt_digest_version_not_explicit')
 require(original_rows(database,students)==original,'programme_apply_changed_original_starting_results')
 require(a.exact_state(database,{})['historySha256']!=before_global['historySha256'],'independent_B_write_not_visible_to_global_reference')
 return result,{'functionalHeldOpenPostRpcTransaction':True,'naturalLatencyClaimed':False,'rpcClientWallMs':rpc_ms,'commitClientWallMs':outer_ms,
 'AOwnGateAttestation':held,'sealedMarker':mark,'nativeBStudentDraftHttpMs':draft_ms,'nativeBTeacherReviewHttpMs':review_ms,
 'BCompletedBeforeACommit':True,'existingBFeedbackDraftInvalidated':True,'BCommittedProgrammeAttestation':{'backendPid':active[0],'transactionId':active[1],'sharedKeys':active[2],'exclusiveKeys':active[3]},
 'newReceiptDigestVersion':version,'globalReferenceHistoryChangedByLegitimateBProgress':True,
 'sourceOriginalResultsPreserved':True,'draftWorkId':written['work']['id'],'draftRevision':written['work']['revision'],'reviewRevision':reviewed['work']['revision']}



def same_person_control(database,token,common,control,task,student_token):
 before=protected(database);payload=core.commit_payload(common,core.service(database,token,'preview',common));failure=None
 with database.connect() as holder,database.connect() as writer:
  begin(holder);holder.execute("SET LOCAL statement_timeout='10s'")
  try:
   core.service_in_transaction(holder,token,'commit',payload);holder.execute('RESET ROLE');held=registry(holder)
   begin(writer);writer.execute("SET LOCAL lock_timeout='250ms'")
   try:
    writer.execute('SELECT private.ct_native_entry(%s,%s,%s::jsonb,%s::jsonb)',['written','save',Jsonb(reversal.selection(control)),Jsonb({'taskId':task,'expectedRevision':0,'text':'Synthetic same-person control.'})])
    admitted=registry(writer);global_key,a_key=gate_keys(writer,common['subjectProgramId']);_,b_key=gate_keys(writer,control['programme'])
    require(b_key in admitted['sharedKeys'] and a_key not in admitted['sharedKeys'] and not admitted['exclusiveKeys'],'same_person_B_entry_not_programme_B')
    capacity.writer_sql(writer,student_token,control,task,0,'Synthetic same-person control must not be claimed independent.')
   except psycopg.Error as failed:failure={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
   finally:writer.execute('ROLLBACK')
  finally:holder.execute('ROLLBACK')
 require(failure is not None and failure['sqlstate'] in ('55P03','57014'),'same_person_learner_contention_not_observed')
 require(protected(database)==before,'same_person_control_left_mutation')
 return {'BProgrammeSharedAdmission':admitted,'AApplyAttestation':held,'existingSharedLearnerContention':failure,'fixtureLockDeadlineMs':250,
 'noDisjointPersonAvailabilityClaim':True,'bothTransactionsRolledBack':True,'performanceSample':False}

def fresh_activation(database,base,stack,token,first,other,saved):
 students=[first['studentId'],other['studentId']];before=original_rows(database,students)
 successor=create_fresh_target(database,first,number=3);target=compat.target_context(first,successor)
 with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[successor['itemIds']])
 version=p.accepted_version(database,base,stack,token,first,target)
 plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
 common=core.scope(first,target,plans);observed,_=ready(base,stack,token,common);payload=core.commit_payload(common,observed)
 with database.connect() as c:
  begin(c);c.execute("SET LOCAL statement_timeout='15s'");tx=c.execute('SELECT transaction_timestamp()').fetchone()[0]
  try:
   result=core.service_in_transaction(c,token,'commit',payload);c.execute('RESET ROLE')
   stamp,actor,upper=c.execute('SELECT activated_at,activated_by,clock_timestamp() FROM public.curriculum_releases WHERE id=%s',[target['release']]).fetchone()
   require(stamp is not None and tx<=stamp<=upper and str(actor)==compat.claims(token)['sub'],'fresh_activation_stamp_or_actor_not_exact')
   require(marker(c)['phase']=='sealed','fresh_activation_not_sealed');c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256']);back=a.reverse(database,base,stack,token,target,first)
 require(original_rows(database,students)==before,'fresh_activation_changed_original_results')
 return {'neverActivatedR3PreparedWithoutChangingOldHeaders':True,'freshPlannedGrants':2,'receipt':result['receipt'],
 'activationActorExact':True,'activationWithinTransactionClockBounds':True,'activationEqualsTransactionStart':stamp==tx,
 'sealedBeforeRpcReturn':True,'durableReverse':back,'originalTwoSchoolResultsUnchanged':True}

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);parser.add_argument('--smoke',action='store_true');args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'programme_old_reference_not_pinned')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir()
 run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'qualificationComplete':False,'smokeOnly':args.smoke,
 'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'httpAttempts':p.HTTP_ATTEMPTS,'checks':[],
 'baselineManifestSha256':hashlib.sha256(BASELINE_MANIFEST.read_bytes()).hexdigest(),
 'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
 'scope':'Owned isolated provider, mandatory programme gates and own-transaction firewall. Held transactions/seams are functional evidence, not natural latency/SLO/rollout acceptance.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-programme-fence-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan);proof['machine']=capacity.machine(database);proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE}
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    fixture=core.seed_roles(database,assessment_files=True);setup=core.seed_revision_contexts(database,fixture)
    first,other=setup['contexts'];control=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    fresh_account,fresh=core.add_fresh_learner(database,fixture,control)
    admin=work.erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
    b_draft=work.seed_task(database,fresh,admin['id'],'programme_b_draft_'+run,baseline=False)
    b_review=work.seed_task(database,fresh,admin['id'],'programme_b_review_'+run,baseline=False)
    a_task=work.seed_task(database,first,admin['id'],'programme_a_'+run,baseline=False)
    with database.connect() as c,c.transaction():
     c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
     c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={actor['id']:reversal.signin(stack,actor) for actor in fixture['accounts']};token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=token
     saved={ctx['studentId']:reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     controls={}
     for ctx in(control,fresh):
      controls[ctx['studentId']]=reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx)
      core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],controls[ctx['studentId']]['practice'])
     version=p.accepted_version(database,base,stack,token,first,target)
     plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,initial=p.durable_pair(database,base,stack,token,first,target,core.scope(first,target,plans));proof['oldReceiptSetup']=initial
     submitted=history.written(base,stack,tokens[fresh['studentId']],fresh,'submit',{'taskId':b_review,'expectedRevision':0,'text':'Synthetic B submission for normal teacher feedback.'})
     reviewed=history.written(base,stack,tokens[fresh['teacherId']],fresh,'review',{'workId':submitted['work']['id'],'expectedRevision':submitted['work']['revision'],'decision':'assessed','scores':{'clarity':2},'feedback':'Synthetic initial review.'},teacher=True)
     feedback_draft(database,tokens[fresh['teacherId']],fresh,reviewed['work']['id'],reviewed['work']['revision'])
     with database.connect() as c:ids=[str(row[0]) for row in c.execute("SELECT id FROM private.baseline_compatibility_mappings WHERE target_release_id=%s AND status='active'",[target['release']])]
     require(len(ids)==2,'programme_old_two_mapping_setup_wrong')
     for identity in ids:compat.manage(base,stack,token,'revoke_mapping',{'mappingId':identity,'reason':compat.FICTIONAL_REASON})
     common=core.scope(first,target,plans);observed,_=ready(base,stack,token,common);pending=core.commit_payload(common,observed)
     proof['upgrade']=upgrade(database,private);after,_=ready(base,stack,token,common)
     require(after['stateSha256']==observed['stateSha256'],'programme_upgrade_invalidated_pending_preview')
     check('old105 row projections/global kernel and pending preview survive actual schema/function upgrade;315ALWAYSguards and76entryOID/ACL/settings attestations match fresh catalogue including Auth')
     proof['gateMatrix']=gate_matrix(database,first,control)
     proof['validNativeEntryBeforeDml']=valid_entry_holds_scope(database,base,stack,token,common,first,a_task,tokens[first['studentId']],sys.modules[__name__])
     check('valid native A tasks entry holds programme shared before any105protected DML and actual APPLY refuses while it remains open')
     result,positive=concurrent_native_b(database,base,stack,token,pending,first,target,fresh,tokens[fresh['studentId']],tokens[fresh['teacherId']],b_draft,reviewed['work']['id'],reviewed['work']['revision']);proof['nativeConcurrentB']=positive
     replay,_=call(base,stack,token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'old_global_receipt_replay_changed')
     proof['oldReceiptReplayedExactly']=True;proof['reverse']=a.reverse(database,base,stack,token,target,first)
     with database.connect() as c:latest_b=c.execute('SELECT to_jsonb(w)::text FROM public.written_work w WHERE student_id=%s ORDER BY id',[fresh['studentId']]).fetchall()
     check('fresh two-school programme apply allows disjoint native B draft and teacher-review-with-feedback-invalidation to commit before A; forward/reverse and exact old receipt remain durable')
     steady=core.scope(first,target)
     if not args.smoke:
      proof['freshR3Activation']=fresh_activation(database,base,stack,token,first,other,saved)
      check('new never-activated R3 receives exact actor/clock activation and two fresh mappings under the firewall then reverses without changing original results')
      proof['samePersonControl']=same_person_control(database,token,steady,control,b_draft,tokens[control['studentId']])
      proof['directMandatoryGuards']=direct_matrix(database,first,control,fresh,a_task,positive['draftWorkId'],controls[fresh['studentId']]['baseline'],controls[fresh['studentId']]['practice'])
      proof['entryOrdering']=entry_before_validation(database,token,steady,first,a_task,tokens[first['studentId']])
      check('mandatory direct SQL COPY/MERGE/ONCONFLICT/Auth/shared/unknown/delete/routing/erasure gates reject and A entry admits before invalid business context can run')
      proof['preflightNowait']=preflight_read_locks(database,base,stack,token,steady,first,version,saved[first['studentId']]['baseline'])
      check('uncooperative tuple locks including release-unit composite FK parents fail NOWAIT before lifecycle mutation')
      failures=[]
      for name,mutation,before_immediate,after_immediate in [
       ('AafterRpc',lambda c:c.execute('UPDATE public.units SET code=code WHERE id=%s',[first['unit']]),False,False),
       ('BafterRpc',lambda c:c.execute('UPDATE public.written_work SET revision=revision WHERE id=%s',[positive['draftWorkId']]),False,False),
       ('BafterForcedFinalizer',lambda c:c.execute('UPDATE public.written_work SET revision=revision WHERE id=%s',[positive['draftWorkId']]),False,True),
       ('AconstraintsPresetImmediate',lambda c:c.execute('UPDATE public.units SET code=code WHERE id=%s',[first['unit']]),True,False)]:
       observed,_=ready(base,stack,token,steady);failures.append({'case':name,**own_transaction_denial(database,token,core.commit_payload(steady,observed),mutation,immediate_before=before_immediate,immediate_after=after_immediate)})
      proof['sealedFirewall']=failures
      proof['nestedWrite']=nested_sideeffect(database,token,steady,positive['draftWorkId'])
      proof['extraAuditEvent']=nested_sideeffect(database,token,steady,positive['draftWorkId'],event=True)
      proof['deferredAfterFinalizerWrite']=nested_sideeffect(database,token,steady,positive['draftWorkId'],deferred=True)
      check('own-transaction A/B writes, forced immediate finalizers, nested trigger edits and undeclared audit events all fail closed and roll back')
      proof['lateMfaHttp']=a.deferred_expiry(database,base,stack,token,steady)
      check('actual naturally expired provider authority at deferred PostgREST COMMIT returns fixed403 and restores the whole transition')
     with database.connect() as c:
      require(c.execute('SELECT to_jsonb(w)::text FROM public.written_work w WHERE student_id=%s ORDER BY id',[fresh['studentId']]).fetchall()==latest_b,'later_apply_checks_changed_latest_B')
     with database.connect() as c,c.transaction():catalogue=core.comparison.baseline.digest(core.capture(c))
     proof['candidateCatalogueSha256']=catalogue
     for value in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=value);require(status in(200,204),'programme_auth_logout_failed')
    with database.connect() as c,c.transaction():
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'programme_auth_sessions_survived')
     require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone()==(0,),'programme_lifecycle_capability_survived')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'personal_footprint_journal_survived')
     require(core.comparison.baseline.digest(core.capture(c))==catalogue,'programme_catalogue_drift')
    docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'programme_owned_container_survived')
   cleaned=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True);require(cleaned.returncode==1 and not cleaned.stdout.strip(),'programme_network_survived')
  require(not scratch.exists(),'programme_function_bundles_survived');require(proof['runnerSources']==hashes(),'programme_source_changed_during_run')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==h for name,h in proof['functionSources']['inputs'].items()),'programme_edge_source_changed')
  proof.update(passed=True,qualificationComplete=not args.smoke,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('all sessions, learner-specific permits and owned resources are removed; nonpersonal sealed markers remain inert and sources/catalogue are frozen')
 except Exception as failed:
  if 'stack' in locals():
   no_containers=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id)
   gone=stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True)
   proof['ownedCleanupVerified']=no_containers and gone.returncode==1 and ('scratch' not in locals() or not scratch.exists())
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local programme-fence qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)
if __name__=='__main__':main()
