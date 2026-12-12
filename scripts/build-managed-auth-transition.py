#!/usr/bin/env python3
"""Derive a local managed-Auth profile without changing the qualified inputs.

No database, network, migration registration or deployment access. The caller
owns the installation transaction. This is a fresh-install replacement for the
original transition input, never a patch to an installed legacy profile.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SELF = 'scripts/build-managed-auth-transition.py'
FOLDER = 'supabase/proposals/curriculum-transition/'
OUTPUT = FOLDER + 'managed-auth-transition.sql'
MANIFEST = FOLDER + 'managed-auth-transition.manifest.json'
TRANSITION = FOLDER + 'transition.sql'
COORDINATION = FOLDER + 'coordination.sql'
PROFILE = 'haiedu-curriculum-transition-managed-auth-origin-v1'
PINS = {
    'supabase/proposals/baseline-compatibility/schema.sql': 'eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7',
    'supabase/proposals/baseline-compatibility/consumers.sql': '49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280',
    'supabase/proposals/baseline-compatibility/erasure.sql': 'c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b',
    'supabase/proposals/student-history/history.sql': '3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f',
    'supabase/proposals/curriculum-work/work.sql': 'ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067',
    'supabase/proposals/curriculum-work/serialization.sql': '9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2',
    TRANSITION: 'eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2',
    'supabase/proposals/curriculum-transition/erasure.sql': '9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957',
    'supabase/proposals/learning-help/empty-draft.sql': 'b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7',
    'supabase/proposals/curriculum-transition/query-cost.sql': 'a23b05c795fb68ba8faa87730ae5c3b2e829d89456e375d9f8088d257c45b019',
    'supabase/proposals/curriculum-transition/first-activation.sql': '67af48c08e0d0a01f19a4a7dfee988253fa20ec2ec0a7345e42335555d4ebe95',
    'supabase/proposals/curriculum-transition/promotion.sql': 'eb1be16fd25a24e0b558a8df5ba2e3452773f314146997e51265188f78613a2e',
    COORDINATION: 'ab0ae89187ce8a884cf92f1723d5d00c62fc6298a98e18ad8b09c1b54d6d7f79',
}
AUTH = ('auth.sessions', 'auth.users')
TRIGGERS = {
    '000000_ct_gate_statement': 62,
    '000000_ct_gate_before': 31,
    'zzzzzz_ct_gate_after': 29,
}

PREFLIGHT = """DO $managed_auth_preflight$
DECLARE relation_name text; relation_oid oid; relation_owner text;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY['auth.sessions','auth.users'] LOOP
  SELECT c.oid,r.rolname INTO relation_oid,relation_owner
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_catalog.pg_roles r ON r.oid=c.relowner
  WHERE n.nspname=pg_catalog.split_part(relation_name,'.',1)
    AND c.relname=pg_catalog.split_part(relation_name,'.',2) AND c.relkind='r';
  IF relation_oid IS NULL THEN
   RAISE EXCEPTION 'managed_auth_transition_auth_relation_unavailable';
  END IF;
  IF relation_owner IS DISTINCT FROM 'supabase_auth_admin' THEN
   RAISE EXCEPTION 'managed_auth_transition_auth_owner_drift';
  END IF;
  IF NOT pg_catalog.has_table_privilege(current_user,relation_oid,'TRIGGER') THEN
   RAISE EXCEPTION 'managed_auth_transition_auth_trigger_privilege_required';
  END IF;
  -- First install only. Never replace/drop/reconfigure an existing Auth guard.
  IF EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=relation_oid
    AND t.tgname IN('000000_ct_gate_statement','000000_ct_gate_before','zzzzzz_ct_gate_after')) THEN
   RAISE EXCEPTION 'managed_auth_transition_existing_auth_guard';
  END IF;
 END LOOP;
END;$managed_auth_preflight$;
"""

MODE_ASSERTION = """   IF (SELECT count(*) FROM pg_catalog.pg_trigger t WHERE t.tgrelid=ct_oid
     AND NOT t.tgisinternal
     AND t.tgenabled=CASE WHEN ct_relation IN('auth.sessions','auth.users') THEN 'O'::"char" ELSE 'A'::"char" END
     AND ((t.tgname='000000_ct_gate_statement' AND t.tgtype=62)
       OR (t.tgname='000000_ct_gate_before' AND t.tgtype=31)
       OR (t.tgname='zzzzzz_ct_gate_after' AND t.tgtype=29)))<>3
   THEN RAISE EXCEPTION 'managed_auth_transition_guard_profile_drift'; END IF;
"""


def digest(value: bytes | str) -> str:
    return hashlib.sha256(value.encode('utf8') if isinstance(value, str) else value).hexdigest()


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def function_sources(source: str) -> list[dict]:
    """Fingerprint unchanged source declarations, retaining exact body bytes."""
    found = []
    pattern = r'(?im)^CREATE(?: OR REPLACE)? FUNCTION ((?:private|public)\.[a-z_0-9]+)\('
    for match in re.finditer(pattern, source):
        body = re.search(r'(?is)\bAS\s+(\$[a-z_0-9]*\$)(.*?)\1', source[match.end():])
        require(body is not None, 'managed_auth_transition_function_delimiter_drift')
        found.append({'name': match.group(1), 'bodySha256': digest(body.group(2)),
                      'declarationSha256': digest(source[match.start():match.end() + body.end()])})
    return found


def build(root: Path = ROOT) -> tuple[str, dict]:
    sources = {}
    for path, expected in PINS.items():
        raw = (root / path).read_bytes()
        require(digest(raw) == expected, 'managed_auth_transition_source_drift:' + path)
        sources[path] = raw.decode('utf8')
    source, coordination = sources[TRANSITION], sources[COORDINATION]
    require(source.count(coordination) == 1, 'managed_auth_transition_component_drift')
    relation_match = re.findall(r'FOREACH ct_relation IN ARRAY ARRAY\[(.*?)\]::text\[\] LOOP',
                               coordination, re.S)
    require(len(relation_match) == 1, 'managed_auth_transition_relation_list_drift')
    relations = re.findall(r"'((?:auth|private|public)\.[a-z_0-9]+)'", relation_match[0])
    require(len(relations) == len(set(relations)) == 105 and relations[:2] == list(AUTH),
            'managed_auth_transition_fixed105_drift')
    always = ''.join(
        '   EXECUTE format(\'ALTER TABLE %I.%I ENABLE ALWAYS TRIGGER "' + name +
        '"\',split_part(ct_relation,\'.\',1),split_part(ct_relation,\'.\',2));\n'
        for name in TRIGGERS)
    require(coordination.count(always) == 1, 'managed_auth_transition_mode_anchor_drift')
    replacement = (
        "   -- Only the two provider-owned Auth tables use ordinary origin/local firing.\n"
        "   -- No Auth ALTER TABLE or owner/role change is performed by this profile.\n"
        "   IF ct_relation NOT IN('auth.sessions','auth.users') THEN\n" + always +
        "   END IF;\n" + MODE_ASSERTION)
    modified_coordination = coordination.replace(always, replacement, 1)
    modified = source.replace(coordination, modified_coordination, 1)
    require(modified.replace(modified_coordination, coordination, 1) == source,
            'managed_auth_transition_unrelated_source_change')
    functions = function_sources(source)
    require(function_sources(modified) == functions,
            'managed_auth_transition_runtime_function_change')
    header = (
        '-- GENERATED LOCAL FIRST-INSTALL CANDIDATE ONLY. No migration/update registration.\n'
        '-- Profile: ' + PROFILE + '\n'
        '-- Reproduce: python3 ' + SELF + ' --check\n'
        '-- Replace only the original transition.sql input after the six prerequisite proposals.\n'
        '-- The caller must install all inputs within one explicit transaction.\n'
        '-- Six Auth coordination triggers fire in origin/local only; replica-mode Auth writes\n'
        '-- are outside this profile. Do not claim 315 ALWAYS coordination guards.\n'
        '-- The other 309 original coordination guards and all extra app ALWAYS guards remain.\n'
        '-- No Auth ownership/membership/permission change, trigger DROP or existing-guard adoption.\n'
        '-- No curriculum activation, learner migration, compatibility grant or rate activation.\n'
        '-- Original qualified proposal inputs and evidence remain unchanged.\n'
        '-- Source transition.sql sha256=' + PINS[TRANSITION] + '\n'
        '-- Source coordination.sql sha256=' + PINS[COORDINATION] + '\n\n')
    generated = header + PREFLIGHT + '\n' + modified
    require(function_sources(generated) == functions,
            'managed_auth_transition_generated_function_change')
    additional = []
    for relation in ('public.student_skill_mastery', 'private.mastery_form_serialization_fences'):
        for name in ('zzzzzy_ct_learner_final_before', 'zzzzzy_ct_learner_cleanup'):
            additional.append({'relation': relation, 'name': name, 'enabled': 'A'})
    for relation in ('private.curriculum_transition_participants',
                     'private.curriculum_transition_receipts', 'private.curriculum_transition_scopes'):
        for name in ('!ct_footprint_statement', '!ct_footprint_before', '~ct_footprint_after'):
            additional.append({'relation': relation, 'name': name, 'enabled': 'A'})
    old_installers = [{'path': path, 'sha256': value} for path, value in PINS.items()
                      if path != COORDINATION]
    install_order = [{**row, 'path': OUTPUT, 'sha256': digest(generated)}
                     if row['path'] == TRANSITION else row for row in old_installers]
    manifest = {
        'formatVersion': 1, 'profileId': PROFILE,
        'scope': 'local-first-install-candidate-not-deployed',
        'generator': {'path': SELF, 'sha256': digest((root / SELF).read_bytes())},
        'output': {'path': OUTPUT, 'sha256': digest(generated), 'bytes': len(generated.encode('utf8'))},
        'sourcePins': dict(PINS), 'originalInstallersUnchanged': old_installers,
        'localInstallOrder': install_order,
        'installation': {
            'transactionOwner': 'caller-one-explicit-transaction',
            'replaces': TRANSITION, 'firstInstallOnly': True,
            'existingAuthGuardPolicy': 'refuse-before-any-candidate-DDL',
            'authOwner': 'supabase_auth_admin', 'authPrivilegeRequired': 'TRIGGER',
            'authOwnerMembershipRequired': False,
            'authOwnershipOrRoleChanges': False, 'authTriggerDropOrReplacement': False,
            'applicationOwnershipAndCreatePrivileges': 'unchanged-original-installer-requirements',
        },
        'triggerProfile': {
            'relations': [{'relation': name, 'enabled': 'O' if name in AUTH else 'A',
                           'triggers': dict(TRIGGERS)} for name in relations],
            'authOriginGuards': [{'relation': relation, 'name': name, 'enabled': 'O', 'type': kind}
                                 for relation in AUTH for name, kind in TRIGGERS.items()],
            'originalAlwaysGuardCount': 315, 'managedCoordinationAlwaysGuardCount': 309,
            'managedAuthOriginGuardCount': 6, 'additionalAlwaysGuardsUnchanged': additional,
        },
        'sourceEquivalence': {
            'allOriginalRuntimeFunctionDeclarationsByteExact': True,
            'inverseTransformationReproducesPinnedTransition': True,
            'runtimeFunctions': functions,
            'changedSurface': 'anonymous install preflight and trigger firing-mode/metadata checks only',
            'unchangedContracts': ['state and history projections', 'preview/commit/replay envelopes',
                                   'live MFA and deferred finalizer', 'compatibility and receipt semantics',
                                   'trigger bodies/events/order', 'all original source inputs'],
        },
        'boundary': {
            'authFiringModes': ['origin', 'local'],
            'replicaModeAuthWritesCovered': False,
            'replicaModeException': 'Auth writes under session_replication_role=replica do not run these six ordinary triggers; no equivalent universal fence is claimed.',
            'normalAuthConcurrentApply': 'unchanged conservative global-X/NOWAIT refusal; no promise of concurrent Auth success',
            'noNewOwnerAcceptanceOrProductionQualification': True,
        },
        'fixedErrors': ['managed_auth_transition_auth_relation_unavailable',
                        'managed_auth_transition_auth_owner_drift',
                        'managed_auth_transition_auth_trigger_privilege_required',
                        'managed_auth_transition_existing_auth_guard',
                        'managed_auth_transition_guard_profile_drift'],
    }
    return generated, manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    generated, manifest = build()
    files = {OUTPUT: generated, MANIFEST: json.dumps(manifest, indent=2, ensure_ascii=False) + '\n'}
    for path, text in files.items():
        if args.check:
            require((ROOT / path).read_text() == text, 'managed_auth_transition_output_drift:' + path)
        else:
            (ROOT / path).write_text(text)
    print(f'Managed Auth first-install candidate: {manifest["output"]["bytes"]} bytes, '
          f'6 origin/local Auth guards, 309 original app ALWAYS guards; '
          + ('current.' if args.check else 'written.'))


if __name__ == '__main__':
    main()
