#!/usr/bin/env python3
"""Generate a guarded atomic LOCAL same-release promotion proposal. No DB/network."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

from pglast import parse_sql,parser
from pglast.ast import CreateFunctionStmt,DoStmt

ROOT=Path(__file__).resolve().parents[1]
FOLDER=ROOT/'supabase/proposals/curriculum-transition'
TEMPLATE=FOLDER/'promotion.template.sql'
OUTPUT=FOLDER/'promotion.sql'
TRANSITION='supabase/proposals/curriculum-transition/transition.sql'
FIRST_TEMPLATE='supabase/proposals/curriculum-transition/first-activation.template.sql'
PINS={TRANSITION:'eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2',
 'supabase/proposals/learning-help/empty-draft.sql':'b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7',
 'supabase/proposals/curriculum-transition/query-cost.sql':'a23b05c795fb68ba8faa87730ae5c3b2e829d89456e375d9f8088d257c45b019',
 'scripts/build-curriculum-first-activation.py':'7bf49c547e3439a9d2350a9548966234ecdbfccfdf561dd2ef58a444cc8e25ad',
 FIRST_TEMPLATE:'a8a744ee5aada8d18d741519380ad712d1123ef00348f1e7aa23f9050593c1b2',
 'supabase/proposals/curriculum-transition/first-activation.sql':'67af48c08e0d0a01f19a4a7dfee988253fa20ec2ec0a7345e42335555d4ebe95'}
MODULE=ROOT/'scripts/build-curriculum-query-cost.py'
spec=importlib.util.spec_from_file_location('unchanged_query_cost_generation_helpers',MODULE)
prior=importlib.util.module_from_spec(spec);spec.loader.exec_module(prior)


def digest(value):return hashlib.sha256(value.encode() if isinstance(value,str) else value).hexdigest()
def require(value,code):
 if not value:raise ValueError(code)
def literal(value):return "'"+value.replace("'","''")+"'"
def build():
 ledger=prior.source_ledger()
 for name,sha in PINS.items():require(digest((ROOT/name).read_bytes())==sha,'promotion_prior_source_drift')
 ledger=list(dict(ledger+list(PINS.items())).items())
 specs=[]
 def definition_spec(row,vol,security,config,new=True,prerequisite=False):
  name,signature,definition,body=row;node=parse_sql(definition)[0].stmt
  require(isinstance(node,CreateFunctionStmt),'promotion_definition_inventory');parser.parse_plpgsql_json(definition)
  return {'target':name+'('+signature+')','name':name.split('.')[1],'schema':name.split('.')[0],
   'types':signature.split(',') if signature else [],'argumentNames':[p.name for p in node.parameters] if node.parameters else [],
   'returnType':'.'.join(x.sval for x in node.returnType.names),'volatility':vol,'securityDefiner':security,'configuration':config,
   'new':new,'definition':definition,'body':body,'patchedSha256':digest(body),'originalSha256':digest(body),
   'serviceRole':name.startswith('public.'),'prerequisiteOnly':prerequisite}
 config=['search_path=""','TimeZone=UTC','DateStyle=ISO, YMD']
 names={
  'private.curriculum_promotion_normalize':('i',False,['search_path=""']),
  'private.curriculum_promotion_ready':('v',False,config),
  'private.curriculum_promotion_observe':('v',False,config),
  'private.curriculum_promotion_state':('v',False,config),
  'private.ct_promotion_footprint_begin':('v',True,config),
  'public.service_curriculum_promotion':('v',True,config)}
 statements=list(prior.functions(TEMPLATE.read_text()))
 require(len(statements)==6 and {r[0] for r in statements}==set(names),'promotion_definition_inventory')
 for row in statements:
  require(not parse_sql(row[2])[0].stmt.replace,'promotion_new_definition_not_create')
  specs.append(definition_spec(row,*names[row[0]]))
 originals={r[0]:r for r in prior.functions((ROOT/TRANSITION).read_text())}
 # Reconstruct the exact installed first-activation dispatch from frozen source;
 # all its six helpers are additionally attested below without replacement.
 apply=originals['private.curriculum_transition_apply_state'];anchor='BEGIN\n ct_facts:='
 require(apply[3].count(anchor)==1,'promotion_apply_state_anchor_drift')
 first_branch=" IF p_operation->>'direction'='first_activation' THEN RETURN private.curriculum_first_activation_state(p_operation); END IF;\n"
 first_body=apply[3].replace(anchor,'BEGIN\n'+first_branch+' ct_facts:=',1)
 patches=[
  ('private.guard_curriculum_transition_status',
   "   OR (NEW.id=permit.to_release_id AND OLD.status IN ('draft','retired') AND NEW.status=permit.to_status))",
   "   OR (NEW.id=permit.to_release_id AND OLD.status IN ('draft','retired') AND NEW.status=permit.to_status)\n   OR (permit.from_release_id=permit.to_release_id AND NEW.id=permit.to_release_id\n     AND permit.from_status='pilot' AND permit.to_status='production' AND OLD.status='pilot' AND NEW.status='production'))",True),
  ('private.ct_footprint_guard',
   "   IF NOT ((p_relation='public.curriculum_releases' AND p_op='UPDATE')",
   "   IF NOT ((p_relation='public.curriculum_releases' AND p_op='UPDATE')\n     OR (p_relation='public.assessment_blueprints' AND p_op='UPDATE'\n       AND marker.from_release_id=marker.to_release_id AND NOT marker.target_first_activation)",True),
  ('private.curriculum_transition_apply_state','BEGIN\n'+first_branch,
   "BEGIN\n IF p_operation->>'direction'='promotion' THEN RETURN private.curriculum_promotion_state(p_operation); END IF;\n"+first_branch,False)]
 for name,old,new,security in patches:
  row=originals[name];original_body=first_body if name.endswith('apply_state') else row[3]
  require(original_body.count(old)==1,'promotion_patch_anchor_drift')
  patched=original_body.replace(old,new,1);require(patched.replace(new,old,1)==original_body,'promotion_old_fallback_changed')
  definition=row[2].replace(row[3],patched,1);parser.parse_plpgsql_json(definition)
  entry=definition_spec((name,row[1],definition,patched),'v',security,['search_path=""'],new=False)
  entry['originalSha256']=digest(original_body);specs.append(entry)
 # Prerequisites are checked live before any new helper/patch is installed.
 first_names={
  'private.curriculum_first_activation_normalize':('i',False,['search_path=""']),
  'private.curriculum_first_activation_history_present':('s',False,['search_path=""']),
  'private.curriculum_first_activation_observe':('v',False,config),
  'private.curriculum_first_activation_state':('v',False,config),
  'private.ct_first_activation_footprint_begin':('v',True,config),
  'public.service_curriculum_first_activation':('v',True,config)}
 first_rows=list(prior.functions((ROOT/FIRST_TEMPLATE).read_text()))
 require(len(first_rows)==6 and {r[0] for r in first_rows}==set(first_names),'promotion_first_prerequisite_inventory')
 for row in first_rows:specs.append(definition_spec(row,*first_names[row[0]],new=False,prerequisite=True))
 for target in prior.TARGETS:
  name=target['name'];signature=target['signature'];sha=target['patchedSha256']
  specs.append({'target':name+'('+signature+')','name':name.split('.')[1],'schema':'private','types':signature.split(','),
   'argumentNames':target['argumentNames'],'returnType':'jsonb','volatility':'v','securityDefiner':False,'configuration':target['configuration'],
   'new':False,'originalSha256':sha,'patchedSha256':sha,'serviceRole':False,'prerequisiteOnly':True})
 require(len(specs)==17,'promotion_target_inventory')
 installer=INSTALLER.replace('@@SPECS@@',literal(json.dumps(specs,separators=(',',':'),ensure_ascii=False)))
 header=['-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.',
  '-- Build/check: scripts/build-curriculum-promotion.py --check',
  '-- Install after unchanged eac + b01 + a23 + 67af first-activation proposals.',
  '-- Six additive helpers/RPC; only lifecycle guard, footprint guard and apply_state bodies change.',
  '-- Atomic existing pilot blueprint status + same release promotion; external SME gate is mandatory.',
  '-- No business data, role, entry binding, trigger or table mutation during installation.']
 header += ['-- Source '+name+' sha256='+sha for name,sha in ledger]
 header += ['-- Template sha256='+digest(TEMPLATE.read_bytes()),'-- Generator sha256='+digest(Path(__file__).read_bytes())]
 result='\n'.join(header)+'\n\n'+installer;parsed=parse_sql(result)
 require(len(parsed)==1 and isinstance(parsed[0].stmt,DoStmt),'promotion_installer_not_single_atomic_DO');parser.parse_plpgsql_json(result)
 return result


INSTALLER=r'''DO $install_promotion$
DECLARE specs constant jsonb:=@@SPECS@@::jsonb; spec jsonb; stage text; proc pg_catalog.pg_proc%rowtype;
 identity oid; original_oid oid; actual jsonb; snapshots jsonb:='{}'; snapshot jsonb;
 source_sha text; expected_types oid[]; expected_names text[]; expected_config text[]; definition text; position integer;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'curriculum_promotion_install_owner_required'; END IF;
 FOREACH stage IN ARRAY ARRAY['before','after'] LOOP
   FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
     identity:=to_regprocedure(spec->>'target');
     IF EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
       WHERE n.nspname=spec->>'schema' AND p.proname=spec->>'name' AND p.oid<>coalesce(identity,0))
     THEN RAISE EXCEPTION 'curriculum_promotion_target_metadata_drift'; END IF;
     IF identity IS NULL THEN
       IF stage='before' AND(spec->>'new')::boolean THEN
         snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',NULL));CONTINUE;
       END IF;
       RAISE EXCEPTION 'curriculum_promotion_target_missing';
     END IF;
     SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
     SELECT coalesce(array_agg(to_regtype(value)::oid ORDER BY ordinal),ARRAY[]::oid[]) INTO expected_types FROM jsonb_array_elements_text(spec->'types') WITH ORDINALITY x(value,ordinal);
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
     THEN RAISE EXCEPTION 'curriculum_promotion_target_metadata_drift'; END IF;
     source_sha:=encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex');
     IF source_sha IS DISTINCT FROM spec->>'patchedSha256' AND NOT(stage='before' AND NOT(spec->>'new')::boolean AND source_sha=spec->>'originalSha256')
     THEN RAISE EXCEPTION 'curriculum_promotion_target_source_drift'; END IF;
     actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
     IF stage='before' THEN snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',identity,'metadata',actual,'sourceSha256',source_sha));
     ELSE
       snapshot:=snapshots->(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF original_oid IS NOT NULL AND(identity<>original_oid OR actual IS DISTINCT FROM snapshot->'metadata')
       THEN RAISE EXCEPTION 'curriculum_promotion_target_replace_changed_metadata'; END IF;
     END IF;
   END LOOP;
   IF stage='before' THEN
     FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
       snapshot:=snapshots->(spec->>'target');identity:=to_regprocedure(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF identity IS DISTINCT FROM original_oid THEN RAISE EXCEPTION 'curriculum_promotion_target_oid_changed'; END IF;
       IF identity IS NULL THEN
         EXECUTE spec->>'definition';
         EXECUTE 'REVOKE ALL ON FUNCTION '||(spec->>'target')||' FROM PUBLIC,anon,authenticated,service_role';
         IF(spec->>'serviceRole')::boolean THEN EXECUTE 'GRANT EXECUTE ON FUNCTION '||(spec->>'target')||' TO service_role'; END IF;
       ELSIF snapshot->>'sourceSha256' IS DISTINCT FROM spec->>'patchedSha256' THEN
         SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
         actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
         IF actual IS DISTINCT FROM snapshot->'metadata' OR encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex') IS DISTINCT FROM snapshot->>'sourceSha256'
         THEN RAISE EXCEPTION 'curriculum_promotion_target_source_drift'; END IF;
         definition:=pg_get_functiondef(identity);position:=strpos(definition,E'\nAS ');
         IF position=0 THEN RAISE EXCEPTION 'curriculum_promotion_definition_shape'; END IF;
         EXECUTE left(definition,position-1)||E'\nAS '||quote_literal(spec->>'body')||';';
       END IF;
     END LOOP;
   END IF;
 END LOOP;
END;$install_promotion$;
'''

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args();result=build()
 if args.check:require(OUTPUT.exists() and OUTPUT.read_text()==result,'promotion_generated_output_stale')
 else:OUTPUT.write_text(result)
 print(('CHECK' if args.check else 'WROTE')+' '+str(OUTPUT.relative_to(ROOT)))


if __name__=='__main__':main()
