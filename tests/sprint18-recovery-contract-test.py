"""Offline restore attestation and authority-residue negative controls."""
from copy import deepcopy
from pathlib import Path
import importlib.util
import sys
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from sprint18_recovery_contract import inspect,stale_token_refused,validate_attestation,validate_quiescence,RESET_TABLES,EMPTY_TABLES
from psycopg.pq import TransactionStatus
from types import SimpleNamespace

def state():
 metadata={'owner':10,'securityDefiner':True,'arguments':'','result':'void','config':['search_path=""'],'acl':['postgres=X/postgres']}
 entries={f'public.fixture_{i}()':{'oid':100+i,'sourceSha256':'a'*64,'definitionSha256':'b'*64,'owner':'postgres','metadata':deepcopy(metadata)} for i in range(78)}
 registry=[{'identity':n,'function_oid':str(e['oid']),'source_sha256':'c'*64,'guarded_sha256':e['sourceSha256'],'metadata':deepcopy(metadata)} for n,e in entries.items()]
 return {'registry':registry,'entries':entries,'counts':{n:0 for n in (*RESET_TABLES,*EMPTY_TABLES)},'phases':[],'originalSpecHashes':{n:'c'*64 for n in entries}}

class RestoreContractTests(unittest.TestCase):
 def test_stale_auth_key_refusal_requires_known_bad_jwt_without_identity_or_tokens(self):
  for status in [401,403]:self.assertTrue(stale_token_refused(status,{'code':'bad_jwt','message':'Synthetic rejection'}))
  for status,body in [(200,{'code':'bad_jwt','message':'x'}),(500,{'code':'bad_jwt','message':'x'}),(403,{'code':'session_not_found','message':'x'}),(403,{'code':'bad_jwt','message':'x','id':'actor'}),(401,{'code':'bad_jwt','message':'x','access_token':'canary'}),(403,{'code':'bad_jwt','message':'x','session_id':'canary'}),(403,{'code':'bad_jwt','message':'x','token':'canary'}),(403,{'code':403,'error_code':'bad_jwt','msg':'x'}),(403,{'code':'bad_jwt','message':None}),(403,None)]:self.assertFalse(stale_token_refused(status,body))
 def test_autocommit_inspection_is_refused_before_any_sql(self):
  connection=SimpleNamespace(info=SimpleNamespace(transaction_status=TransactionStatus.IDLE),execute=lambda *args:self.fail('No SQL may run without the outer transaction'))
  with self.assertRaisesRegex(RuntimeError,'restore_explicit_transaction_required'):inspect(connection)
 def test_physical_function_ids_can_change_only_after_semantic_identity_attestation(self):
  source=state();target=deepcopy(source)
  for value in target['entries'].values():value['oid']+=5000
  validate_attestation(source,target)
 def test_changed_body_definition_owner_or_abi_is_refused(self):
  source=state();name=next(iter(source['entries']))
  for field,value in [('sourceSha256','d'*64),('definitionSha256','e'*64),('owner','service_role')]:
   with self.subTest(field=field):
    target=deepcopy(source);target['entries'][name][field]=value
    with self.assertRaises(RuntimeError):validate_attestation(source,target)
  for field,value in [('owner',20),('securityDefiner',False),('result','text'),('config',None),('acl',[])]:
   with self.subTest(metadata=field):
    target=deepcopy(source);target['entries'][name]['metadata'][field]=value
    with self.assertRaises(RuntimeError):validate_attestation(source,target)
 def test_unexpected_registry_membership_and_saved_hash_changes_are_refused(self):
  source=state()
  for field in ['guarded_sha256','source_sha256','function_oid','identity','metadata']:
   with self.subTest(field=field):
    target=deepcopy(source);target['registry'][0][field]=None
    with self.assertRaises(RuntimeError):validate_attestation(source,target)
  target=deepcopy(source);target['entries'].pop(next(iter(target['entries'])))
  with self.assertRaises(RuntimeError):validate_attestation(source,target)
 def test_bad_source_cannot_authorize_a_matching_bad_target(self):
  source=state();source['registry'][0]['guarded_sha256']='f'*64
  with self.assertRaises(RuntimeError):validate_attestation(source,deepcopy(source))
  source=state();source['registry'][0]['source_sha256']='f'*64
  with self.assertRaises(RuntimeError):validate_attestation(source,deepcopy(source))
  source=state();source['registry'].pop()
  with self.assertRaises(RuntimeError):validate_attestation(source,deepcopy(source))
 def test_only_committed_sealed_markers_are_recoverable(self):
  current=state();current['counts'][RESET_TABLES[1]]=2;current['phases']=['sealed'];validate_quiescence(current)
  for phase in ['applying','metadata','unexpected']:
   current['phases']=[phase]
   with self.assertRaises(RuntimeError):validate_quiescence(current)
 def test_any_personal_or_inflight_authority_residue_is_refused(self):
  for name in EMPTY_TABLES:
   with self.subTest(table=name):
    current=state();current['counts'][name]=1
    with self.assertRaises(RuntimeError):validate_quiescence(current)

class LocalTargetSelectionTests(unittest.TestCase):
 def test_external_target_switch_is_refused_before_any_output_creation(self):
  for option in ['--dsn','--project','--backup','--container']:
   with self.subTest(option=option),tempfile.TemporaryDirectory() as temporary:
    output=Path(temporary)/'not-created'
    result=subprocess.run([sys.executable,str(ROOT/'scripts/rehearse-sprint18-recovery.py'),'--evidence-dir',str(output),option,'external.invalid'],capture_output=True,text=True,timeout=10)
    self.assertEqual(result.returncode,2);self.assertIn('unrecognized arguments',result.stderr);self.assertFalse(output.exists())
 def test_existing_evidence_is_never_overwritten(self):
  with tempfile.TemporaryDirectory() as temporary:
   output=Path(temporary);receipt=output/'result.json';receipt.write_text('previous immutable receipt')
   result=subprocess.run([sys.executable,str(ROOT/'scripts/rehearse-sprint18-recovery.py'),'--evidence-dir',str(output)],capture_output=True,text=True,timeout=10)
   self.assertEqual(result.returncode,2);self.assertEqual(receipt.read_text(),'previous immutable receipt');self.assertFalse((output/'private-diagnostics').exists())

if __name__=='__main__':unittest.main(verbosity=2)
