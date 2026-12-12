#!/usr/bin/env python3
"""Destroy and restore a newly owned full-current Sprint18 fixture.

Accepts an empty evidence directory only. No existing stack, DSN, project,
backup, credential or hosted target can be selected.
"""
import argparse
from copy import deepcopy
from datetime import datetime,timezone
import hashlib
import importlib.util
import json
import os
import re
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import traceback

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from sprint18_recovery_contract import inspect,normalize,validate_quiescence,stale_token_refused,RESET_TABLES,EMPTY_TABLES
SELF='scripts/rehearse-sprint18-recovery.py'
HELPER='tests/fixtures/sprint18_recovery_state.py'
OLD='scripts/rehearse-local-recovery.py'
LIBRARY='scripts/sprint18_recovery_contract.py'

def module(name,path):
 spec=importlib.util.spec_from_file_location(name,ROOT/path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def require(value,reason):
 if not value:raise RuntimeError(reason)

def offline(database,recovery):
 recovery.owned(database.stack)
 for kind in ('auth','rest','storage'):
  require(database.stack['docker']('inspect','--format','{{.State.Running}}',database.stack['network']+'-bf20-'+kind)=='false','restore_provider_not_offline')
 with database.connect() as c:
  require(c.execute("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND backend_type='client backend' AND pid<>pg_backend_pid()").fetchone()[0]==0,'restore_other_database_client')
  require(c.execute('SELECT count(*) FROM pg_prepared_xacts WHERE database=current_database()').fetchone()[0]==0,'restore_prepared_transaction')

def equality(recovery,before,after,reason):
 require(not recovery.comparison.compare(before['catalogue'],after['catalogue']),reason+'_catalogue')
 for group in ('tables','sequences','roles','memberships','extensions'):require(before[group]==after[group],reason+'_'+group)

def explicit_delta(recovery,raw,normalized,source_entries,target_entries):
 require(not recovery.comparison.compare(raw['catalogue'],normalized['catalogue']),'normalization_changed_catalogue')
 for group in ('sequences','roles','memberships','extensions'):require(raw[group]==normalized[group],'normalization_changed_'+group)
 allowed={*RESET_TABLES,'private.curriculum_transition_entry_bindings'}
 require(set(raw['tables'])==set(normalized['tables']),'normalization_changed_table_inventory')
 for name,table in raw['tables'].items():
  if name not in allowed:require(table==normalized['tables'][name],'normalization_changed_other_rows:'+name)
  else:require(table['columns']==normalized['tables'][name]['columns'],'normalization_changed_columns')
 for name in RESET_TABLES:require(normalized['tables'][name]['rows']==0,'restored_authority_journal_not_cleared')
 expected=deepcopy(source_entries['registry'])
 for row in expected:row['function_oid']=str(target_entries['entries'][row['identity']]['oid'])
 require(target_entries['registry']==expected,'normalization_changed_other_entry_fields')


def negative_controls(database,recovery,source):
 """Real target transactions: each rejected attempt must fully roll back."""
 before=recovery.snapshot(database);cases=[]
 identity=source['registry'][0]['identity']
 edits=[('registry_hash',"UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=repeat('0',64) WHERE identity=%s",[identity]),
        ('registry_membership','DELETE FROM private.curriculum_transition_entry_bindings WHERE identity=%s',[identity]),
        ('unsealed_marker',"UPDATE private.ct_footprint_transactions SET phase='applying'",[]),
        ('personal_authority_residue',"INSERT INTO private.ct_learner_row_attestations(backend_pid,transaction_id,trigger_depth,relation_name,advisory_key) VALUES(pg_backend_pid(),txid_current(),1,'public.student_skill_mastery',1)",[])]
 with database.connect() as c:
  require(c.execute('SELECT count(*) FROM private.ct_footprint_transactions').fetchone()[0]>0,'recovery_fixture_missing_sealed_marker')
 for name,statement,args in edits:
  refused=False
  with database.connect() as c,c.transaction(force_rollback=True):
   c.execute(statement,args)
   try:normalize(c,source)
   except RuntimeError:refused=True
  require(refused,'restore_negative_not_refused:'+name)
  equality(recovery,before,recovery.snapshot(database),'negative_control_rollback_'+name)
  cases.append(name)
 # Attest every source body/ACL/default before any writes: a damaged trusted
 # comparison cannot authorize target metadata mutation either.
 for name,field,value in [('definition','definitionSha256','0'*64),('owner','owner','service_role')]:
  refused=False;expected=deepcopy(source);expected['entries'][identity][field]=value
  with database.connect() as c,c.transaction(force_rollback=True):
   try:normalize(c,expected)
   except RuntimeError:refused=True
  require(refused,'restore_negative_not_refused:'+name)
  equality(recovery,before,recovery.snapshot(database),'negative_control_rollback_'+name);cases.append(name)
 return {'cases':cases,'allRefusedWithCompleteRawStateRollback':True}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True)
 args=parser.parse_args();output=args.evidence_dir.resolve()
 if output.exists() and (not output.is_dir() or any(output.iterdir())):parser.error('evidence directory must be new or empty')
 os.umask(0o077);output.mkdir(parents=True,exist_ok=True);private=output/'private-diagnostics';private.mkdir()
 source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip();run=secrets.token_hex(12)
 proof={'schemaVersion':1,'kind':'full-current-sprint18-owned-local-recovery','passed':False,'qualificationComplete':False,
  'sourceCommit':source,'startedAt':datetime.now(timezone.utc).isoformat(),'productionTouched':False,'hostedTargetTouched':False,
  'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given','checks':[],
  'boundary':'Fictional owned PostgreSQL and filesystem-backed Storage; no hosted/S3/configuration/key/RPO/RTO/retention or production recovery acceptance.'}
 def save():
  pending=output/'result.pending.json';pending.write_text(json.dumps(proof,indent=2,default=str)+'\n');pending.replace(output/'result.json')
 def check(name):proof['checks'].append({'name':name,'passed':True});save();print('PASS '+name,flush=True)
 save()
 try:
  recovery=module('unchanged_recovery_reuse',OLD);fixture=module('sprint18_recovery_state',HELPER);p=fixture.p
  files=tuple(dict.fromkeys((*fixture.FILES,SELF,HELPER,OLD,LIBRARY,'scripts/local_recovery_archive.py','scripts/sql/fresh-baseline-catalogue.sql','tests/sprint18-recovery-contract-test.py')))
  proof['runnerSources']={name:sha(ROOT/name) for name in files}
  require(all(sha(ROOT/name)==expected for name,expected in p.PINS.items()),'recovery_current_stack_source_pin_drift')
  previous=json.loads((ROOT/'docs/evidence/sprint-18-promotion-provider-20261212.json').read_text())
  require(previous['passed'] and previous['qualificationComplete'] and all(sha(ROOT/n)==h for n,h in previous['runnerSources'].items()),'recovery_previous_qualified_source_drift')
  proof['reusedPromotionEvidence']={'path':'docs/evidence/sprint-18-promotion-provider-20261212.json','sha256':sha(ROOT/'docs/evidence/sprint-18-promotion-provider-20261212.json'),'runnerInputsStillExact':len(previous['runnerSources'])}
  archive=output/'sources';archive.mkdir()
  for name,h in proof['runnerSources'].items():
   if not(archive/h).exists():(archive/h).write_bytes((ROOT/name).read_bytes())
  plan=recovery.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-current-recovery-') as temporary:
   scratch=Path(temporary);packet=scratch/'packet';packet.mkdir(mode=0o700);bundle=scratch/'functions'
   subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'inputs':dict(sorted({n:h for entry in functions for n,h in entry['inputs'].items()}.items()))};save()
   with recovery.owned_database(plan,private/'source',staging_gateway=True,durable_storage=True) as source_db:
    stack=source_db.stack;proof['componentImages']={**stack['images'],'database':stack['image'],'edge':recovery.EDGE_IMAGE};proof['forwardUpdates']=source_db.apply(plan)
    state=fixture.prepare(source_db,bundle,run,source,private,proof)
    objects=state['objects'];require(len(objects)>=2,'recovery_private_file_controls_missing')
    with source_db.connect() as c:
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()[0]==0,'source_auth_session_authority_remains')
     require(c.execute('SELECT count(*) FROM auth.refresh_tokens WHERE revoked=false').fetchone()[0]==0,'source_refresh_authority_remains')
    proof['sourceAuthorityRevokedBeforeBackup']=True
    with source_db.connect() as c:
     c.execute('''CREATE SCHEMA haiedu_recovery_probe; REVOKE ALL ON SCHEMA haiedu_recovery_probe FROM PUBLIC;
      CREATE TABLE haiedu_recovery_probe.sequence_probe(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,owner_id uuid NOT NULL REFERENCES public.profiles(id));
      ALTER TABLE haiedu_recovery_probe.sequence_probe ENABLE ROW LEVEL SECURITY;
      CREATE POLICY owner_only ON haiedu_recovery_probe.sequence_probe FOR SELECT TO authenticated USING(owner_id=auth.uid());
      GRANT USAGE ON SCHEMA haiedu_recovery_probe TO authenticated;GRANT SELECT ON haiedu_recovery_probe.sequence_probe TO authenticated;''')
     c.execute('INSERT INTO haiedu_recovery_probe.sequence_probe(owner_id) SELECT %s FROM generate_series(1,3)',[state['roles']['accounts'][0]['id']]);c.execute('DELETE FROM haiedu_recovery_probe.sequence_probe WHERE id=2')
    check('full frozen Sprint18 stack prepared with native results, actual mapping/receipts, unfinished work and private files')
    with recovery.quiesced(source_db,resume=False):
     offline(source_db,recovery)
     with source_db.connect() as c,c.transaction():source_entries=inspect(c);validate_quiescence(source_entries)
     (private/'source-entry-attestation.json').write_text(json.dumps(source_entries,indent=2)+'\n')
     spec_text=(ROOT/p.core.TRANSITION_SQL).read_text().split('DO $install_entries$',1)[1].split('END;$install_entries$;',1)[0]
     source_entries['originalSpecHashes']=dict(re.findall(r"\('((?:public|private)\.[^']+)','([a-f0-9]{64})',",spec_text))
     from sprint18_recovery_contract import validate_attestation
     validate_attestation(source_entries,source_entries)
     before=recovery.snapshot(source_db);recovery.owned(stack)
     stack['docker']('exec',stack['container'],'pg_dump','-U','postgres','-Fc','-f','/tmp/recovery.dump','postgres',timeout=120)
     recovery.docker_binary(['cp',stack['container']+':/tmp/recovery.dump',str(packet/'database.dump')]);(packet/'database.dump').chmod(0o600)
     recovery.archive_storage(stack,packet/'storage.tar');seal=recovery.seal_packet(packet,source+':'+run)
     require(recovery.validate_packet(packet,seal['sealSha256'])['sourceId']==source+':'+run,'recovery_archive_source_mismatch')
     original_tree=recovery.inspect_storage_tar(packet/'storage.tar')
    source_network,source_volume=stack['network'],stack['storageVolume'];source_docker=stack['docker']
    check('offline current-state database and raw private-file archive sealed together after all clients and operations settle')
   recovery.require_absent(stack,'network',source_network);recovery.require_absent(stack,'volume',source_volume)
   require(not source_docker('ps','-aq','--filter','name='+source_network),'recovery_source_container_survived')
   check('source database, containers, network and private Storage volume destroyed before fresh target creation')
   with recovery.component_stack(private/'target',staging_gateway=True,durable_storage=True) as target_stack:
    target_db=recovery._OwnedDatabase(target_stack,plan)
    require(target_stack['network']!=source_network,'recovery_source_target_reused')
    require(target_stack['images']==stack['images'] and target_stack['image']==stack['image'],'recovery_provider_versions_changed')
    with recovery.quiesced(target_db):
     offline(target_db,recovery);recovery.validate_packet(packet,seal['sealSha256']);recovery.docker_binary(['cp',str(packet/'database.dump'),target_stack['container']+':/tmp/recovery.dump'])
     target_stack['docker']('exec','-e','PGOPTIONS=-c lock_timeout=5000 -c statement_timeout=60000',target_stack['container'],'pg_restore','-U','postgres','--clean','--if-exists','--exit-on-error','--single-transaction','-d','postgres','/tmp/recovery.dump',timeout=120)
     with (packet/'storage.tar').open('rb') as stream:recovery.docker_binary(['cp','-a','-',target_stack['network']+'-bf20-storage:/var/lib/storage'],input_file=stream)
     restored_tar=scratch/'restored-storage.tar';recovery.archive_storage(target_stack,restored_tar)
     require(recovery.inspect_storage_tar(restored_tar)==original_tree,'recovery_raw_private_file_tree_differed')
     raw=recovery.snapshot(target_db);equality(recovery,before,raw,'raw_restored')
     proof['rawRestoration']={'allRowsSequencesCatalogueRolesExtensionsExact':True,'rawPrivateFileTreeExact':True,'tables':len(before['tables']),'rows':sum(x['rows'] for x in before['tables'].values()),'sequences':len(before['sequences']),'catalogueObjects':{k:len(v or []) for k,v in before['catalogue'].items()}}
     check('raw restored rows, identities, sequences, definitions, RLS/ACL and private bytes match before normalization')
     proof['normalizationNegativeControls']=negative_controls(target_db,recovery,source_entries)
     with target_db.connect() as c,c.transaction():proof['offlineNormalization']=normalize(c,source_entries)
     normalized=recovery.snapshot(target_db)
     with target_db.connect() as c,c.transaction():normalized_entries=inspect(c)
     explicit_delta(recovery,raw,normalized,source_entries,normalized_entries)
     proof['offlineNormalization']['allOtherRowsAndCatalogueExact']=True
     check('offline source-attested function-OID rebinding and stale journal reset are the only exact normalization deltas; drift refuses atomically')
    with target_db.connect() as c:c.execute("NOTIFY pgrst,'reload schema'")
    for service,path in (('auth','/health'),('storage','/status'),('rest','/')):recovery.wait_for(lambda s=service,q=path:recovery.request(target_stack[s],'GET',q)[0]==200)
    equality(recovery,normalized,recovery.snapshot(target_db),'provider_restart')
    check('normal provider startup preserves the verified normalized state without resurrecting transaction authority')
    stale=state.pop('staleSourceToken',None);require(isinstance(stale,str) and stale,'source_stale_jwt_negative_control_missing')
    stale_status,stale_reply=recovery.request(target_stack['auth'],'GET','/user',token=stale)
    proof['sourceJwtRefusal']={'status':stale_status,'knownBadJwtCode':isinstance(stale_reply,dict) and stale_reply.get('code')=='bad_jwt'};save()
    require(stale_token_refused(stale_status,stale_reply),'source_jwt_refusal_not_verified');del stale,stale_reply
    proof['sourceJwtRefusedByFreshTarget']=True
    proof['restoredJourneys']=fixture.verify(target_db,state,bundle,run,source,private,proof)
    with target_db.connect() as c:
     require(c.execute('INSERT INTO haiedu_recovery_probe.sequence_probe(owner_id) VALUES(%s) RETURNING id',[state['roles']['accounts'][0]['id']]).fetchone()[0]==4,'recovery_sequence_reused')
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()[0]==0,'recovery_test_sessions_left_open')
    check('fresh real Auth/MFA, original-request receipt recovery, original baselines/history, unfinished work continuation and tenant/private-file denials pass')
    target_network,target_volume,target_docker=target_stack['network'],target_stack['storageVolume'],target_stack['docker']
   recovery.require_absent(target_stack,'network',target_network);recovery.require_absent(target_stack,'volume',target_volume)
   require(not target_docker('ps','-aq','--filter','name='+target_network),'recovery_target_container_survived')
  require(not scratch.exists(),'recovery_private_packet_or_bundle_survived')
  require(proof['runnerSources']=={n:sha(ROOT/n) for n in files},'recovery_execution_sources_changed')
  require(all(sha(ROOT/n)==h for n,h in proof['functionSources']['inputs'].items()),'recovery_edge_inputs_changed')
  proof.update(runnerAndCandidateUnchangedDuringExecution=True,ownedCleanupVerified=True,qualificationComplete=True,passed=True)
  check('owned source/target stacks, networks, private volumes, raw packets and temporary credentials/bundles removed; sources unchanged')
 except Exception as error:
  proof['failureType']=type(error).__name__;(private/'failure.txt').write_text(traceback.format_exc());print('FAIL current local recovery; private diagnostic retained',flush=True)
 finally:proof['finishedAt']=datetime.now(timezone.utc).isoformat();save()
 raise SystemExit(0 if proof['passed'] else 1)

if __name__=='__main__':main()
