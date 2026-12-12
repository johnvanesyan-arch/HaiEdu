#!/usr/bin/env python3
"""Read-only component/query diagnosis inside the frozen owned capacity fixture.

The root operator alone writes control.json. Candidate files are separately
hashed, tested on the same dataset/backend, then restored. This is diagnostic
evidence, not another functional-suite, durable-COMMIT or capacity acceptance.
No DSN, existing container, shell command or settings-tuning input is accepted.
"""
import argparse
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import sys
import time
import traceback

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt, SelectStmt
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
SELF='tests/curriculum-transition-query-profile.py'
CAPACITY='tests/curriculum-transition-scoped-capacity.py'
CAPACITY_SHA='df9613d386fbb09a4380392f7e5c54ec226a7a0ea0c9dcf7f20473efc7c593b5'
BASELINE=Path('/workspace/work/sprint-18/query-profile/evidence/baseline-manifest.json')
BASELINE_SHA='3f317dcf90534f3946d0312df40d9ea6a6d8ad18957bdf0b47113a33cb5ea1ac'
spec=importlib.util.spec_from_file_location('frozen_scoped_capacity_profile_prefix',ROOT/CAPACITY)
cap=importlib.util.module_from_spec(spec);spec.loader.exec_module(cap)
core,require,g,q=cap.core,cap.require,cap.g,cap.q
PREVIEW='supabase/proposals/curriculum-transition/preview.sql'
OBSERVE='supabase/proposals/curriculum-transition/observe.sql'
ALLOWED={'private.curriculum_transition_observe':'(jsonb)','private.curriculum_transition_preview_state':'(jsonb,jsonb)'}
FILES=tuple(dict.fromkeys((*cap.FILES,SELF)))


class ProfileComplete(Exception):
 """Deliberate frozen-fixture control exit after the diagnostic phase."""


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def ms(at):return round((time.perf_counter()-at)*1000,3)
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,default=str).encode()).hexdigest()
def function_header(node):
 value=deepcopy(node);value.options=tuple(option for option in value.options if option.defname!='as')
 return RawStream()(value)
def context_source():
 text=(ROOT/PREVIEW).read_text();begin=text.index(' WITH\n scope AS');end=text.index(' INTO ct_context;',begin)
 return text[begin:end].strip()
def observe_cache_sources():
 text=(ROOT/OBSERVE).read_text();queries={};at=0
 for name in ('obs_scoped_sessions','obs_scoped_orphans'):
  begin=text.index(' WITH obs_candidates AS MATERIALIZED (',at);end=text.index(';',begin);value=text[begin:end].strip()
  require(value.count('INTO '+name)==1,'profile_cache_extraction_drift')
  queries[name]=re.sub(r'\s+INTO '+name+r'\b','',value);at=end+1
 return queries
def relation_sources():
 text=(ROOT/PREVIEW).read_text();block=text.split('ct_predicate:=CASE ct_relation',1)[1].split('ELSE NULL END;',1)[0]
 predicates=re.findall(r"WHEN '([^']+)' THEN \$predicate\$(.*?)\$predicate\$",block,re.S)
 require(len(predicates)==97 and len(dict(predicates))==97,'profile_fixed97_predicate_extraction_drift')
 projection_block=text.split('ct_projection:=CASE ct_relation',1)[1].split(' END;',1)[0]
 projections={name:value.replace("''", "'") for name,value in re.findall(r"WHEN '([^']+)' THEN '((?:[^']|'')*)'",projection_block)}
 fallback=re.search(r"ELSE '((?:[^']|'')*)'",projection_block);require(fallback is not None,'profile_projection_extraction_drift')
 template=re.search(r"EXECUTE format\('((?:[^']|'')*)',",text).group(1).replace("''", "'")
 require(template=='SELECT coalesce(jsonb_agg(%s ORDER BY (%s)::text COLLATE "C"),\'[]\'::jsonb),count(*) FROM %I.%I ct_row WHERE %s','profile_dynamic_query_template_drift')
 result={}
 for relation,predicate in predicates:
  projection=projections.get(relation,fallback.group(1).replace("''", "'"))
  schema,table=relation.split('.')
  result[relation]=f'''SELECT coalesce(jsonb_agg({projection} ORDER BY ({projection})::text COLLATE "C"),'[]'::jsonb),count(*) FROM "{schema}"."{table}" ct_row WHERE {predicate}'''
 return result
def concrete(c,text,operation,observation,context=None):
 replacements={'p_operation':sql.Literal(Jsonb(operation)).as_string(c),'p_observation':sql.Literal(Jsonb(observation)).as_string(c)}
 if context is not None:replacements['p_context']=sql.Literal(Jsonb(context)).as_string(c)
 for name,value in replacements.items():text=re.sub(r'\b'+name+r'\b',lambda _m:value,text)
 return text
def read(c,query,params=()):
 at=time.perf_counter()
 with c.transaction():
  c.execute('SET LOCAL TRANSACTION READ ONLY');c.execute("SET LOCAL statement_timeout='15s'")
  c.execute("SELECT set_config('TimeZone','UTC',true),set_config('DateStyle','ISO, YMD',true)")
  value=c.execute(query,params,prepare=False).fetchone()
 return value,ms(at)
def plan_summary(plan):
 root=plan.get('Plan',{})
 return {'executionMs':plan.get('Execution Time'),'planningMs':plan.get('Planning Time'),'jit':plan.get('JIT'),
  'rootNode':root.get('Node Type'),'estimatedRootRows':root.get('Plan Rows'),'actualRootRows':root.get('Actual Rows'),'actualLoops':root.get('Actual Loops'),'totalEstimatedCost':root.get('Total Cost'),
  'sharedHitBlocks':root.get('Shared Hit Blocks',0),'sharedReadBlocks':root.get('Shared Read Blocks',0),'tempReadBlocks':root.get('Temp Read Blocks',0),'tempWrittenBlocks':root.get('Temp Written Blocks',0)}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--tier',choices=tuple(cap.TIERS),required=True);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();candidates=out/'candidates';candidates.mkdir()
 proof={'schemaVersion':1,'passed':False,'diagnosticComplete':False,'qualificationComplete':False,'tier':args.tier,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'baselineManifestSha256':BASELINE_SHA,
  'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','commands':[],
  'scope':'Same frozen native capacity setup and fixed2-context cohort. Read-only components and exact extracted SELECT plans; no traffic, new learner modes, durable-COMMIT timing or production acceptance.',
  'fixtureControlFlow':'Intercept only first quiet-ready call in-memory, after ordinary native setup/retained mapping warmup and before capacity timing groups. ProfileComplete is an intentional prefix exit; its nested receipt is not a functional failure or pass.',
  'candidateControl':'Root alone writes control.json atomically. New candidate files have per-command hashes; no claim that proposals created after discovery were frozen at setup.',
  'profilingSettings':'READ ONLY plus15s statement timeout and transaction-local UTC/ISO,YMD formatting parity with the canonical function; one optional nested-plan capture uses owner LOAD and transaction-local auto_explain logging only. No JIT/work_mem/plan-mode/index/statistics/global/persistent settings changed.',
  'directClientTimingBoundary':'Includes read-only transaction/formatting setup, round trips and result decoding. Server planning/execution fields are separately retained by EXPLAIN.',
  'planLimits':'Top-level function EXPLAIN is inclusive only. Extracted concrete SELECT plans are diagnostics; cached PL function planning can differ. Parent/child times must not be added.',
  'commandLimits':{'idleSeconds':1800,'hardLifetimeSeconds':7200,'sqlStatementSeconds':15}}
 state={};original_ready=cap.ready
 def save():(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 def explain(c,label,query,params=(),*,timing=False):
  at=time.perf_counter()
  with c.transaction():
   c.execute('SET LOCAL TRANSACTION READ ONLY');c.execute("SET LOCAL statement_timeout='15s'")
   c.execute("SELECT set_config('TimeZone','UTC',true),set_config('DateStyle','ISO, YMD',true)")
   value=c.execute('EXPLAIN (ANALYZE TRUE,BUFFERS TRUE,VERBOSE TRUE,TIMING '+('TRUE' if timing else 'FALSE')+',FORMAT JSON) '+query,params,prepare=False).fetchone()[0][0]
  path=private/(label+'.json');path.write_text(json.dumps(value,indent=2,default=str)+'\n')
  return {**plan_summary(value),'clientWallMs':ms(at),'privatePlanArtifact':str(path.relative_to(out)),'querySha256':hashlib.sha256(query.encode()).hexdigest()}
 def components(c,operation,observation,label):
  result={};calls={
   'observe':('SELECT private.curriculum_transition_observe(%s::jsonb)',[Jsonb(operation)]),
   'previewStateWithPrecomputedObservation':('SELECT private.curriculum_transition_preview_state(%s::jsonb,%s::jsonb)',[Jsonb(operation),Jsonb(observation)]),
   'applyStateObserveAndManifest':('SELECT private.curriculum_transition_apply_state(%s::jsonb)',[Jsonb(operation)])}
  for name,(query,params) in calls.items():
   samples=[];outputs=[]
   for _ in range(3):value,elapsed=read(c,query,params);samples.append(elapsed);outputs.append(digest(value[0]))
   require(len(set(outputs))==1,'profile_component_changed_between_repeats')
   result[name]={'directReadOnlyClientWall':cap.stats(samples),'completeOutputSha256':outputs[0],'inclusiveFunctionPlan':explain(c,label+'-'+name,query,params)}
  return result
 def nested_preview(c,database,stack,admin,common):
  """One separately labelled, perturbed actual nested RPC; logs stay private."""
  started=datetime.now(timezone.utc).isoformat();result={'attempted':True,'sessionLocalOnly':True,'timingSample':False}
  try:
   with c.transaction():
    c.execute('SET LOCAL TRANSACTION READ ONLY');c.execute("SET LOCAL statement_timeout='15s'");c.execute("LOAD 'auto_explain'")
    settings={'log_min_duration':'0','log_nested_statements':'on','log_analyze':'on','log_buffers':'on','log_timing':'off','log_format':'json','log_parameter_max_length':'0'}
    previous={name:c.execute('SELECT current_setting(%s,true)',['auto_explain.'+name]).fetchone()[0] for name in settings}
    require(all(value is not None for value in previous.values()),'profile_auto_explain_required_setting_missing')
    for name,value in settings.items():c.execute('SELECT set_config(%s,%s,true)',['auto_explain.'+name,value])
    actual=core.service_in_transaction(c,admin,'preview',common);core.require_ready(actual)
   restored={name:c.execute('SELECT current_setting(%s,true)',['auto_explain.'+name]).fetchone()[0] for name in settings}
   require(restored==previous,'profile_auto_explain_setting_not_restored')
   result.update(actualFullPreviewRPCCompleted=True,loggingSettingsRestored=True,parameterLoggingDisabled=True)
  except Exception as failed:
   result.update(actualFullPreviewRPCCompleted=False,failureType=type(failed).__name__,failureSqlstate=getattr(failed,'sqlstate',None));(private/'nested-preview-failure.txt').write_text(traceback.format_exc())
  logs=stack['docker']('logs','--since',started,stack['container'],check=False,return_result=True)
  text=(logs.stdout or '')+'\n'+(logs.stderr or '');path=private/'nested-preview.private.log';path.write_text(text)
  result.update(privateLogArtifact=str(path.relative_to(out)),logSha256=hashlib.sha256(text.encode()).hexdigest(),logBytes=len(text.encode()),nestedPlanMarkers=text.count('"Query Text"'),
   interpretation='Nested durations are inclusive. Do not sum parents and children or mix this perturbed call into unlogged timing samples; raw query/data logs stay private.')
  return result
 def discovery(database,base,stack,admin,common,**_kwargs):
  cap.ready=original_ready;state.update(stack=stack,complete=False)
  with database.connect() as c:
   c.execute('SET search_path=pg_catalog');proof['backendPid']=c.execute('SELECT pg_backend_pid()').fetchone()[0]
   proof['dataset']=cap.capacity.metrics(database);proof['machine']=cap.capacity.machine(database)
   proof['toolAvailability']={'explainAnalyzeBuffersJson':True,'availableOptionalExtensions':[list(row) for row in c.execute("SELECT name,installed_version FROM pg_available_extensions WHERE name IN('pg_stat_statements','auto_explain') ORDER BY name")],
    'sharedPreloadLibraries':c.execute("SELECT current_setting('shared_preload_libraries')").fetchone()[0],'optionalProfilingExtensionsEnabledOrReconfigured':False}
   metadata={name:g.entry_metadata(c,name+signature) for name,signature in ALLOWED.items()};definitions={name:c.execute('SELECT pg_get_functiondef(%s::regprocedure)',[name+signature]).fetchone()[0] for name,signature in ALLOWED.items()}
   catalogue=cap.s.catalogue(database);application=cap.h.protected(database)
   operation=c.execute("SELECT private.curriculum_transition_normalize('preview',%s::jsonb)",[Jsonb(common)]).fetchone()[0]
   observation=read(c,'SELECT private.curriculum_transition_observe(%s::jsonb)',[Jsonb(operation)])[0][0]
   facts=read(c,'SELECT private.curriculum_transition_preview_state(%s::jsonb,%s::jsonb)',[Jsonb(operation),Jsonb(observation)])[0][0]
   apply_facts=read(c,'SELECT private.curriculum_transition_apply_state(%s::jsonb)',[Jsonb(operation)])[0][0]
   http,http_ms=original_ready(database,base,stack,admin,common,label='profile-http-control');require(http['stateSha256']==facts['sha256'],'profile_HTTP_reference_token_differs')
   for name,value in (('operation',operation),('observation',observation),('state',facts),('apply-state',apply_facts),('http-preview',http)):(private/(name+'.json')).write_text(json.dumps(value,indent=2,default=str)+'\n')
   proof['reference']={'completeObservationSha256':digest(observation),'completeStateSha256':digest(facts),'completeApplyStateSha256':digest(apply_facts),'HTTPPreviewMs':http_ms,'HTTPAndDirectTokenExact':True,'scopeCounts':observation['counts']}
   proof['components']=components(c,operation,observation,'original')
   context_query=concrete(c,context_source(),operation,observation);context=read(c,context_query)[0][0]
   (private/'context.json').write_text(json.dumps(context,indent=2,default=str)+'\n');(private/'context.sql').write_text(context_query+';\n')
   proof['context']={'completeClosureSha256':digest(context),'arrayCounts':{k:len(v) for k,v in context.items() if isinstance(v,list)},'plan':explain(c,'original-context',context_query),
    'timedDiagnosticPlan':explain(c,'original-context-timing-on',context_query,timing=True),'timedPlanScope':'One separately perturbed TIMING TRUE plan retains any JIT compilation timings; not pooled into unlogged component samples.'}
   proof['observeCandidateCaches']={}
   for name,query in observe_cache_sources().items():
    query=concrete(c,query,operation,observation);value=read(c,query)[0][0]
    proof['observeCandidateCaches'][name]={'candidateIds':len(value),'completeResultSha256':digest(value),'plan':explain(c,'original-'+name,query)}
   proof['relationPlans']={}
   context_literal=sql.Literal(Jsonb(context)).as_string(c)
   for relation,query in relation_sources().items():
    query=query.replace('$1',context_literal);value=read(c,query)[0]
    proof['relationPlans'][relation]={'rows':value[1],'completeRowsSha256':digest(value[0]),'plan':explain(c,'relation-'+relation.replace('.','-'),query)}
   proof['actualNestedPreview']=nested_preview(c,database,stack,admin,common)
   require(cap.h.protected(database)==application and cap.s.catalogue(database)==catalogue,'profile_discovery_changed_application_or_catalogue')
   proof['discoveryComplete']=True;save();print('PROFILE_READY '+str(out),flush=True)
   deadline=time.monotonic()+1800;hard_deadline=time.monotonic()+7200;seen=set()
   try:
    while time.monotonic()<min(deadline,hard_deadline):
     command=out/'control.json'
     if not command.exists():time.sleep(.2);continue
     message=json.loads(command.read_text());command.unlink();identity=message.get('id','');require(re.fullmatch('[a-z0-9_-]{1,60}',identity) and identity not in seen,'profile_command_id_invalid_or_reused');seen.add(identity);deadline=time.monotonic()+1800
     action=message.get('action');item={'id':identity,'action':action,'passed':False};proof['commands'].append(item)
     if action in ('finish','heartbeat'):
      item['passed']=True;save();print('PROFILE_COMMAND '+identity+' PASS',flush=True)
      if action=='finish':break
      continue
     try:
      path=Path(message['path']).resolve();require(path.is_relative_to(candidates) and path.is_file(),'profile_candidate_path_refused');body=path.read_text();candidate_sha=hashlib.sha256(body.encode()).hexdigest();require(message.get('sha256')==candidate_sha,'profile_candidate_command_hash_mismatch');item['candidateSha256']=candidate_sha;item['candidatePath']=str(path.relative_to(out))
      archived=out/'sources'/candidate_sha
      if not archived.exists():archived.write_text(body)
      item['candidateSourceArchive']=str(archived.relative_to(out))
      tree=parse_sql(body);require(len(tree)==1,'profile_candidate_must_be_one_statement')
      if action=='context_query':
       require(isinstance(tree[0].stmt,SelectStmt),'profile_context_candidate_not_select')
       query=concrete(c,body,operation,observation,context);value=read(c,query)[0][0];item['completeClosureExact']=value==context;item['plan']=explain(c,identity+'-context',query);item['passed']=item['completeClosureExact']
      elif action=='function_variant':
       node=tree[0].stmt;require(isinstance(node,CreateFunctionStmt) and node.replace is True,'profile_variant_not_single_replace_function');name='.'.join(x.sval for x in node.funcname);require(name in ALLOWED,'profile_variant_function_refused')
       require(function_header(node)==function_header(parse_sql(definitions[name])[0].stmt),'profile_variant_signature_returns_options_drift_before_DDL')
       item['oldBefore']=components(c,operation,observation,identity+'-old-before')
       with c.transaction():c.execute("SET LOCAL statement_timeout='15s'");c.execute(body)
       changed=g.entry_metadata(c,name+ALLOWED[name]);require(changed['oid']==metadata[name]['oid'] and changed['metadata']==metadata[name]['metadata'],'profile_variant_changed_ABI_owner_ACL_settings')
       new_observation=read(c,'SELECT private.curriculum_transition_observe(%s::jsonb)',[Jsonb(operation)])[0][0]
       new_facts=read(c,'SELECT private.curriculum_transition_preview_state(%s::jsonb,%s::jsonb)',[Jsonb(operation),Jsonb(new_observation)])[0][0]
       new_apply=read(c,'SELECT private.curriculum_transition_apply_state(%s::jsonb)',[Jsonb(operation)])[0][0]
       new_http,new_http_ms=original_ready(database,base,stack,admin,common,label='profile-variant-http')
       item.update(completeObservationExact=new_observation==observation,completeStateExact=new_facts==facts,completeApplyStateExact=new_apply==apply_facts,completeHTTPPreviewExact=new_http==http,HTTPPreviewMs=new_http_ms)
       require(all(item[key] for key in ('completeObservationExact','completeStateExact','completeApplyStateExact','completeHTTPPreviewExact')),'profile_variant_reference_output_changed')
       item['new']=components(c,operation,new_observation,identity+'-new');item['passed']=True
      else:raise ValueError('profile_command_action_refused')
     except Exception as failed:
      item['failureType']=type(failed).__name__;item['failureSqlstate']=getattr(failed,'sqlstate',None);(private/(identity+'-failure.txt')).write_text(traceback.format_exc())
     finally:
      with c.transaction():
       c.execute("SET LOCAL statement_timeout='15s'")
       for definition in definitions.values():c.execute(definition)
      require({name:g.entry_metadata(c,name+signature) for name,signature in ALLOWED.items()}==metadata,'profile_original_function_not_restored')
      require(cap.s.catalogue(database)==catalogue and cap.h.protected(database)==application,'profile_variant_restore_not_exact')
      if action=='function_variant':item['restoredOldAfter']=components(c,operation,observation,identity+'-restored-old-after')
      save();print('PROFILE_COMMAND '+identity+' '+str(item['passed']),flush=True)
    else:proof['commandWaitExpired']=True
   finally:
    with c.transaction():
     c.execute("SET LOCAL statement_timeout='15s'")
     for definition in definitions.values():c.execute(definition)
    require(cap.s.catalogue(database)==catalogue and cap.h.protected(database)==application,'profile_final_original_catalogue_or_rows_not_restored')
    with c.transaction():c.execute('SELECT private.ct_gate_global(true)');c.execute('DELETE FROM auth.sessions');require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'profile_owned_auth_cleanup_failed')
   proof['catalogueAndApplicationRestored']=True;proof['allOwnedFixtureAuthSessionsRemoved']=True;state['complete']=True
  raise ProfileComplete()
 try:
  require(hashlib.sha256((ROOT/CAPACITY).read_bytes()).hexdigest()==CAPACITY_SHA,'profile_frozen_capacity_driver_changed');require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'profile_baseline_changed');cap.reused();g.archive_sources(out,proof['runnerSources'])
  cap.ready=discovery;previous_argv=sys.argv;sys.argv=[str(ROOT/CAPACITY),'--tier',args.tier,'--evidence-dir',str(out/'fixture-prefix')]
  try:
   try:cap.main()
   except SystemExit:pass
  finally:sys.argv=previous_argv;cap.ready=original_ready
  nested=json.loads((out/'fixture-prefix/result.json').read_text());require(state.get('complete') and nested.get('failureType')=='ProfileComplete' and nested.get('ownedCleanupVerified'),'profile_unexpected_fixture_failure_or_cleanup')
  proof['fixturePrefixReceiptSha256']=hashlib.sha256((out/'fixture-prefix/result.json').read_bytes()).hexdigest();proof['functionSources']=nested['functionSources'];proof['componentImages']=nested['componentImages'];proof['ownedResourceIdentity']=nested['ownedResourceIdentity']
  stack=state['stack'];require(not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id),'profile_owned_container_survived');require(stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1,'profile_owned_network_survived')
  require(proof['runnerSources']==hashes(),'profile_frozen_input_changed_during_execution');require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==value for name,value in proof['functionSources']['inputs'].items()),'profile_edge_input_changed_during_execution')
  proof.update(passed=True,diagnosticComplete=True,ownedCleanupVerified=True,originalFrozenExecutionInputsExactAtFinalReadback=True);print('PROFILE_COMPLETE owned diagnostics and cleanup verified',flush=True)
 except Exception as failed:
  proof['failureType']=type(failed).__name__;proof['failureSqlstate']=getattr(failed,'sqlstate',None);(private/'failure.txt').write_text(traceback.format_exc())
  if 'stack' in state:
   stack=state['stack'];proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  print('FAIL owned query profiler; private diagnosis retained',flush=True)
 finally:proof['finishedAt']=datetime.now(timezone.utc).isoformat();save()
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
