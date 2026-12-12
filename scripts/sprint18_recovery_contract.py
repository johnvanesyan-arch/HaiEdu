"""Offline normalization for a freshly owned Sprint18 restore only.

The runner first verifies byte-exact raw restoration. This module attests
trusted source identities before changing only machine-local bookkeeping.
It never recreates functions, changes guarded hashes or consumes credentials.
"""
from copy import deepcopy
import hashlib
from psycopg import sql
from psycopg.pq import TransactionStatus

RESET_TABLES=('private.ct_gate_registry','private.ct_footprint_transactions')
EMPTY_TABLES=('private.ct_footprint_permits','private.ct_footprint_mapping_links',
 'private.ct_learner_row_attestations','private.curriculum_transition_scopes',
 'private.student_erasure_scopes','private.teacher_task_privacy_scopes')

def require(condition,reason):
 if not condition:raise RuntimeError(reason)

def inspect(connection):
 require(connection.info.transaction_status==TransactionStatus.INTRANS,'restore_explicit_transaction_required')
 connection.execute('SET LOCAL search_path=pg_catalog')
 registry=[x[0] for x in connection.execute('SELECT to_jsonb(b) FROM private.curriculum_transition_entry_bindings b ORDER BY identity')]
 entries={}
 for row in registry:
  identity=row['identity']
  value=connection.execute('''SELECT p.oid,encode(sha256(convert_to(p.prosrc,'UTF8')),'hex'),
   encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex'),pg_get_userbyid(p.proowner),
   jsonb_build_object('owner',p.proowner,'securityDefiner',p.prosecdef,'volatility',p.provolatile,
   'parallel',p.proparallel,'strict',p.proisstrict,'leakproof',p.proleakproof,
   'arguments',pg_get_function_arguments(p.oid),'result',pg_get_function_result(p.oid),
   'returnsSet',p.proretset,'config',p.proconfig,'acl',p.proacl,'cost',p.procost,'rows',p.prorows)
   FROM pg_proc p WHERE p.oid=to_regprocedure(%s)''',[identity]).fetchone()
  require(value is not None,'restored_entry_identity_missing')
  entries[identity]={'oid':value[0],'sourceSha256':value[1],'definitionSha256':value[2],'owner':value[3],'metadata':value[4]}
 counts={name:connection.execute(sql.SQL('SELECT count(*) FROM {}').format(sql.Identifier(*name.split('.')))).fetchone()[0] for name in (*RESET_TABLES,*EMPTY_TABLES)}
 phases=[x[0] for x in connection.execute('SELECT DISTINCT phase FROM private.ct_footprint_transactions ORDER BY phase')]
 return {'registry':registry,'entries':entries,'counts':counts,'phases':phases}

def validate_quiescence(state):
 require(all(state['counts'][name]==0 for name in EMPTY_TABLES),'inflight_restore_authority_residue')
 require(all(phase=='sealed' for phase in state['phases']),'unsealed_restore_transaction')

def validate_attestation(source,target):
 require(len(source['registry'])==78 and len(source['entries'])==78,'source_entry_inventory_invalid')
 require(set(source.get('originalSpecHashes',{}))==set(source['entries']),'source_frozen_entry_specs_missing')
 require(source['registry']==target['registry'],'raw_restored_registry_drift')
 require(set(source['entries'])==set(target['entries']),'restored_entry_inventory_drift')
 for identity,old in source['entries'].items():
  new=target['entries'][identity]
  require({k:v for k,v in old.items() if k!='oid'}=={k:v for k,v in new.items() if k!='oid'},'restored_entry_definition_or_metadata_drift')
  require(old['owner']=='postgres' and new['owner']=='postgres','restored_entry_owner_drift')
  row=next(x for x in source['registry'] if x['identity']==identity)
  require(row['source_sha256']==source['originalSpecHashes'][identity],'source_original_entry_hash_drift')
  require(row['metadata']==old['metadata'],'source_registry_metadata_drift')
  require(row['guarded_sha256']==old['sourceSha256'] and row['function_oid']==str(old['oid']),'source_registry_function_binding_drift')
 validate_quiescence(source);validate_quiescence(target)

def normalize(connection,source):
 """Caller owns a transaction and has stopped all owned provider services."""
 before=inspect(connection);validate_attestation(source,before)
 changes=[]
 for row in before['registry']:
  identity=row['identity'];target_oid=before['entries'][identity]['oid']
  if row['function_oid']!=str(target_oid):
   changed=connection.execute('UPDATE private.curriculum_transition_entry_bindings SET function_oid=%s WHERE identity=%s AND function_oid=%s',
    [target_oid,identity,row['function_oid']]).rowcount
   require(changed==1,'restore_entry_rebind_raced')
   changes.append({'identity':identity,'oldOid':row['function_oid'],'newOid':target_oid})
 for table in RESET_TABLES:connection.execute(sql.SQL('DELETE FROM {}').format(sql.Identifier(*table.split('.'))))
 after=inspect(connection)
 expected=deepcopy(before['registry'])
 for row in expected:row['function_oid']=str(before['entries'][row['identity']]['oid'])
 require(after['registry']==expected and after['entries']==before['entries'],'restore_normalization_changed_protected_metadata')
 require(all(count==0 for count in after['counts'].values()) and after['phases']==[],'restore_authority_cache_not_empty')
 return {'entriesAttested':78,'functionOidsRebound':len(changes),'rebindings':changes,
  'clearedRows':{name:before['counts'][name] for name in RESET_TABLES},'otherAuthorityTablesAlreadyEmpty':list(EMPTY_TABLES),
  'onlyFunctionOidAndTwoNonpersonalJournalsChanged':True}


def stale_token_refused(status,body):
 """The pinned2024-01-01 Auth API uses a code/message error envelope."""
 return status in (401,403) and isinstance(body,dict) and set(body)=={'code','message'} and body['code']=='bad_jwt' and isinstance(body['message'],str)
