#!/usr/bin/env python3
"""Prepare exact Unit3 publication imports OFFLINE. Never connect or execute SQL.

--prepare-publication is required. Default SQL refuses before every mutation.
--approved-imports additionally requires a real, exact bounded owner receipt and
fresh current production metadata. It prepares approved-FIRST-insert model data
with an inactive binding, not an immutable-model promotion. QA/activation SQL is
not generated: later actual production fingerprints/current QA/source receipts
must qualify that separate stage. Every mutating import has a rollback twin.
All protected payloads and outputs stay outside Git in the fixed private path.
"""
import argparse
import copy
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
LOCAL = Path('/workspace/armenian-7-unit-03-private-20261203')
BASE = Path('/workspace/armenian-7-unit-03-publication-private-20261204')
MANIFEST_PATH = ROOT / 'docs/content/armenian-7-unit-03-publication-manifest-20261203.json'
SOURCE_MAP = ROOT / 'docs/content/armenian-7-unit-03-source-map-20261203.json'
PRIOR_HELPER = ROOT / 'scripts/content/prepare-armenian-7-unit-01-publication.py'
IDENTITY_KEYS = ['id', 'item_id', 'curriculum_release_id', 'subject_program_id', 'assessment_blueprint_id', 'pool_id', 'form_id', 'reconciliation_id', 'skill_id']


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load(path):
    return json.loads(path.read_text())


def js(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else js(value).encode()).hexdigest()


def file_sha(path):
    return sha(path.read_bytes())


def save(name, value):
    target = (BASE / name).resolve()
    require(target.is_relative_to(BASE) and not target.is_relative_to(BASE / 'production'), 'Compiler may write only its fixed private artifacts')
    require(not (BASE / name).is_symlink(), 'Output symlink forbidden')
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    target.write_text(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    target.chmod(0o600)


def qualified_helpers():
    # Reuse only pure, already-qualified canonical fingerprint/row functions.
    spec = importlib.util.spec_from_file_location('prior_armenian_publication', PRIOR_HELPER)
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.BASE, helper.LOCAL = BASE, LOCAL
    return helper


C = qualified_helpers()
lit, jsql, insert, fail_if = C.lit, C.jsql, C.insert, C.fail_if


def exact_rows(table, rows, omit=()):
    require(re.fullmatch('[a-z_]+', table), 'Unsupported exact-check table')
    result = ''
    for row in rows:
        wanted = {k: v for k, v in row.items() if k not in omit}
        key = next((k for k in IDENTITY_KEYS if k in wanted), None)
        require(key is not None, 'Indexed identity required: ' + table)
        projection = '(select jsonb_object_agg(f.key,to_jsonb(actual_row)->f.key) from jsonb_array_elements_text(' + jsql(list(wanted)) + ') f(key))'
        result += fail_if('not exists(select 1 from public.' + table + ' actual_row where actual_row.' + key + '=' + lit(wanted[key]) + '::uuid and ' + projection + '=' + jsql(wanted) + ')', 'exact_prepared_' + table + '_row_required')
    return result


def owner_receipt(manifest):
    receipt = load(BASE / 'owner-publication-acceptance.json')
    C.self_hash(receipt, 'acceptanceSha256')
    require(receipt['approved'] is True and all(receipt[k] == manifest[k] for k in ['manifestSha256', 'registrationSha256', 'configurationProposalSha256']), 'Exact real owner receipt required')
    require(receipt['scope'] == manifest['counts'] and isinstance(receipt['ownerDecision'], str) and receipt['ownerDecision'].strip(), 'Exact owner content/material/model scope required')
    for key in ['specificProductionContentChangesApproved', 'materialsAndLearningContractAccepted', 'modelConfigurationAccepted', 'individualManualReviewWaived', 'humanSpecialistReviewDeferred', 'recordingsDeferred', 'specificLiveSaveAndActivateApproved', 'normalVersionSpecificApprovalsApproved', 'sourcePublicationApproved', 'sourceMergeAfterRequiredCiApproved', 'privateTeacherTemplatesNotAssigned', 'additionalSkillsNotInitialGate']:
        require(receipt[key] is True, 'Actual bounded owner acceptance missing: ' + key)
    for key in ['independentSmeApproved', 'existingLearnerResetApproved', 'newRuntimeSchemaBrowserChangeIncluded']:
        require(receipt[key] is False, 'No human-SME/reset/new-runtime claim allowed: ' + key)
    return receipt


def validate_inputs(approved):
    require(not BASE.resolve().is_relative_to(ROOT), 'Protected publication output must be outside Git')
    manifest, local_d, local_p = load(MANIFEST_PATH), load(LOCAL / 'integration-preparation/registration.json'), load(LOCAL / 'integration-preparation/configuration-proposal.json')
    C.self_hash(manifest, 'manifestSha256'); C.self_hash(local_d, 'registrationSha256'); C.self_hash(local_p, 'proposalSha256')
    require(manifest['unit'] == 'ARM7-U03' and manifest['counts'] == {'questions': 34, 'startingSnapshot': 3, 'practice': 31, 'singleChoice': 31, 'typedFields': 3, 'guides': 6, 'privateFeedbackTeacherTemplates': 2, 'editorialComponents': 6, 'literalMandatoryOutcomes': 2, 'literalAdditionalOutcomes': 2}, 'Exact accepted Unit3 scope required')
    require(manifest['registrationSha256'] == local_d['registrationSha256'] and manifest['configurationProposalSha256'] == local_p['proposalSha256'], 'Reviewed registration/configuration changed')
    require(local_d['ids'] == local_p['ids'] and all(local_d['ids'][k] == v for k, v in manifest['curriculum'].items()), 'Reviewed identities changed')
    require(file_sha(SOURCE_MAP) == manifest['sourceMapSha256'] and file_sha(LOCAL / 'local-compilation-inputs.json') == manifest['frozenInputsSha256'], 'Reviewed source/freeze changed')
    for name, digest in manifest['candidateFilesSha256'].items():
        path = (LOCAL / name).resolve()
        require(path.is_relative_to(LOCAL) and file_sha(path) == digest, 'Reviewed candidate changed: ' + name)
    for name, digest in manifest['focusedLocalEvidenceSha256'].items():
        path = (LOCAL / name).resolve()
        require(path.is_relative_to(LOCAL) and file_sha(path) == digest, 'Reviewed local evidence changed: ' + name)
    preflight = load(BASE / 'production-preflight.json')
    readback = C.normalize_readback(load(BASE / 'production/preflight-readback.json'))
    require('previousVersions' in readback['authoringCatalogue'], 'Root actual full authoring catalogue required')
    readback['previousVersions'] = sorted(readback['authoringCatalogue']['previousVersions'], key=lambda row: row['id'])
    metadata = load(BASE / 'model-source-metadata.json')
    C.fresh(preflight['capturedAt'], 'Actual production preflight'); C.fresh(readback['capturedAt'], 'Actual production readback')
    require(preflight['projectRef'] == readback['projectRef'] == 'xzyjvwiiibuarpotppid' and preflight['applicationTables'] == readback['applicationTables'] == 152, 'Current production project/catalogue required')
    require(preflight['productionWrites'] is False and metadata['provenance']['productionWrites'] is False, 'Preflight must be read-only')
    require(preflight['actor']['valid'] and readback['actorValid'] and preflight['baselineCurrent'] and preflight['academicActive'], 'Existing protected actor/model/lifecycle required')
    require(preflight['unit3IdentityPresent'] is False and readback['unit3IdentityPresent'] is False and preflight['existingUnit1Preserved'] is True and preflight['existingUnit2Preserved'] is True, 'Unit3 must be absent and Unit1+Unit2 retained')
    require(preflight['applicableArmenianItems'] == preflight['applicableArmenianVersions'] == 97, 'Previous complete Armenian bank changed')
    proofs = {name: C.root_proof(preflight[name]) for name in ['bankProof', 'sqlSourceVerification', 'runtimeSourceVerification']}
    bank = proofs['bankProof']
    require(bank['sourceReadbackSha256'] == file_sha(BASE / 'production/preflight-readback.json') and bank['priorAuthoringCatalogueSha256'] == file_sha(LOCAL / 'catalogue-snapshot.json') and bank['priorWholeBankReviewSha256'] == file_sha(LOCAL / 'author-comparison.json') and bank['currentApplicableArmenianItems'] == bank['currentApplicableArmenianVersions'] == 97 and bank['equivalentMappedSkills'] == 0 and bank['allComparisonArraysExactlyUnchanged'] and bank['all97PrivateOriginalVersionsCurrent'], 'Fresh whole-applicable-bank scope mismatch')
    require(proofs['sqlSourceVerification']['sourceReadbackSha256'] == bank['sourceReadbackSha256'] and proofs['runtimeSourceVerification']['runtimeDeploymentRequired'] is False and len(proofs['runtimeSourceVerification']['functions']) == 15 and len(proofs['runtimeSourceVerification']['sourceFiles']) == 44, 'Actual current SQL/runtime source scope mismatch')
    currency = load(BASE / 'source-currentness/fresh-currentness.json')
    C.fresh(currency['checkedAt'], 'Actual official source currentness')
    require(currency['passed'] and not currency['errors'] and not currency['driftFindings'] and currency['qualifiedPublicSourceMapFileSha256'] == file_sha(SOURCE_MAP) and currency['productionWrites'] is False and currency['legalCertificationOrHumanSmeApproval'] is False, 'Actual source currentness mismatch')
    require(preflight['bankMappingFingerprints'] == readback['bankMappingFingerprints'] and set(preflight['bankMappingFingerprints']) == set(C.BANK_METADATA_PROJECTIONS), 'Current full corpus/mapping projections required')
    require(all(C.md5(readback[k]) == preflight['bankMappingFingerprints'][k] for k in C.BANK_METADATA_PROJECTIONS), 'Actual catalogue/mapping fingerprints differ')
    require(readback['previousVersions'] == sorted(load(LOCAL / 'catalogue-snapshot.json')['previousVersions'], key=lambda row: row['id']), 'Previously compared immutable Unit1+Unit2 history changed')
    for key in ['learnerSessions', 'learnerAnswers']:
        require(preflight[key] == readback[key] and isinstance(preflight[key], int), 'Actual learner before-state differs')
    require(C.normalize_release_rows(readback['existingReleaseStatuses']) == preflight['existingReleaseStatuses'], 'All existing releases must remain pinned')
    for table, rows in local_d['preservation']['requiredExistingIdentities'].items():
        actual = preflight['sharedRegistryRows'].get(table, [])
        if table == 'curriculum_releases':
            actual = preflight['existingReleaseStatuses']
        require(all(any(all(found.get(k) == v for k, v in row.items()) for found in actual) for row in rows), 'Current existing Armenian identity missing: ' + table)
    runtime = metadata['runtimeReference']
    require(runtime['id'] == local_d['ids']['runtime'] == readback['runtime']['id'] and runtime['source_commit'] == readback['runtime']['source_commit'] and runtime['actualRuntimeFingerprint'] == readback['runtime']['snapshot_fingerprint'], 'Current unchanged production runtime required')
    require(metadata['provenance']['sourceReadbackSha256'] == file_sha(BASE / 'production/preflight-readback.json'), 'Fresh metadata must bind actual readback')
    require(local_p['baselineReference']['id'] == metadata['baseline']['id'] and local_p['baselineReference']['fingerprint'] == metadata['baseline']['snapshot_fingerprint'] and local_p['academicReference']['id'] == metadata['academic']['id'], 'Rehearsed baseline/lifecycle changed')
    for field in ['hinting', 'mastery', 'practice', 'recentRecovery']:
        require(local_p['tables']['learning_model_configurations'][0]['configuration'][field] == readback['baselineRow']['configuration'][field], 'Neutral learning behavior changed: ' + field)
    require(local_p['tables']['learning_model_configurations'][0]['configuration']['recommendation']['corePolicy'] == readback['baselineRow']['configuration']['recommendation']['corePolicy'], 'Neutral recommendation changed')
    require(set(local_p['policies']) == {'diagnostic', 'practice'} and local_p['tables']['runtime_builds'] == [], 'No Mastery/Review/runtime insertion allowed')
    require(local_p['policies']['diagnostic']['plannedQuestionCount'] == 3 and local_p['policies']['practice']['plannedQuestionCount'] == 8 and len(local_p['policies']['diagnostic']['deliveredSkillIds']) == 3 and len(local_p['policies']['practice']['deliveredSkillIds']) == 6 and all('readinessSkillIds' not in x and 'minimumPercent' not in x and 'minimumCorrectBySkill' not in x for x in local_p['policies'].values()), 'Approved completion-only3D/all6Practice scope changed')
    require({r['skill_code_snapshot'] for r in local_d['tables']['curriculum_release_skills'] if r['disposition_snapshot'] == 'additional_only'} == {'ARM7-U03-S02', 'ARM7-U03-S03', 'ARM7-U03-S04'}, 'Three additional-only components changed')
    for name in C.SQL_FUNCTIONS:
        require(re.fullmatch('[a-f0-9]{32}', readback['sqlImplementationHashes'][name]), 'Current SQL implementation hash required')
    require(preflight['remediationVersionTriggerHash'] == readback['remediationVersionTriggerHash'] and re.fullmatch('[a-f0-9]{32}', preflight['remediationVersionTriggerHash']), 'Current full template-help trigger definition hash required')
    for name, digest in runtime['sourceFiles'].items():
        path = (ROOT / name).resolve(); require(path.is_relative_to(ROOT) and file_sha(path) == digest, 'Current runtime source changed: ' + name)
    receipt = owner_receipt(manifest) if approved else None
    return manifest, local_d, local_p, preflight, readback, metadata, receipt


def production_counterpart(local_d, local_p, preflight, metadata, receipt):
    d, p = copy.deepcopy(local_d), copy.deepcopy(local_p)
    for table in ['curriculum_reconciliation_runs', 'curriculum_releases']:
        row = d['tables'][table][0]
        row['source_snapshot'].update(localOnly=False, productionAuthorized=bool(receipt), publicationPreflightSha256=file_sha(BASE / 'production-preflight.json'), publicationSourceReadbackSha256=file_sha(BASE / 'production/preflight-readback.json'), publicationSourceCurrentnessSha256=file_sha(BASE / 'source-currentness/fresh-currentness.json'), ownerPublicationAcceptanceSha256=file_sha(BASE / 'owner-publication-acceptance.json') if receipt else None)
        row['notes'] = 'Exact owner-bounded Unit3 inactive publication preparation; existing formal programme/source/book and Unit1+Unit2 retained; no human SME/full-outcome or school-mark claim.'
    d['tables']['curriculum_reconciliation_runs'][0]['reconciliation_key'] = 'armenian7_unit03_pilot_20261203'
    d['tables']['curriculum_releases'][0].update(release_key='armenian7_unit03_learning_pilot_v1', version_label='Հայոց լեզու 7. Ածական · ուսումնական փորձնական թողարկում v1')
    for value in [d, p]:
        value.update(localOnly=False, productionAuthorized=bool(receipt), productionWritesExecuted=False, preparationMode='publication-approved-inactive-imports' if receipt else 'publication-review-only-refusing')
    d['historicalLocalOriginMetadata'] = 'Unchanged item/version/guide/blueprint local fields record authored origin, not current execution authority; exact owner receipt separately binds this publication.'
    p['runtimeReference'] = copy.deepcopy(metadata['runtimeReference'])
    model = p['tables']['learning_model_configurations'][0]
    model.update(model_key='armenian7_u03_learning_only_pilot', version_label='Հայոց լեզու 7․ Ածական · ուսումնական կազմաձև v1')
    model['deployment_manifest'].update(localOnly=False, productionAuthorized=bool(receipt), publicationPreparation=True)
    model['deployment_manifest']['authority'] = {'ownerPublicationAcceptance': bool(receipt), 'productionApproval': bool(receipt), 'humanSmeApproved': False, 'recordings': 'deferred', 'reviewManifestSha256': load(MANIFEST_PATH)['manifestSha256']}
    if receipt:
        model['configuration_kind'] = 'approved'
        model['deployment_manifest']['ownerPublicationAcceptance'] = receipt
    model['notes'] = 'Exact accepted unchanged model body; approved only on first insertion when authorized, never promoted in place. Binding inactive; human SME/calibration not claimed.'
    p['tables']['learning_model_runtime_bindings'][0]['binding_key'] = 'armenian7_u03_learning_only_pilot'
    p['tables']['learning_model_runtime_bindings'][0]['notes'] = 'Inactive Unit3 binding to unchanged existing runtime; activation requires separately qualified current production QA and source receipts.'
    allowed = ['/curriculum_reconciliation_runs/0/notes', '/curriculum_reconciliation_runs/0/reconciliation_key', '/curriculum_releases/0/notes', '/curriculum_releases/0/release_key', '/curriculum_releases/0/version_label']
    allowed += ['/' + table + '/0/source_snapshot/' + key for table in ['curriculum_reconciliation_runs', 'curriculum_releases'] for key in ['localOnly', 'productionAuthorized', 'publicationPreflightSha256', 'publicationSourceReadbackSha256', 'publicationSourceCurrentnessSha256', 'ownerPublicationAcceptanceSha256']]
    require(sorted(C.differences(local_d['tables'], d['tables'])) == sorted(allowed), 'Only enumerated publication provenance deltas allowed')
    require({k: v for k, v in model.items() if k not in ['configuration_kind', 'deployment_manifest', 'notes', 'model_key', 'version_label']} == {k: v for k, v in local_p['tables']['learning_model_configurations'][0].items() if k not in ['configuration_kind', 'deployment_manifest', 'notes', 'model_key', 'version_label']}, 'Unlisted model field delta')
    require({k: v for k, v in p['tables']['learning_model_runtime_bindings'][0].items() if k not in ['binding_key', 'notes']} == {k: v for k, v in local_p['tables']['learning_model_runtime_bindings'][0].items() if k not in ['binding_key', 'notes']}, 'Unlisted binding field delta')
    require([o['official_code'] for o in d['tables']['learning_outcomes']] == [None, None, '1․', '2․'] and [o['official_code_snapshot'] for o in d['tables']['curriculum_release_outcomes']] == [None, None, '1․', '2․'], 'Mandatory canonical/snapshot printed codes must remain null, never string None')
    require(d['ids'] == local_d['ids'] and d['versionAttachments'] == local_d['versionAttachments'], 'Identity/version delta forbidden')
    require(all(rows == local_d['tables'][table] for table, rows in d['tables'].items() if table not in ['curriculum_reconciliation_runs', 'curriculum_releases']), 'Authored content delta forbidden')
    require(model['configuration'] == local_p['tables']['learning_model_configurations'][0]['configuration'] and p['policies'] == local_p['policies'], 'Model/scoring/policy body changed')
    require(all(rows == local_p['tables'][table] for table, rows in p['tables'].items() if table not in ['learning_model_configurations', 'learning_model_runtime_bindings']), 'Pool/form/blueprint membership changed')
    d['registrationSha256'] = sha({k: v for k, v in d.items() if k != 'registrationSha256'})
    p['proposalSha256'] = sha({k: v for k, v in p.items() if k != 'proposalSha256'})
    return d, p


def previous_version_projection(ids):
    normalized = "jsonb_set(jsonb_set(jsonb_set(to_jsonb(v)-array['created_at','updated_at'],'{snapshot,item}',(to_jsonb(v)#>'{snapshot,item}')-array['created_at','updated_at']),'{snapshot,answerKey}',(to_jsonb(v)#>'{snapshot,answerKey}')-array['created_at','updated_at']),'{snapshot,options}',coalesce((select jsonb_agg(o.value-array['created_at','updated_at'] order by o.ordinality) from jsonb_array_elements(to_jsonb(v)#>'{snapshot,options}') with ordinality o(value,ordinality)),'[]'::jsonb))"
    return "(select jsonb_agg(jsonb_build_object('id',v.id,'itemId',v.item_id,'versionNo',v.version_no,'fingerprint',md5(" + normalized + "::text)) order by v.id) from public.item_versions v join public.items i on i.id=v.item_id join public.skills k on k.id=i.skill_id where k.subject_id=" + lit(ids['subject']) + '::uuid and i.id not in (' + C.values(x['item'] for x in ids['items'].values()) + '))'


def production_guard(d, p, preflight, readback):
    ids = d['ids']; new_skills = C.values(ids['skills'].values()); new_items = C.values(x['id'] for x in d['tables']['items'])
    result = fail_if("nullif(current_setting('haiedu.owned_local_content_rehearsal',true),'') is not null", 'owned_local_context_forbidden_for_publication')
    result += fail_if("clock_timestamp()>" + lit(preflight['capturedAt']) + "::timestamptz+interval '24 hours'", 'fresh_production_preflight_required')
    result += fail_if("(select count(*) from pg_tables where schemaname in('public','private'))<>152", 'full_current_152_table_catalogue_required')
    result += fail_if("not exists(select 1 from public.profiles where id=" + lit(preflight['actor']['id']) + "::uuid and role::text='admin' and account_status='active' and master_admin_protected_at is not null)", 'existing_protected_administrative_actor_required')
    result += exact_rows('runtime_builds', [readback['runtime']]) + exact_rows('academic_mastery_policy_versions', [readback['academicRow']]) + exact_rows('learning_model_configurations', [readback['baselineRow']])
    for table, rows in preflight['sharedRegistryRows'].items():
        result += exact_rows(table, rows)
    result += exact_rows('curriculum_releases', preflight['existingReleaseStatuses'])
    result += fail_if("not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit1Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production'))", 'existing_unit1_active_release_required')
    result += fail_if("not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit2Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production'))", 'existing_unit2_active_release_required')
    for table, count in [('learning_sessions', preflight['learnerSessions']), ('attempts', preflight['learnerAnswers'])]:
        result += fail_if('(select count(*) from public.' + table + ')<>' + str(count), 'existing_learner_before_state_changed')
    result += fail_if('exists(select 1 from public.learning_sessions where curriculum_release_id=' + lit(ids['release']) + '::uuid)', 'new_release_must_have_no_sessions')
    # The preexisting Armenian SUBJECT is retained. Only new Unit3 contributions
    # to its count projection are excluded, never the whole subject or programme.
    projections = copy.deepcopy(C.BANK_METADATA_PROJECTIONS)
    projections['subjects'] = projections['subjects'].replace('where k.subject_id=s.id)', 'where k.subject_id=s.id and k.id not in (' + new_skills + '))')
    projections['skillMetadata'] = projections['skillMetadata'][:-1] + ' where k.id not in (' + new_skills + '))'
    projections['outcomeMetadata'] = projections['outcomeMetadata'][:-1] + ' where o.id not in (' + C.values(ids['outcomes'].values()) + '))'
    for name in ['directLinks', 'reconciledLinks']:
        projections[name] = projections[name][:-1] + ' where m.skill_id not in (' + new_skills + '))'
    for name, expression in projections.items():
        result += fail_if('md5(' + expression + '::text) is distinct from ' + lit(preflight['bankMappingFingerprints'][name]), 'whole_existing_bank_mapping_metadata_changed')
    result += fail_if(previous_version_projection(ids) + ' is distinct from ' + jsql(readback['previousVersions']), 'compared_unit1_unit2_immutable_versions_changed')
    for name in C.SQL_FUNCTIONS:
        result += fail_if('md5(pg_get_functiondef(to_regprocedure(' + lit(name) + '))) is distinct from ' + lit(readback['sqlImplementationHashes'][name]), 'current_sql_implementation_changed')
    result += fail_if("md5(pg_get_functiondef(to_regprocedure('public.version_template_remediation_guide()'))) is distinct from " + lit(preflight['remediationVersionTriggerHash']), 'template_help_trigger_definition_changed')
    return result


def guarded(body, d, p, preflight, readback, approved, rollback=False):
    predicates = C.preservation_predicates(d, p)
    aggregate = "select jsonb_build_object('rows',count(*),'md5',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),''))) from %I.%I r where %s"
    capture = "for inventory_table in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop preserve_predicate:=coalesce(preserve_predicates->>(inventory_table.schemaname||'.'||inventory_table.tablename),'true');execute format(" + lit(aggregate) + ",inventory_table.schemaname,inventory_table.tablename,preserve_predicate) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',inventory_table.schemaname,'table',inventory_table.tablename,'state',state));end loop;"
    return "begin;\nset local timezone='UTC';set local lock_timeout='5s';set local statement_timeout='90s';\ndo $publication$ declare inventory_table record;preserve_predicate text;preserve_predicates jsonb:=" + jsql(predicates) + ";state jsonb;inventory jsonb:='[]';before_rows jsonb;begin " + fail_if('not ' + str(approved).lower(), 'exact_owner_publication_approval_required') + production_guard(d, p, preflight, readback) + capture + 'before_rows:=inventory;' + body + "inventory:='[]';" + capture + fail_if('inventory is distinct from before_rows', 'preexisting_public_private_rows_changed') + 'end $publication$;\n' + ('rollback;\n' if rollback else 'commit;\n')


def compile_imports(d, p, preflight, readback, manifest, approved):
    out = 'executable-imports' if approved else 'review-only'; index = []
    def emit(name, body, mutating=True, result=None):
        if mutating:
            text = guarded(body, d, p, preflight, readback, approved)
            rollback = guarded(body, d, p, preflight, readback, approved, rollback=True)
            save(out + '/rollback/' + name + '.sql', rollback)
        else:
            text = "begin read only;set local timezone='UTC';set local statement_timeout='90s';do $read$ begin " + production_guard(d, p, preflight, readback) + body + 'end $read$;'
            if result:
                text += 'select ' + result + ' as bounded_readback;'
            text += 'commit;\n'
        save(out + '/sql/' + name + '.sql', text)
        index.append({'name': name, 'sha256': sha(text.encode()), 'bytes': len(text.encode()), 'mutating': mutating, 'preapprovalRefusal': mutating and not approved, **({'rollbackSha256': sha(rollback.encode())} if mutating else {})})
    forbidden = {'subjects', 'subject_programs', 'subject_program_source_bindings', 'curriculum_source_documents', 'textbooks'}
    require(not forbidden.intersection(d['tables']), 'Existing formal programme/source/book tables may not be inserted')
    skeleton = ['units', 'topics', 'curriculum_reconciliation_runs', 'curriculum_releases', 'curriculum_release_units', 'curriculum_release_reconciliations', 'learning_outcomes', 'learning_outcome_normative_mappings', 'curriculum_release_outcomes', 'skills', 'curriculum_release_skills', 'skill_curriculum_reconciliations', 'skill_outcome_curriculum_mappings', 'skill_outcomes', 'textbook_mappings']
    collision = fail_if("exists(select 1 from public.units where code='ARM7-U03' or id=" + lit(d['ids']['unit']) + '::uuid) or exists(select 1 from public.curriculum_releases where id=' + lit(d['ids']['release']) + '::uuid)', 'new_unit3_identity_collision')
    emit('001-curriculum-skeleton', collision + ''.join(insert(t, d['tables'][t]) for t in skeleton))
    retained = load(BASE / 'fingerprint-private-packet.json')['rows']['item_versions']
    for mode, prefix in [('practice', '010-items-'), ('diagnostic', '011-starting-check-')]:
        selected = [i for i in d['tables']['items'] if d['ids']['items'][i['code']]['purpose'] == mode]
        for start in range(0, len(selected), 10):
            batch = selected[start:start + 10]; item_ids = {i['id'] for i in batch}; template_ids = {i['item_template_id'] for i in batch}; family_ids = {d['ids']['items'][i['code']]['family'] for i in batch}; body = ''
            for table, key, allowed in [('item_families', 'id', family_ids), ('item_templates', 'id', template_ids), ('item_family_curriculum_reconciliations', 'item_family_id', family_ids), ('curriculum_release_item_families', 'item_family_id', family_ids), ('items', 'id', item_ids), ('item_options', 'item_id', item_ids), ('item_answer_keys', 'item_id', item_ids), ('item_curriculum_scopes', 'item_id', item_ids)]:
                rows = [r for r in d['tables'][table] if r[key] in allowed]
                if rows:
                    body += insert(table, rows)
            attachments = [{**a, 'changeSummary': next(v['change_summary'] for v in retained if v['id'] == a['versionId'])} for a in d['versionAttachments'] if a['itemId'] in item_ids]
            body += "insert into public.item_versions(id,item_id,version_no,snapshot,change_summary) select (v->>'versionId')::uuid,(v->>'itemId')::uuid,1,private.current_item_version_snapshot((v->>'itemId')::uuid)||jsonb_build_object('authoringReview',v->'context'),v->>'changeSummary' from jsonb_array_elements(" + jsql(attachments) + ') v;'
            emit(prefix + str(start // 10 + 1).zfill(2), body)
    emit('020-guides', ''.join(insert(t, d['tables'][t]) for t in ['unit_material_versions', 'item_template_remediation_guides']))
    exact = ''.join(exact_rows(t, rows, ('fingerprint',) if t == 'unit_material_versions' else ()) for t, rows in d['tables'].items())
    exact += fail_if('(select count(*) from public.items where skill_id in (' + C.values(d['ids']['skills'].values()) + '))<>34', 'exact_34_new_items_required')
    exact += fail_if('(select count(*) from public.item_versions where item_id in (' + C.values(i['id'] for i in d['tables']['items']) + '))<>34', 'exact_34_immutable_versions_required')
    exact += fail_if('exists(select 1 from public.item_reviews where item_id in (' + C.values(i['id'] for i in d['tables']['items']) + '))', 'draft_items_must_have_no_content_approvals')
    for a in d['versionAttachments']:
        exact += fail_if('not exists(select 1 from public.item_versions where id=' + lit(a['versionId']) + '::uuid and item_id=' + lit(a['itemId']) + "::uuid and version_no=1 and snapshot->'authoringReview'=" + jsql(a['context']) + " and snapshot-'authoringReview'=private.current_item_version_snapshot(item_id))", 'exact_current_immutable_version_required')
    emit('025-exact-draft-check', exact, False, "jsonb_build_object('manifestSha256'," + lit(manifest['manifestSha256']) + ",'exactDraftItems',34,'guides',6,'immutableVersions',34)")
    emit('030-configuration-import', exact + ''.join(insert(t, rows) for t, rows in p['tables'].items() if rows))
    configured = exact + ''.join(exact_rows(t, rows) for t, rows in p['tables'].items() if rows)
    configured += fail_if('exists(select 1 from public.assessment_policy_bindings where curriculum_release_id=' + lit(d['ids']['release']) + '::uuid)', 'policy_binding_forbidden_before_activation')
    checkpoint = "jsonb_build_object('schemaVersion','haiedu-armenian7-unit3-inactive-readback-v1','manifestSha256'," + lit(manifest['manifestSha256']) + ",'capturedAt',clock_timestamp(),'releaseStatus',(select status from public.curriculum_releases where id=" + lit(d['ids']['release']) + "::uuid),'runtimeBindingStatus',(select status from public.learning_model_runtime_bindings where id=" + lit(d['ids']['runtimeBinding']) + "::uuid),'draftItems',34,'draftGuides',6,'startingForms',1,'itemsPerForm',3,'activePolicyBindings',0,'newLearnerSessions',0,'applicationTables',152)"
    emit('040-inactive-readback', configured, False, checkpoint)
    contract = C.fingerprint_contract(d, load(BASE / 'fingerprint-private-packet.json'), manifest, readback)
    save(out + '/fingerprint-contract.json', contract)
    proof = "jsonb_build_object('schemaVersion','haiedu-armenian7-production-fingerprint-proof-v1','kind','production-fingerprint-matched-private-packet','manifestSha256'," + lit(manifest['manifestSha256']) + ",'registrationSha256'," + lit(d['registrationSha256']) + ",'privatePacketSha256'," + lit(contract['privatePacketSha256']) + ",'contractSha256'," + lit(sha(contract)) + ",'capturedAt',clock_timestamp(),'current'," + C.fingerprint_projection(d, contract) + ')'
    emit('051-current-fingerprint-proof', configured, False, proof)
    save(out + '/publication-configuration.json', {'reviewManifestSha256': manifest['manifestSha256'], 'approvedModelFirstInsertOnly': approved, 'runtimeRowsInserted': 0, 'tables': p['tables']})
    save(out + '/sql-index.json', index)
    save(out + '/preservation-exclusions.json', {'exactNewRowsAndDerivedRowsOnly': C.preservation_predicates(d, p), 'all152PublicPrivateTablesBeforeAfterEveryMutation': True, 'existingArmenianRegistryRowsAndUnit1Unit2Excluded': False, 'realLearnerOrInstitutionalRowsExcluded': False, 'learnerFenceExceptionsAllowed': False})
    return index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepare-publication', action='store_true', required=True)
    parser.add_argument('--approved-imports', action='store_true', help='Prepare only, after exact actual owner receipt; never execute.')
    args = parser.parse_args()
    manifest, local_d, local_p, preflight, readback, metadata, receipt = validate_inputs(args.approved_imports)
    d, p = production_counterpart(local_d, local_p, preflight, metadata, receipt)
    packet = C.expected_private_packet(d, local_d)
    save('curriculum/registration.json', d); save('configuration-proposal.json', p); save('identity-plan.json', d['ids']); save('fingerprint-private-packet.json', packet)
    save('optional-teacher-task-definitions.json', load(LOCAL / 'integration-preparation/optional-teacher-task-definitions.json'))
    save('bounded-review-manifest.json', manifest)
    for name in ['question-candidates.json', 'authored-materials.json', 'allocation-proposal.json', 'author-comparison.json']:
        save(name, (LOCAL / name).read_text())
    equivalent = {'passed': True, 'acceptedReviewManifestSha256': manifest['manifestSha256'], 'localRegistrationSha256': local_d['registrationSha256'], 'productionRegistrationSha256': d['registrationSha256'], 'localConfigurationSha256': local_p['proposalSha256'], 'productionConfigurationSha256': p['proposalSha256'], 'identityPlanUnchanged': True, 'questionRowsAndAllImmutableVersionAttachmentsUnchanged': True, 'guideDefinitionsUnchanged': True, 'policySnapshotsAndModelBodyUnchanged': True, 'existingFormalProgrammeSourcesBookUnit1Unit2ReusedWithoutUpdate': True, 'canonicalGuideFingerprintsMatchActualOwnedSql': 6, 'registrationDeltaPaths': C.differences(local_d, d), 'configurationDeltaPaths': C.differences(local_p, p), 'localQaInputSha256': file_sha(LOCAL / 'integration/qa-input.json'), 'productionQaPassed': False, 'productionWritesExecuted': False}
    save('local-production-equivalence.json', equivalent)
    index = compile_imports(d, p, preflight, readback, manifest, args.approved_imports)
    result = {'schemaVersion': 'haiedu-armenian7-unit3-publication-compilation-v1', 'reviewManifestSha256': manifest['manifestSha256'], 'ownerReceiptSha256': file_sha(BASE / 'owner-publication-acceptance.json') if receipt else None, 'preflightSha256': file_sha(BASE / 'production-preflight.json'), 'preflightReadbackSha256': file_sha(BASE / 'production/preflight-readback.json'), 'sourceCurrentnessSha256': file_sha(BASE / 'source-currentness/fresh-currentness.json'), 'helperSha256': file_sha(Path(__file__)), 'qualifiedCanonicalHelperSha256': file_sha(PRIOR_HELPER), 'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'], 'counts': manifest['counts'], 'sqlFiles': len(index), 'mutatingBatches': sum(i['mutating'] for i in index), 'rollbackTwins': sum(i['mutating'] for i in index), 'approvedInactiveImportsPrepared': bool(receipt), 'productionWritesExecuted': False, 'activationSqlGenerated': False, 'next': ['Independent source/SQL parse and exact private content/equivalence review.', 'Root only: execute reviewed inactive imports with rollback rehearsals and current guards.', 'Read actual production draft fingerprints; require exact equality to known private packet, current normal QA and finite typed/material controls.', 'Prepare separate normal item approvals and activation from actual current results/source receipts. Publish template help via version1→2 while retaining exact content; never edit old Unit1 or Unit2 data.', 'Keep Mastery/Review unbound, private teacher templates unassigned, recordings deferred; no learner reset, model promotion or new runtime.']}
    result['compilationSha256'] = sha(result); save('publication-plan.json', result)
    print(js({'preparedOfflineOnly': True, 'approvedInactiveImportsPrepared': bool(receipt), 'sqlFiles': len(index), 'productionWritesExecuted': False, 'compilationSha256': result['compilationSha256']}))


if __name__ == '__main__':
    main()
