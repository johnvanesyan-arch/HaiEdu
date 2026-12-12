#!/usr/bin/env python3
"""Generate a guarded atomic LOCAL first-activation proposal. No DB/network."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

from pglast import parse_sql,parser
from pglast.ast import CreateFunctionStmt,DoStmt

ROOT=Path(__file__).resolve().parents[1]
FOLDER=ROOT/'supabase/proposals/curriculum-transition'
TEMPLATE=FOLDER/'first-activation.template.sql'
OUTPUT=FOLDER/'first-activation.sql'
TRANSITION='supabase/proposals/curriculum-transition/transition.sql'
PINS={TRANSITION:'eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2',
 'supabase/proposals/learning-help/empty-draft.sql':'b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7',
 'supabase/proposals/curriculum-transition/query-cost.sql':'a23b05c795fb68ba8faa87730ae5c3b2e829d89456e375d9f8088d257c45b019'}
MODULE=ROOT/'scripts/build-curriculum-query-cost.py'
spec=importlib.util.spec_from_file_location('unchanged_query_cost_generation_helpers',MODULE)
prior=importlib.util.module_from_spec(spec);spec.loader.exec_module(prior)


def digest(value):return hashlib.sha256(value.encode() if isinstance(value,str) else value).hexdigest()
def require(value,code):
 if not value:raise ValueError(code)
def literal(value):return "'"+value.replace("'","''")+"'"
def build():
 ledger=prior.source_ledger()
 for name,sha in PINS.items():require(digest((ROOT/name).read_bytes())==sha,'first_activation_prior_source_drift')
 ledger=list(dict(ledger+list(PINS.items())).items())
 text=TEMPLATE.read_text();specs=[]
 names={
  'private.curriculum_first_activation_normalize':('i',False,['search_path=""']),
  'private.curriculum_first_activation_history_present':('s',False,['search_path=""']),
  'private.curriculum_first_activation_observe':('v',False,['search_path=""','TimeZone=UTC','DateStyle=ISO, YMD']),
  'private.curriculum_first_activation_state':('v',False,['search_path=""','TimeZone=UTC','DateStyle=ISO, YMD']),
  'private.ct_first_activation_footprint_begin':('v',True,['search_path=""','TimeZone=UTC','DateStyle=ISO, YMD']),
  'public.service_curriculum_first_activation':('v',True,['search_path=""','TimeZone=UTC','DateStyle=ISO, YMD'])}
 statements=list(prior.functions(text));require(len(statements)==6 and {r[0] for r in statements}==set(names),'first_activation_definition_inventory')
 for name,signature,definition,body in statements:
  node=parse_sql(definition)[0].stmt;require(isinstance(node,CreateFunctionStmt) and not node.replace,'first_activation_new_definition_not_create')
  parser.parse_plpgsql_json(definition);vol,security,config=names[name]
  specs.append({'target':name+'('+signature+')','name':name.split('.')[1],'schema':name.split('.')[0],
   'types':signature.split(','),'argumentNames':[p.name for p in node.parameters],
   'returnType':'.'.join(x.sval for x in node.returnType.names),'volatility':vol,'securityDefiner':security,'configuration':config,
   'new':True,'definition':definition,'body':body,'patchedSha256':digest(body),'serviceRole':name.startswith('public.')})
 matches=[r for r in prior.functions((ROOT/TRANSITION).read_text()) if r[0]=='private.curriculum_transition_apply_state'];require(len(matches)==1,'first_activation_apply_state_missing')
 name,signature,definition,body=matches[0];anchor='BEGIN\n ct_facts:='
 require(body.count(anchor)==1,'first_activation_apply_state_anchor_drift')
 patched=body.replace(anchor,"BEGIN\n IF p_operation->>'direction'='first_activation' THEN RETURN private.curriculum_first_activation_state(p_operation); END IF;\n ct_facts:=",1)
 parser.parse_plpgsql_json(definition.replace(body,patched,1))
 specs.append({'target':name+'('+signature+')','name':name.split('.')[1],'schema':'private','types':['jsonb'],'argumentNames':['p_operation'],'returnType':'jsonb',
  'volatility':'v','securityDefiner':False,'configuration':['search_path=""'],'new':False,'originalSha256':digest(body),'patchedSha256':digest(patched),'body':patched,'serviceRole':False})
 # The live query helpers must be the qualified a23 versions, not merely files
 # whose hashes appear in a comment. These two guards never replace a body.
 for target in prior.TARGETS:
  signature=target['signature'];sha=target['patchedSha256'];name=target['name']
  specs.append({'target':name+'('+signature+')','name':name.split('.')[1],'schema':'private','types':signature.split(','),
   'argumentNames':target['argumentNames'],'returnType':'jsonb','volatility':'v','securityDefiner':False,'configuration':target['configuration'],
   'new':False,'originalSha256':sha,'patchedSha256':sha,'serviceRole':False,'prerequisiteOnly':True})
 installer=INSTALLER.replace('@@SPECS@@',literal(json.dumps(specs,separators=(',',':'),ensure_ascii=False)))
 header=['-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.',
  '-- Build/check: scripts/build-curriculum-first-activation.py --check',
  '-- Install after unchanged eac transition, b01 blank-draft and a23 query-cost proposals.',
  '-- Six additive helpers/RPC; only existing apply_state body gains a first_activation dispatch.',
  '-- No data/status/claim/role/entry-binding/trigger/table mutation during installation.']
 header += ['-- Source '+name+' sha256='+sha for name,sha in ledger]
 header += ['-- Template sha256='+digest(TEMPLATE.read_bytes()),'-- Generator sha256='+digest(Path(__file__).read_bytes())]
 result='\n'.join(header)+'\n\n'+installer;parsed=parse_sql(result)
 require(len(parsed)==1 and isinstance(parsed[0].stmt,DoStmt),'first_activation_installer_not_single_atomic_DO');parser.parse_plpgsql_json(result)
 return result


INSTALLER=r'''DO $install_first_activation$
DECLARE specs constant jsonb:=@@SPECS@@::jsonb; spec jsonb; stage text; proc pg_catalog.pg_proc%rowtype;
 identity oid; original_oid oid; actual jsonb; snapshots jsonb:='{}'; snapshot jsonb;
 source_sha text; expected_types oid[]; expected_names text[]; expected_config text[]; definition text; position integer;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'curriculum_first_activation_install_owner_required'; END IF;
 FOREACH stage IN ARRAY ARRAY['before','after'] LOOP
   FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
     identity:=to_regprocedure(spec->>'target');
     IF EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
       WHERE n.nspname=spec->>'schema' AND p.proname=spec->>'name' AND p.oid<>coalesce(identity,0))
     THEN RAISE EXCEPTION 'curriculum_first_activation_target_metadata_drift'; END IF;
     IF identity IS NULL THEN
       IF stage='before' AND(spec->>'new')::boolean THEN
         snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',NULL));CONTINUE;
       END IF;
       RAISE EXCEPTION 'curriculum_first_activation_target_missing';
     END IF;
     SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
     SELECT array_agg(to_regtype(value)::oid ORDER BY ordinal) INTO expected_types FROM jsonb_array_elements_text(spec->'types') WITH ORDINALITY x(value,ordinal);
     SELECT array_agg(value ORDER BY ordinal) INTO expected_names FROM jsonb_array_elements_text(spec->'argumentNames') WITH ORDINALITY x(value,ordinal);
     SELECT array_agg(value ORDER BY ordinal) INTO expected_config FROM jsonb_array_elements_text(spec->'configuration') WITH ORDINALITY x(value,ordinal);
     IF pg_get_userbyid(proc.proowner)<>'postgres' OR(SELECT lanname FROM pg_catalog.pg_language WHERE oid=proc.prolang)<>'plpgsql'
       OR proc.prokind<>'f' OR proc.proretset OR proc.prorettype<>to_regtype(spec->>'returnType')
       OR proc.prosecdef IS DISTINCT FROM(spec->>'securityDefiner')::boolean OR proc.provolatile::text<>spec->>'volatility'
       OR proc.proparallel<>'u' OR proc.proisstrict OR proc.proleakproof OR proc.provariadic<>0
       OR ARRAY(SELECT unnest(proc.proargtypes::oid[])) IS DISTINCT FROM expected_types OR proc.proargnames IS DISTINCT FROM expected_names
       OR proc.proargmodes IS NOT NULL OR proc.proallargtypes IS NOT NULL OR proc.pronargdefaults<>0 OR pg_get_expr(proc.proargdefaults,0) IS NOT NULL
       OR proc.prosupport<>0 OR proc.probin IS NOT NULL OR proc.prosqlbody IS NOT NULL OR proc.protrftypes IS NOT NULL
       OR proc.proconfig IS DISTINCT FROM expected_config OR proc.procost<>100 OR proc.prorows<>0 OR proc.proacl IS NULL
       OR(SELECT count(*) FROM aclexplode(proc.proacl))<>(CASE WHEN(spec->>'serviceRole')::boolean THEN 2 ELSE 1 END)
       OR EXISTS(SELECT 1 FROM aclexplode(proc.proacl) a WHERE a.grantor<>proc.proowner OR a.privilege_type<>'EXECUTE' OR a.is_grantable
          OR NOT(a.grantee=proc.proowner OR((spec->>'serviceRole')::boolean AND a.grantee='service_role'::regrole)))
     THEN RAISE EXCEPTION 'curriculum_first_activation_target_metadata_drift'; END IF;
     source_sha:=encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex');
     IF source_sha IS DISTINCT FROM spec->>'patchedSha256' AND NOT(stage='before' AND NOT(spec->>'new')::boolean AND source_sha=spec->>'originalSha256')
     THEN RAISE EXCEPTION 'curriculum_first_activation_target_source_drift'; END IF;
     actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
     IF stage='before' THEN snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',identity,'metadata',actual,'sourceSha256',source_sha));
     ELSE
       snapshot:=snapshots->(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF original_oid IS NOT NULL AND(identity<>original_oid OR actual IS DISTINCT FROM snapshot->'metadata')
       THEN RAISE EXCEPTION 'curriculum_first_activation_target_replace_changed_metadata'; END IF;
     END IF;
   END LOOP;
   IF stage='before' THEN
     FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
       snapshot:=snapshots->(spec->>'target');identity:=to_regprocedure(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF identity IS DISTINCT FROM original_oid THEN RAISE EXCEPTION 'curriculum_first_activation_target_oid_changed'; END IF;
       IF identity IS NULL THEN
         EXECUTE spec->>'definition';
         EXECUTE 'REVOKE ALL ON FUNCTION '||(spec->>'target')||' FROM PUBLIC,anon,authenticated,service_role';
         IF(spec->>'serviceRole')::boolean THEN EXECUTE 'GRANT EXECUTE ON FUNCTION '||(spec->>'target')||' TO service_role'; END IF;
       ELSIF snapshot->>'sourceSha256' IS DISTINCT FROM spec->>'patchedSha256' THEN
         SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
         actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
         IF actual IS DISTINCT FROM snapshot->'metadata' OR encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex') IS DISTINCT FROM snapshot->>'sourceSha256'
         THEN RAISE EXCEPTION 'curriculum_first_activation_target_source_drift'; END IF;
         definition:=pg_get_functiondef(identity);position:=strpos(definition,E'\nAS ');
         IF position=0 THEN RAISE EXCEPTION 'curriculum_first_activation_definition_shape'; END IF;
         EXECUTE left(definition,position-1)||E'\nAS '||quote_literal(spec->>'body')||';';
       END IF;
     END LOOP;
   END IF;
 END LOOP;
END;$install_first_activation$;
'''


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args();result=build()
 if args.check:require(OUTPUT.exists() and OUTPUT.read_text()==result,'first_activation_generated_output_stale')
 else:OUTPUT.write_text(result)
 print(('CHECK' if args.check else 'WROTE')+' '+str(OUTPUT.relative_to(ROOT)))


if __name__=='__main__':main()
