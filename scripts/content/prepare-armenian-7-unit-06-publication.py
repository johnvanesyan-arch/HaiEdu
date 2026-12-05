#!/usr/bin/env python3
"""Prepare exact Unit6 publication imports OFFLINE. Never connect or execute SQL.

--prepare-publication or --prepare-transport is required. Default SQL refuses
before every mutation.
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
import sys
sys.dont_write_bytecode = True

ROOT = Path(__file__).resolve().parents[2]
LOCAL = Path('/workspace/armenian-7-unit-06-private-20261205')
BASE = Path('/workspace/armenian-7-unit-06-publication-private-20261205')
MANIFEST_PATH = BASE / 'reviewed-publication-manifest.json'
SOURCE_MAP = LOCAL / 'sources/alignment/source-alignment.json'
PRIOR_HELPER = ROOT / 'scripts/content/prepare-armenian-7-unit-01-publication.py'
PRIOR_HELPER_SHA256 = 'b34a544c7620cc5758322058b5d09eae1d9bd8b5116701c36a7377476577115d'
PREPARED_PACKET_SHA = '5e26041f8f7e6d62574e70a6773d56ed9128c2c5635130343ef720750e5ee428'
MANIFEST = EXACT_MANIFEST = 'e71936714995eefde69fc17d1c35b08e33bb5ec8152351e75ea6ce994fb33354'
LOCAL_HELPER = ROOT / 'scripts/content/prepare-armenian-7-unit-06-local.py'
LOCAL_HELPER_SHA256 = 'c6e5d32bd68b89d8466eab60ba62b4b5318c5e68b8651c0a1a55dab6107510fc'
REVIEWED_PREPARATION_COMMIT = 'd1df0c77612431d98d7131cb9d7a31b25d133ca5'
EXTENSION = 'haiedu-armenian7-unit6-publication-v1'
COUNTS = {'questions': 69, 'startingSnapshot': 7, 'practice': 62, 'guides': 10,
          'optionalFeedbackTeacherTemplates': 1, 'singleChoice': 60, 'typedFields': 9,
          'editorialComponents': 10, 'literalMandatoryOutcomes': 5, 'literalAdditionalOutcomes': 3}
COMPONENTS = ['ARM7-U06-S' + str(n).zfill(2) for n in range(1, 11)]
INITIAL_COMPONENTS = [COMPONENTS[n - 1] for n in [1, 2, 4, 5, 6, 7, 8]]
NONINITIAL_COMPONENTS = [c for c in COMPONENTS if c not in INITIAL_COMPONENTS]
PRIOR_UNIT_NUMBERS = (1, 2, 3, 4, 5)
PRIOR_VERSIONS = 226
REGISTRY_TABLES = {'subjects', 'subject_programs', 'subject_program_source_bindings', 'textbooks', 'curriculum_source_documents', 'curriculum_releases', 'units'}
TYPED_FUNCTIONS = ['private.grade_typed_fields(jsonb,jsonb,jsonb)',
                   'private.normalize_typed_text(text,jsonb)',
                   'private.validate_typed_definition(jsonb)',
                   'private.validate_typed_key(jsonb,jsonb)',
                   'private.validate_typed_response(jsonb,jsonb)']
IMPORT_FACTOR = Path('/workspace/armenian-7-unit-03-publication-private-20261204/transport-imports/prepare_wrappers.py')
IMPORT_FACTOR_SHA256 = '67f419797d645868c3363dce0358b578a53b462bb1159d4d6926c74b0e97a582'
ENVELOPE = Path('/workspace/armenian-7-unit-02-publication-private-20261203/transport-activation-envelope/prepare_envelopes.py')
ENVELOPE_SHA256 = '27b6c4c4730cef16e84ead09330389880aa8359be34fc9bebc2892496ec8c65b'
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
    unresolved = BASE / name
    require(not any(part.is_symlink() for part in [unresolved, *unresolved.parents]), 'Output symlink forbidden')
    target = unresolved.resolve()
    require(target.is_relative_to(BASE) and not target.is_relative_to(BASE / 'production'), 'Compiler may write only its fixed private artifacts')
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    target.write_text(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    target.chmod(0o600)


def qualified_helpers():
    # Reuse only pure, already-qualified canonical fingerprint/row functions.
    require(file_sha(PRIOR_HELPER) == PRIOR_HELPER_SHA256, 'Qualified canonical helper changed')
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
        # Only reconciliation completion metadata needs typed timestamp
        # serialization. Retain every other established guard byte-for-byte.
        if table != 'curriculum_reconciliation_runs' or wanted.get('completed_at') is None:
            projection = '(select jsonb_object_agg(f.key,to_jsonb(actual_row)->f.key) from jsonb_array_elements_text(' + jsql(list(wanted)) + ') f(key))'
            result += fail_if('not exists(select 1 from public.' + table + ' actual_row where actual_row.' + key + '=' + lit(wanted[key]) + '::uuid and ' + projection + '=' + jsql(wanted) + ')', 'exact_prepared_' + table + '_row_required')
            continue
        keys, expected = jsql(list(wanted)), jsql(wanted)
        projection = '(select jsonb_object_agg(f.key,to_jsonb(actual_row)->f.key) from jsonb_array_elements_text(' + keys + ') f(key))'
        # Compare native values through the table type: timestamptz JSON may
        # trim fractional zeros. Keep every requested field and raw text/JSON
        # exact, so casts cannot hide absent columns or authored-content drift.
        typed = 'to_jsonb(jsonb_populate_record(null::public.' + table + ',' + expected + '))'
        expected_projection = '(select jsonb_object_agg(f.key,' + typed + '->f.key) from jsonb_array_elements_text(' + keys + ') f(key))'
        present = 'to_jsonb(actual_row) ?& array(select jsonb_array_elements_text(' + keys + '))'
        raw_exact = "not exists(select 1 from jsonb_each(" + expected + ") f(key,value) join pg_catalog.pg_attribute a on a.attrelid='public." + table + "'::regclass and a.attname=f.key and a.attnum>0 and not a.attisdropped join pg_catalog.pg_type t on t.oid=a.atttypid where (t.typcategory='S' or t.typname in('json','jsonb')) and to_jsonb(actual_row)->f.key is distinct from f.value)"
        result += fail_if('not exists(select 1 from public.' + table + ' actual_row where actual_row.' + key + '=' + lit(wanted[key]) + '::uuid and ' + present + ' and ' + projection + '=' + expected_projection + ' and ' + raw_exact + ')', 'exact_prepared_' + table + '_row_required')
    return result


def owner_receipt(manifest):
    receipt = load(BASE / 'owner-publication-acceptance.json')
    C.self_hash(receipt, 'acceptanceSha256')
    require(receipt['preparedPacketSha256'] == PREPARED_PACKET_SHA and receipt['acceptedPreparedPacketFileSha256'] == file_sha(LOCAL / 'review/frozen-preparation-packet.json'), 'Actual owner acceptance must bind original exact prepared packet as well as derived view')
    require(receipt['approved'] is True and all(receipt[k] == manifest[k] for k in ['manifestSha256', 'registrationSha256', 'configurationProposalSha256']), 'Exact real owner receipt required')
    require(receipt['scope'] == manifest['counts'] and isinstance(receipt['ownerDecision'], str) and receipt['ownerDecision'].strip(), 'Exact owner content/material/model scope required')
    require(receipt['schemaVersion'] == 'haiedu-armenian7-unit6-exact-owner-publication-acceptance-v1' and receipt['acceptedManifestFileSha256'] == file_sha(MANIFEST_PATH) and receipt['reviewedSourceCommit'] == REVIEWED_PREPARATION_COMMIT and isinstance(receipt['decisionContext'], str) and receipt['decisionContext'].strip(), 'Actual exact reviewed owner decision context required')
    for key in ['specificProductionContentChangesApproved', 'materialsAndLearningContractAccepted', 'modelConfigurationAccepted', 'individualManualReviewWaived', 'humanSpecialistReviewDeferred', 'recordingsDeferred', 'specificLiveSaveAndActivateApproved', 'normalVersionSpecificApprovalsApproved', 'sourcePublicationApproved', 'sourceMergeAfterRequiredCiApproved', 'privateTeacherTemplatesNotAssigned', 'additionalSkillsNotInitialGate']:
        require(receipt[key] is True, 'Actual bounded owner acceptance missing: ' + key)
    for key in ['independentSmeApproved', 'existingLearnerResetApproved', 'newRuntimeSchemaBrowserChangeIncluded']:
        require(receipt[key] is False, 'No human-SME/reset/new-runtime claim allowed: ' + key)
    return receipt


def qualified_local_helper():
    require(file_sha(LOCAL_HELPER) == LOCAL_HELPER_SHA256, 'Exact independently reviewed Unit6 local source adapter required')
    spec = importlib.util.spec_from_file_location('unit6_reviewed_local_adapter', LOCAL_HELPER)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module


def validate_prepared_packet():
    path = LOCAL / 'review/frozen-preparation-packet.json'; packet = load(path)
    C.self_hash(packet, 'manifestSha256')
    require(packet['manifestSha256'] == PREPARED_PACKET_SHA and packet['unit'] == 'ARM7-U06', 'Only the exact owner-reviewed prepared Unit6 packet is supported')
    require(packet['counts'] == {'questions': 69, 'guides': 10, 'outcomes': 8, 'components': 10, 'templates': 1, 'texts': 0, 'controls': 92}, 'Exact seven inventories required')
    require(len(packet['filesSha256']) == 369 and packet['ownerBankAcceptance'] is False and packet['humanSmeApproved'] is False and packet['publicationApproved'] is False and packet['productionTouched'] is False, 'Original technical preparation remains immutable, without inherited approval')
    snapshots = load(BASE / 'release-review/preparation-document-snapshots.json')
    require(snapshots['schemaVersion'] == 'haiedu-unit6-prepared-context-document-snapshots-v1' and snapshots['preparedSourceCommit'] == REVIEWED_PREPARATION_COMMIT and snapshots['preparedPacketSha256'] == PREPARED_PACKET_SHA and snapshots['candidateOrRuntimeOverrideAllowed'] is False, 'Exact historical context-document snapshot binding required')
    context = {r['originalWorkspaceRelativePath']: r for r in snapshots['rows']}
    for name, expected in packet['filesSha256'].items():
        current = (Path('/workspace') / name).resolve()
        require(current.is_relative_to('/workspace') and not current.is_symlink() and current.is_file(), 'Actual prepared dependency missing: ' + name)
        if file_sha(current) == expected:
            continue
        # Only these two living status documents may advance after preparation.
        require(current.is_relative_to(ROOT) and str(current.relative_to(ROOT)) in ['docs/project-status.md', 'docs/sprint-roadmap.md'] and name in context, 'Accepted content/runtime/source dependency changed: ' + name)
        row = context[name]; preserved = Path(row['snapshotPath']).resolve()
        require(preserved.is_relative_to(BASE / 'release-review/preparation-document-snapshots') and row['originalPath'] == str(current) and row['sha256'] == expected == file_sha(preserved), 'Historical context document was not preserved byte-exactly')
    refs = {'validation/manifest-preparation-0008.json': '642eb5f01dbd6c907e520d4ffc8eae84c1b72992e868c0afd9eee22ee2290511', 'validation/report-preparation-0008.json': '7982850ad891090fb79d146c97ce80f360e8f2b876bef16c872c7687e4e96b1c', 'review/independent-final-evidence-review.json': '52e4cb961b1288b5676b2d231e6a861a5d1bcfa8a8721809b20210377c9c2baf', 'review/independent-final-evidence-review.closure-confirmation-0001.json': '59ff78e13971328ff0f4e28001341844d603c0b26cce339efc32f31db489b738'}
    for name, digest in refs.items():
        require(file_sha(LOCAL / name) == digest, 'Actual complete Unit6 preparation/independent evidence changed: ' + name)
    report = load(LOCAL / 'validation/report-preparation-0008.json')
    require(report['unit'] == 'ARM7-U06' and report['phase'] == 'preparation' and report['passed'] is True and report['blockers'] == [] and report['sourceManifestSha256'] == sha(load(LOCAL / 'validation/manifest-preparation-0008.json')), 'Actual complete preparation validator result required')
    return packet


def expected_publication_manifest():
    prepared = validate_prepared_packet()
    d, p = load(LOCAL / 'compiler-notes/registration.json'), load(LOCAL / 'compiler-notes/configuration-proposal.json')
    freeze = load(LOCAL / 'local-compilation-inputs.json'); qa = load(LOCAL / 'integration/qa-input.json')
    codes = {x['id']: x['code'] for x in qa['rows']['items']}
    view = {'schemaVersion': 'haiedu-armenian7-unit6-publication-review-manifest-v1', 'unit': 'ARM7-U06', 'preparedPacketSha256': prepared['manifestSha256'], 'preparedPacketFileSha256': file_sha(LOCAL / 'review/frozen-preparation-packet.json'), 'reviewedPreparationCommit': REVIEWED_PREPARATION_COMMIT, 'counts': COUNTS, 'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'], 'curriculum': {k: d['ids'][k] for k in ['subject', 'programme', 'grade', 'framework', 'textbook', 'sourceDocuments', 'runtime', 'unit', 'release']}, 'sourceMapSha256': file_sha(SOURCE_MAP), 'frozenInputsSha256': file_sha(LOCAL / 'local-compilation-inputs.json'), 'candidateFilesSha256': freeze['files'], 'focusedLocalEvidenceSha256': {n: file_sha(LOCAL / n) for n in ['integration/qa-input.json', 'integration/qa-results.json', 'integration/sql-typed-controls.json', 'integration/journey-result.json', 'integration/journey-continuation-result.json', 'integration/actual-browser-result.json', 'integration/sql-verification.json', 'integration/sql-independent-readback.json', 'integration/owned-cleanup-independent.json', 'integration/run-exit.json']}, 'fullPreparation': {n: {'path': str(LOCAL / n), 'sha256': file_sha(LOCAL / n)} for n in ['validation/manifest-preparation-0008.json', 'validation/report-preparation-0008.json', 'review/independent-final-evidence-review.json', 'review/independent-final-evidence-review.closure-confirmation-0001.json', 'PREPARATION-CLOSED.json']}, 'itemVersions': [{'itemId': v['item_id'], 'versionId': v['id'], 'versionNo': v['version_no'], 'snapshotSha256': sha(v['snapshot'])} for v in sorted(qa['rows']['item_versions'], key=lambda v: codes[v['item_id']])], 'guideVersions': [{'id': g['id'], 'versionNo': g['version_no'], 'fingerprint': g['fingerprint']} for g in sorted(qa['rows']['unit_material_versions'], key=lambda g: g['material_key'])], 'ownerAcceptanceImplied': False, 'humanSmeApproved': False, 'publicationExecutionImplied': False}
    view['manifestSha256'] = sha(view)
    require(view['manifestSha256'] == MANIFEST, 'Derived publication view differs from exact accepted prepared packet')
    return view


def source_currentness():
    currency = load(BASE / 'source-currentness/fresh-currentness.json'); C.fresh(currency['checkedAtUtc'], 'Actual official source currentness')
    require(currency['schemaVersion'] == 'haiedu-armenian7-unit6-source-currentness-v1' and currency['unit'] == 'ARM7-U06' and currency['passed'] is True and currency['productionWrites'] is False and currency['textbookBytesRehashedAndUnchanged'] is True, 'Actual detailed Unit6 source currentness required')
    raw = load(SOURCE_MAP); metadata = {x['name']: x for x in raw['retainedOfficialMetadata']}; names = {'programme': 'programme-consolidated', 'subjectStandard': 'standard-latest', 'nationalFramework': 'framework-latest'}
    require(len(currency['sources']) == 3 and {x['source'] for x in currency['sources']} == set(names), 'Complete three official sources required')
    require(currency['counts']['officialHtmlGets'] == 3 and currency['counts']['annexDownloads'] == currency['counts']['bookDownloads'] == 0 and currency['counts']['retainedDocxRehashes'] == 2 and currency['counts']['htmlBytes'] == sum(x['bytes'] for x in currency['sources']), 'Exact qualified retrieval/rehash scope required')
    for row in currency['sources']:
        expected = metadata[names[row['source']]]; html = (BASE / 'source-currentness' / row['htmlRetained']).resolve(); C.fresh(row['checkedAt'], 'Actual fresh official HTML')
        require(html.is_relative_to(BASE / 'source-currentness') and row['passed'] is True and row['httpStatus'] == 200 and row['sha256'] == row['expectedQualifiedSha256'] == expected['sha256'] == file_sha(html) and html.stat().st_size == row['bytes'] and row['sameQualifiedHtmlBytes'] is True and row['activeTextPresent'] is True and row['legalActMarkersPresent'] is True and row['qualifiedStatus'] in expected['activeStatus'] and row['url'] == expected['url'], 'Actual unchanged authoritative HTML required: ' + row['source'])
        if row['annex'] is not None:
            annex = row['annex']; key = 'programme-current.docx' if row['source'] == 'programme' else 'standard-current.docx'; primary = raw['sourceFiles'][key]; path = Path(primary['path'])
            require(Path(annex['retainedPath']) == path and annex['retainedSha256'] == annex['expectedSha256'] == primary['sha256'] == file_sha(path) and annex['retainedBytes'] == path.stat().st_size == primary['bytes'] and annex['exactCurrentContentAddressedLinkPresent'] is True and annex['downloaded'] is False, 'Actual retained exact linked primary DOCX required')
    require(file_sha(Path(raw['textbookSource']['path'])) == raw['textbookSource']['sha256'], 'Reviewed textbook bytes changed')
    return currency


def unit6_contract(d, p):
    """Exact subject extension; no shared runtime/scoring or new readiness rule."""
    local = qualified_local_helper(); freeze = load(LOCAL / 'local-compilation-inputs.json'); source, path = local.adapted_source(LOCAL, freeze)
    component_map = local.validate_component_contract(load(LOCAL / 'unit6-component-contract.json'), source, path, LOCAL)
    t = d['tables']; require(len(t['items']) == 69 and len(t['item_options']) == 240 and len(t['unit_material_versions']) == 10 and len(t['item_template_remediation_guides']) == 62, 'Exact69/240/10/62 authored content scope required')
    require(sum(x['item_type'] == 'single_choice' for x in t['items']) == 60 and sum(x['item_type'] == 'typed_fields' for x in t['items']) == 9, 'Exact60choice/9finite scope required')
    require(set(p['policies']) == {'diagnostic', 'practice'} and p['tables']['runtime_builds'] == [], 'No Mastery/Review/runtime insertion allowed')
    initial = [d['ids']['skills'][code] for code in INITIAL_COMPONENTS]; all_skills = [d['ids']['skills'][code] for code in COMPONENTS]
    diagnostic, practice = p['policies']['diagnostic'], p['policies']['practice']
    require(diagnostic['plannedQuestionCount'] == 7 and diagnostic['deliveredSkillIds'] == initial and diagnostic['questionCountBySkill'] == {k: 1 for k in initial}, 'Only seven explicit mandatory-content initial components allowed')
    require(practice['plannedQuestionCount'] == 8 and practice['deliveredSkillIds'] == all_skills and all('readinessSkillIds' not in x and 'minimumPercent' not in x and 'minimumCorrectBySkill' not in x for x in p['policies'].values()), 'Completion-only entry and all10 Practice components required')
    require([r['skill_code_snapshot'] for r in t['curriculum_release_skills']] == COMPONENTS, 'All10 editorial component snapshots in exact order required')
    for row in t['curriculum_release_skills']:
        code = row['skill_code_snapshot']; note = json.loads(row['rationale_snapshot']); expected = component_map[code]
        for k in ['initiallyGated', 'automaticFullOutcomeAttainment', 'sourceOutcomeLevel', 'outcomeRequirementLevel', 'contentRequirementLevel', 'primaryOutcomeCoverageCredit', 'primaryOutcomeRelation']:
            require(note[k] == expected[k], 'Exact mixed/supporting/mandatory/additional component metadata required: ' + code + ':' + k)
        kind = 'editorial_supporting_only' if not expected['primaryOutcomeCoverageCredit'] else ('additional_only' if expected['outcomeRequirementLevel'] == 'additional' else 'partial_mandatory_scope')
        require(row['disposition_snapshot'] == kind == note['kind'], 'Supporting-only voice/compound routes must receive no mandatory-credit promotion')
        require([x['outcomeKey'] for x in note['programmeTrace']] == expected['programmeOutcomeKeys'] and [x['internalLocatorId'] for x in note['contentTrace']] == expected['contentLocatorKeys'], 'Exact source outcome/content trace arrays required')
    outcomes = source['firstOfficialTopic']['mandatoryOutcomes'] + source['firstOfficialTopic']['additionalOutcomes']; codes = [None] * 5 + ['1․', '2․', '3․']
    require([o['printedIdentifier'] for o in outcomes] == codes and [r['official_code'] for r in t['learning_outcomes']] == codes and [r['official_code_snapshot'] for r in t['curriculum_release_outcomes']] == codes, 'Retain five literal null mandatory codes and all three printed additional identifiers')
    require(len(t['learning_outcome_normative_mappings']) == len(t['curriculum_release_outcomes']) == 8, 'All8 outcomes and explicit partial normative links required')
    for i, outcome in enumerate(outcomes):
        row, snapshot = t['learning_outcomes'][i], t['curriculum_release_outcomes'][i]; link = next(x for x in t['learning_outcome_normative_mappings'] if x['learning_outcome_id'] == row['id']); alignment = outcome['editorialNormativeAlignment']
        require(row['statement_hy'] == snapshot['statement_hy_snapshot'] == outcome['verbatim'] and row['requirement_level'] == snapshot['requirement_level_snapshot'] == ('mandatory' if i < 5 else 'additional'), 'Exact literal Unit6 source wording/levels required')
        require(link['framework_references'] == snapshot['framework_references_snapshot'] == outcome['currentNationalFrameworkReferences'] and link['subject_standard_references'] == snapshot['subject_standard_references_snapshot'] == outcome['subjectStandardReferences'], 'Every explicit derived national/annual reference must remain exact')
        for value in [row['source_transcription_notes'], snapshot['source_transcription_notes_snapshot'], snapshot['mapping_notes_snapshot'], link['mapping_notes']]:
            require(json.loads(value)['editorialNormativeAlignment'] == alignment, 'Every snapshot must retain source-bound partial alignment and limits')
    tasks = load(LOCAL / 'compiler-notes/optional-teacher-task-definitions.json'); require(len(tasks['tasks']) == 1, 'Only one private unassigned feedback template retained')


def validate_inputs(approved):
    require(not BASE.is_symlink() and not BASE.resolve().is_relative_to(ROOT), 'Protected publication output must be outside Git')
    manifest, local_d, local_p = load(MANIFEST_PATH), load(LOCAL / 'compiler-notes/registration.json'), load(LOCAL / 'compiler-notes/configuration-proposal.json')
    C.self_hash(manifest, 'manifestSha256'); C.self_hash(local_d, 'registrationSha256'); C.self_hash(local_p, 'proposalSha256')
    require(manifest == expected_publication_manifest(), 'Exact lossless accepted Unit6 publication view differs')
    require(local_d['registrationSha256'] == manifest['registrationSha256'] and local_p['proposalSha256'] == manifest['configurationProposalSha256'], 'Reviewed registration/configuration changed')
    require(local_d['ids'] == local_p['ids'] and all(local_d['ids'][k] == value for k, value in manifest['curriculum'].items()), 'Reviewed identities changed')
    for name, digest in {**manifest['candidateFilesSha256'], **manifest['focusedLocalEvidenceSha256']}.items():
        path = (LOCAL / name).resolve(); require(path.is_relative_to(LOCAL) and file_sha(path) == digest, 'Accepted candidate/local evidence changed: ' + name)
    preflight = load(BASE / 'production-preflight.json')
    readback = C.normalize_readback(load(BASE / 'production/preflight-readback.json'))
    require('previousVersions' in readback['authoringCatalogue'], 'Root actual full authoring catalogue required')
    readback['previousVersions'] = sorted(readback['authoringCatalogue']['previousVersions'], key=lambda row: row['id'])
    metadata = load(BASE / 'model-source-metadata.json')
    execution = load(BASE / 'production/preflight-execution-binding.json')
    C.fresh(execution['executedAt'], 'Actual root read-only preflight execution')
    require(execution['projectRef'] == 'xzyjvwiiibuarpotppid' and execution['connector'] == 'supabase.execute_sql' and execution['readOnlyExecuted'] is True and execution['querySha256'] == file_sha(BASE / 'production/preflight.sql') and execution['resultFileSha256'] == file_sha(BASE / 'production/preflight-readback.json'), 'Actual read-only preflight execution binding required')
    C.fresh(preflight['capturedAt'], 'Actual production preflight'); C.fresh(readback['capturedAt'], 'Actual production readback')
    require(preflight['projectRef'] == readback['projectRef'] == 'xzyjvwiiibuarpotppid' and preflight['applicationTables'] == readback['applicationTables'] == 152, 'Current production project/catalogue required')
    require(preflight['productionWrites'] is False and metadata['provenance']['productionWrites'] is False, 'Preflight must be read-only')
    require(preflight['actor']['valid'] and readback['actorValid'] and preflight['baselineCurrent'] and preflight['academicActive'], 'Existing protected actor/model/lifecycle required')
    require(preflight['unit6IdentityPresent'] is False and readback['unit6IdentityPresent'] is False and all(preflight['existingUnit' + str(n) + 'Preserved'] is True for n in PRIOR_UNIT_NUMBERS), 'Unit6 must be absent and all five earlier units retained')
    table_names = readback['applicationTableNames']
    require(len(table_names) == len({(x['schema'], x['table']) for x in table_names}) == 152 and table_names == sorted(table_names, key=lambda x: (x['schema'], x['table'])) and all(x['schema'] in ['public', 'private'] and re.fullmatch('[a-z_][a-z_0-9]*', x['table']) for x in table_names), 'Actual full152 table inventory required')
    require(preflight['applicationTableNamesFingerprint'] == readback['applicationTableNamesFingerprint'] == hashlib.md5(','.join(x['schema'] + '.' + x['table'] for x in table_names).encode()).hexdigest(), 'Actual catalogue names fingerprint differs')
    require(preflight['applicableArmenianItems'] == preflight['applicableArmenianVersions'] == PRIOR_VERSIONS, 'Previous complete Armenian bank changed')
    proofs = {name: C.root_proof(preflight[name]) for name in ['bankProof', 'sqlSourceVerification', 'runtimeSourceVerification']}
    for name, proof in proofs.items():
        C.fresh(proof['capturedAt'], 'Actual root ' + name)
        require(proof.get('productionWrites', preflight['productionWrites']) is False, 'Read-only root proof required: ' + name)
    bank = proofs['bankProof']
    require(bank['sourceReadbackSha256'] == file_sha(BASE / 'production/preflight-readback.json') and bank['priorAuthoringCatalogueSha256'] == file_sha(LOCAL / 'review/live-catalogue.json') and bank['priorWholeBankReviewSha256'] == file_sha(LOCAL / 'author-comparison.json') and bank['currentApplicableArmenianItems'] == bank['currentApplicableArmenianVersions'] == PRIOR_VERSIONS and bank['equivalentMappedSkills'] == 0 and bank['allComparisonArraysExactlyUnchanged'] and bank['all226PrivateOriginalVersionsCurrent'] and bank['all38PrivateGuideVersionsCurrent'], 'Fresh whole-applicable-bank scope mismatch')
    require(proofs['sqlSourceVerification']['sourceReadbackSha256'] == bank['sourceReadbackSha256'] and proofs['runtimeSourceVerification']['runtimeDeploymentRequired'] is False and len(proofs['runtimeSourceVerification']['functions']) == 15 and len(proofs['runtimeSourceVerification']['sourceFiles']) == 44, 'Actual current SQL/runtime source scope mismatch')
    source_currentness()
    require(preflight['bankMappingFingerprints'] == readback['bankMappingFingerprints'] and set(preflight['bankMappingFingerprints']) == set(C.BANK_METADATA_PROJECTIONS), 'Current full corpus/mapping projections required')
    require(all(C.md5(readback[k]) == preflight['bankMappingFingerprints'][k] for k in C.BANK_METADATA_PROJECTIONS), 'Actual catalogue/mapping fingerprints differ')
    catalogue = load(LOCAL / 'review/live-catalogue.json')
    for key in ['subjects', 'skillMetadata', 'outcomeMetadata', 'directLinks', 'reconciledLinks', 'previousVersions', 'existingProgramme', 'existingSubject', 'existingTextbook', 'existingSources', 'armenianUnits', 'existingReleases']:
        require(readback['authoringCatalogue'][key] == catalogue[key], 'Fresh complete compared catalogue changed: ' + key)
    require(len(readback['previousVersions']) == len({x['id'] for x in readback['previousVersions']}) == PRIOR_VERSIONS and readback['previousVersions'] == sorted(catalogue['previousVersions'], key=lambda row: row['id']), 'Previously compared immutable five-unit history changed')
    guide_catalogue = load(LOCAL / 'review/live-guide-catalogue.json')
    require(readback['previousGuideVersions'] == guide_catalogue['guides'] and len(readback['previousGuideVersions']) == 38, 'Fresh all38 prior guide metadata rows differ from exact retained comparison')
    for key in ['learnerSessions', 'learnerAnswers']:
        require(preflight[key] == readback[key] and type(preflight[key]) is int and preflight[key] >= 0, 'Actual learner before-state differs')
    require(C.normalize_release_rows(readback['existingReleaseStatuses']) == preflight['existingReleaseStatuses'], 'All existing releases must remain pinned')
    for table, rows in local_d['preservation']['requiredExistingIdentities'].items():
        if table not in REGISTRY_TABLES:
            # Prior protected content stays private; exact226 immutable version
            # fingerprints and the root whole-bank proof qualify it. SQL also
            # guards all152 actual old table projections around every mutation.
            continue
        actual = preflight['sharedRegistryRows'].get(table, [])
        if table == 'curriculum_releases':
            actual = preflight['existingReleaseStatuses']
        require(all(any(all(found.get(k) == v for k, v in row.items()) for found in actual) for row in rows), 'Current existing Armenian identity missing: ' + table)
    runtime = metadata['runtimeReference']
    require(runtime['id'] == local_d['ids']['runtime'] == readback['runtime']['id'] and runtime['source_commit'] == readback['runtime']['source_commit'] and runtime['actualRuntimeFingerprint'] == readback['runtime']['snapshot_fingerprint'], 'Current unchanged production runtime required')
    require(metadata['provenance']['sourceReadbackSha256'] == file_sha(BASE / 'production/preflight-readback.json'), 'Fresh metadata must bind actual readback')
    require(local_p['baselineReference']['id'] == metadata['baseline']['id'] and local_p['baselineReference']['fingerprint'] == metadata['baseline']['snapshot_fingerprint'] and local_p['academicReference']['id'] == metadata['academic']['id'], 'Rehearsed baseline/lifecycle changed')
    require(all(readback['baselineRow'][k] == v for k, v in metadata['baseline'].items()) and all(readback['academicRow'][k] == v for k, v in metadata['academic'].items()) and readback['academicRow']['status'] == 'active', 'Actual model/lifecycle metadata mismatch')
    require(local_p['tables']['learning_model_configurations'][0]['configuration_kind'] == 'candidate' and local_p['tables']['learning_model_runtime_bindings'][0]['status'] == 'inactive', 'Only candidate origin and inactive binding may be prepared')
    for field in ['hinting', 'mastery', 'practice', 'recentRecovery']:
        require(local_p['tables']['learning_model_configurations'][0]['configuration'][field] == readback['baselineRow']['configuration'][field], 'Neutral learning behavior changed: ' + field)
    require(local_p['tables']['learning_model_configurations'][0]['configuration']['recommendation']['corePolicy'] == readback['baselineRow']['configuration']['recommendation']['corePolicy'], 'Neutral recommendation changed')
    unit6_contract(local_d, local_p)
    qa = load(LOCAL / 'integration/qa-input.json')
    require([{'itemId': x['item_id'], 'versionId': x['id'], 'versionNo': x['version_no'], 'snapshotSha256': sha(x['snapshot'])} for x in sorted(qa['rows']['item_versions'], key=lambda x: next(i['code'] for i in qa['rows']['items'] if i['id'] == x['item_id']))] == manifest['itemVersions'], 'Exact69 reviewed immutable snapshot fingerprints required')
    require([{'id': x['id'], 'versionNo': x['version_no'], 'fingerprint': x['fingerprint']} for x in sorted(qa['rows']['unit_material_versions'], key=lambda x: x['material_key'])] == manifest['guideVersions'], 'Exact10 reviewed guide fingerprints required')
    for name in C.SQL_FUNCTIONS:
        require(re.fullmatch('[a-f0-9]{32}', readback['sqlImplementationHashes'][name]), 'Current SQL implementation hash required')
    typed = readback['freshTypedFunctions']
    require(len(typed) == 5 and {x['signature'] for x in typed} == set(TYPED_FUNCTIONS), 'All five actual typed implementations and attributes required')
    for row in typed:
        require(re.fullmatch('[a-f0-9]{32}', readback['sqlImplementationHashes'][row['signature']]) and row['volatility'] in ['i', 's', 'v'] and type(row['securityDefiner']) is bool and (row['configuration'] is None or isinstance(row['configuration'], list)) and all(row[k] is False for k in ['anonCanExecute', 'authenticatedCanExecute', 'serviceCanExecute']), 'Actual freshly qualified private typed definition/attributes/closed grants required')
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
        row['notes'] = 'Exact owner-bounded Unit6 inactive publication preparation; existing formal programme/source/book and all five earlier units retained; no human SME/full-outcome or school-mark claim.'
    d['tables']['curriculum_reconciliation_runs'][0]['reconciliation_key'] = 'armenian7_unit06_pilot_20261205'
    d['tables']['curriculum_releases'][0].update(release_key='armenian7_unit06_learning_pilot_v1', version_label='Հայոց լեզու 7. Բայ · ուսումնական փորձնական թողարկում v1')
    for value in [d, p]:
        value.update(localOnly=False, productionAuthorized=bool(receipt), productionWritesExecuted=False, preparationMode='publication-approved-inactive-imports' if receipt else 'publication-review-only-refusing')
    d['historicalLocalOriginMetadata'] = 'Unchanged item/version/guide/blueprint local fields record authored origin, not current execution authority; exact owner receipt separately binds this publication.'
    p['runtimeReference'] = copy.deepcopy(metadata['runtimeReference'])
    model = p['tables']['learning_model_configurations'][0]
    model.update(model_key='armenian7_u06_learning_only_pilot', version_label='Հայոց լեզու 7․ Բայ · ուսումնական կազմաձև v1')
    model['deployment_manifest'].update(localOnly=False, productionAuthorized=bool(receipt), publicationPreparation=True)
    model['deployment_manifest']['authority'] = {'ownerPublicationAcceptance': bool(receipt), 'productionApproval': bool(receipt), 'humanSmeApproved': False, 'recordings': 'deferred', 'reviewManifestSha256': load(MANIFEST_PATH)['manifestSha256']}
    if receipt:
        model['configuration_kind'] = 'approved'
        model['deployment_manifest']['ownerPublicationAcceptance'] = receipt
    model['notes'] = 'Exact accepted unchanged model body; approved only on first insertion when authorized, never promoted in place. Binding inactive; human SME/calibration not claimed.'
    p['tables']['learning_model_runtime_bindings'][0]['binding_key'] = 'armenian7_u06_learning_only_pilot'
    p['tables']['learning_model_runtime_bindings'][0]['notes'] = 'Inactive Unit6 binding to unchanged existing runtime; activation requires separately qualified current production QA and source receipts.'
    allowed = ['/curriculum_reconciliation_runs/0/notes', '/curriculum_reconciliation_runs/0/reconciliation_key', '/curriculum_releases/0/notes', '/curriculum_releases/0/release_key', '/curriculum_releases/0/version_label']
    provenance_keys = ['localOnly', 'publicationPreflightSha256', 'publicationSourceReadbackSha256', 'publicationSourceCurrentnessSha256', 'ownerPublicationAcceptanceSha256']
    if receipt:
        provenance_keys.append('productionAuthorized')
    allowed += ['/' + table + '/0/source_snapshot/' + key for table in ['curriculum_reconciliation_runs', 'curriculum_releases'] for key in provenance_keys]
    require(sorted(C.differences(local_d['tables'], d['tables'])) == sorted(allowed), 'Only enumerated publication provenance deltas allowed')
    require({k: v for k, v in model.items() if k not in ['configuration_kind', 'deployment_manifest', 'notes', 'model_key', 'version_label']} == {k: v for k, v in local_p['tables']['learning_model_configurations'][0].items() if k not in ['configuration_kind', 'deployment_manifest', 'notes', 'model_key', 'version_label']}, 'Unlisted model field delta')
    require({k: v for k, v in p['tables']['learning_model_runtime_bindings'][0].items() if k not in ['binding_key', 'notes']} == {k: v for k, v in local_p['tables']['learning_model_runtime_bindings'][0].items() if k not in ['binding_key', 'notes']}, 'Unlisted binding field delta')
    require([o['official_code'] for o in d['tables']['learning_outcomes']] == [None] * 5 + ['1․', '2․', '3․'] and [o['official_code_snapshot'] for o in d['tables']['curriculum_release_outcomes']] == [None] * 5 + ['1․', '2․', '3․'], 'Mandatory canonical/snapshot printed codes must remain null, never string None')
    require(d['ids'] == local_d['ids'] and d['versionAttachments'] == local_d['versionAttachments'], 'Identity/version delta forbidden')
    require(all(rows == local_d['tables'][table] for table, rows in d['tables'].items() if table not in ['curriculum_reconciliation_runs', 'curriculum_releases']), 'Authored content delta forbidden')
    require(model['configuration'] == local_p['tables']['learning_model_configurations'][0]['configuration'] and p['policies'] == local_p['policies'], 'Model/scoring/policy body changed')
    require(all(rows == local_p['tables'][table] for table, rows in p['tables'].items() if table not in ['learning_model_configurations', 'learning_model_runtime_bindings']), 'Pool/form/blueprint membership changed')
    unit6_contract(d, p)
    d['registrationSha256'] = sha({k: v for k, v in d.items() if k != 'registrationSha256'})
    p['proposalSha256'] = sha({k: v for k, v in p.items() if k != 'proposalSha256'})
    return d, p


def previous_version_projection(ids):
    normalized = "jsonb_set(jsonb_set(jsonb_set(to_jsonb(v)-array['created_at','updated_at'],'{snapshot,item}',(to_jsonb(v)#>'{snapshot,item}')-array['created_at','updated_at']),'{snapshot,answerKey}',(to_jsonb(v)#>'{snapshot,answerKey}')-array['created_at','updated_at']),'{snapshot,options}',coalesce((select jsonb_agg(o.value-array['created_at','updated_at'] order by o.ordinality) from jsonb_array_elements(to_jsonb(v)#>'{snapshot,options}') with ordinality o(value,ordinality)),'[]'::jsonb))"
    return "(select jsonb_agg(jsonb_build_object('id',v.id,'itemId',v.item_id,'versionNo',v.version_no,'fingerprint',md5(" + normalized + "::text)) order by v.id) from public.item_versions v join public.items i on i.id=v.item_id join public.skills k on k.id=i.skill_id where k.subject_id=" + lit(ids['subject']) + '::uuid and i.id not in (' + C.values(x['item'] for x in ids['items'].values()) + '))'


def production_guard(d, p, preflight, readback):
    ids = d['ids']; new_skills = C.values(ids['skills'].values()); new_items = C.values(x['id'] for x in d['tables']['items'])
    result = fail_if("nullif(current_setting('haiedu.owned_local_content_rehearsal',true),'') is not null", 'owned_local_context_forbidden_for_publication')
    result += fail_if("nullif(current_setting('haiedu.owned_local_dsn_verified',true),'') is not null", 'owned_local_dsn_context_forbidden_for_publication')
    result += fail_if("clock_timestamp()>" + lit(preflight['capturedAt']) + "::timestamptz+interval '24 hours'", 'fresh_production_preflight_required')
    source_checked_at = load(BASE / 'source-currentness/fresh-currentness.json')['checkedAtUtc']
    result += fail_if("clock_timestamp()>" + lit(source_checked_at) + "::timestamptz+interval '24 hours'", 'fresh_official_source_currentness_required')
    result += fail_if("(select count(*) from pg_tables where schemaname in('public','private'))<>152", 'full_current_152_table_catalogue_required')
    result += fail_if("(select md5(string_agg(schemaname||'.'||tablename,',' order by schemaname,tablename)) from pg_tables where schemaname in('public','private')) is distinct from " + lit(preflight['applicationTableNamesFingerprint']), 'full_current_table_inventory_changed')
    result += fail_if("not exists(select 1 from public.profiles where id=" + lit(preflight['actor']['id']) + "::uuid and role::text='admin' and account_status='active' and master_admin_protected_at is not null)", 'existing_protected_administrative_actor_required')
    result += exact_rows('runtime_builds', [readback['runtime']]) + exact_rows('academic_mastery_policy_versions', [readback['academicRow']]) + exact_rows('learning_model_configurations', [readback['baselineRow']])
    for table, rows in preflight['sharedRegistryRows'].items():
        result += exact_rows(table, rows)
    result += exact_rows('curriculum_releases', preflight['existingReleaseStatuses'])
    for number in PRIOR_UNIT_NUMBERS:
        result += fail_if("not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit' + str(number) + 'Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production'))", 'existing_unit' + str(number) + '_active_release_required')
    for table, count in [('learning_sessions', preflight['learnerSessions']), ('attempts', preflight['learnerAnswers'])]:
        result += fail_if('(select count(*) from public.' + table + ')<>' + str(count), 'existing_learner_before_state_changed')
    result += fail_if('exists(select 1 from public.learning_sessions where curriculum_release_id=' + lit(ids['release']) + '::uuid)', 'new_release_must_have_no_sessions')
    # The preexisting Armenian SUBJECT is retained. Only new Unit6 contributions
    # to its count projection are excluded, never the whole subject or programme.
    projections = copy.deepcopy(C.BANK_METADATA_PROJECTIONS)
    projections['subjects'] = projections['subjects'].replace('where k.subject_id=s.id)', 'where k.subject_id=s.id and k.id not in (' + new_skills + '))')
    projections['skillMetadata'] = projections['skillMetadata'][:-1] + ' where k.id not in (' + new_skills + '))'
    projections['outcomeMetadata'] = projections['outcomeMetadata'][:-1] + ' where o.id not in (' + C.values(ids['outcomes'].values()) + '))'
    for name in ['directLinks', 'reconciledLinks']:
        projections[name] = projections[name][:-1] + ' where m.skill_id not in (' + new_skills + '))'
    for name, expression in projections.items():
        result += fail_if('md5(' + expression + '::text) is distinct from ' + lit(preflight['bankMappingFingerprints'][name]), 'whole_existing_bank_mapping_metadata_changed')
    result += fail_if(previous_version_projection(ids) + ' is distinct from ' + jsql(readback['previousVersions']), 'compared_five_earlier_units_immutable_versions_changed')
    old_guides = "(select jsonb_agg(jsonb_build_object('id',m.id,'materialKey',m.material_key,'versionNo',m.version_no,'fingerprint',m.fingerprint,'status',m.status) order by m.id) from public.unit_material_versions m where m.subject_program_id=" + lit(ids['programme']) + "::uuid and m.kind='guide' and m.id not in (" + C.values(ids['materials'].values()) + '))'
    result += fail_if(old_guides + ' is distinct from ' + jsql(readback['previousGuideVersions']), 'all38_previous_guide_versions_changed')
    # Subject extension freshness guard: retain the qualified publication
    # entrypoints and every freshly qualified typed implementation, without
    # modifying the canonical helper, SQL functions, ACLs, or policy engine.
    for name in dict.fromkeys([*C.SQL_FUNCTIONS, *TYPED_FUNCTIONS]):
        result += fail_if('md5(pg_get_functiondef(to_regprocedure(' + lit(name) + '))) is distinct from ' + lit(readback['sqlImplementationHashes'][name]), 'current_sql_implementation_changed')
    for row in readback['freshTypedFunctions']:
        configuration = 'null' if row['configuration'] is None else jsql(row['configuration'])
        attrs = 'p.provolatile=' + lit(row['volatility']) + ' and p.prosecdef=' + str(row['securityDefiner']).lower() + ' and to_jsonb(p.proconfig) is not distinct from ' + configuration
        for role, key in [('anon', 'anonCanExecute'), ('authenticated', 'authenticatedCanExecute'), ('service_role', 'serviceCanExecute')]:
            attrs += ' and has_function_privilege(' + lit(role) + ',p.oid,\'execute\')=' + str(row[key]).lower()
        result += fail_if('not exists(select 1 from pg_catalog.pg_proc p where p.oid=to_regprocedure(' + lit(row['signature']) + ') and ' + attrs + ')', 'current_typed_attributes_or_privileges_changed')
    result += fail_if("md5(pg_get_functiondef(to_regprocedure('public.version_template_remediation_guide()'))) is distinct from " + lit(preflight['remediationVersionTriggerHash']), 'template_help_trigger_definition_changed')
    return result


def publication_preservation_predicates(d, p):
    """Exact new Unit6 records only, shared with the later restoration scope."""
    predicates = C.preservation_predicates(d, p)
    item_ids = C.values(x['id'] for x in d['tables']['items'])
    for table in ['item_qa_runs', 'item_reviews']:
        predicates['public.' + table] = 'item_id not in (' + item_ids + ')'
    for table in ['public.curriculum_release_gate_checks', 'public.assessment_policy_bindings', 'private.active_curriculum_release_units']:
        predicates[table] = 'curriculum_release_id<>' + lit(d['ids']['release'])
    return predicates


def guarded(body, d, p, preflight, readback, approved, rollback=False):
    predicates = publication_preservation_predicates(d, p)
    aggregate = "select jsonb_build_object('rows',count(*),'md5',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),''))) from %I.%I r where %s"
    capture = "for inventory_table in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop preserve_predicate:=coalesce(preserve_predicates->>(inventory_table.schemaname||'.'||inventory_table.tablename),'true');execute format(" + lit(aggregate) + ",inventory_table.schemaname,inventory_table.tablename,preserve_predicate) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',inventory_table.schemaname,'table',inventory_table.tablename,'state',state));end loop;"
    return "begin;\nset local timezone='UTC';set local lock_timeout='5s';set local statement_timeout='90s';\ndo $publication$ declare inventory_table record;preserve_predicate text;preserve_predicates jsonb:=" + jsql(predicates) + ";state jsonb;inventory jsonb:='[]';before_rows jsonb;begin " + fail_if('not ' + str(approved).lower(), 'exact_owner_publication_approval_required') + production_guard(d, p, preflight, readback) + capture + 'before_rows:=inventory;' + body + "inventory:='[]';" + capture + fail_if('inventory is distinct from before_rows', 'preexisting_public_private_rows_changed') + 'end $publication$;\n' + ('rollback;\n' if rollback else 'commit;\n')


def inventory_projection(d, p, readback):
    predicates, parts = publication_preservation_predicates(d, p), []
    for row in readback['applicationTableNames']:
        schema, table = row['schema'], row['table']
        require(schema in ['public', 'private'] and re.fullmatch('[a-z_][a-z_0-9]*', table), 'Qualified actual inventory identifier required')
        parts.append('select ' + lit(schema) + ' as schema,' + lit(table) + ' as "table",jsonb_build_object(\'rows\',count(*),\'md5\',md5(coalesce(string_agg(md5(to_jsonb(r)::text),\'\' order by md5(to_jsonb(r)::text)),\'\'))) as state from ' + schema + '.' + table + ' r where ' + predicates.get(schema + '.' + table, 'true'))
    return '(select jsonb_agg(to_jsonb(inventory_entry) order by schema,"table") from (' + ' union all '.join(parts) + ') inventory_entry)'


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
    emit('000-preservation-baseline', '', False, "jsonb_build_object('schemaVersion','haiedu-production-old-row-inventory-v1','capturedAt',clock_timestamp(),'manifestSha256'," + lit(manifest['manifestSha256']) + ",'oldRows'," + inventory_projection(d, p, readback) + ')')
    skeleton = ['units', 'topics', 'curriculum_reconciliation_runs', 'curriculum_releases', 'curriculum_release_units', 'curriculum_release_reconciliations', 'learning_outcomes', 'learning_outcome_normative_mappings', 'curriculum_release_outcomes', 'skills', 'curriculum_release_skills', 'skill_curriculum_reconciliations', 'skill_outcome_curriculum_mappings', 'skill_outcomes', 'textbook_mappings']
    collision = fail_if("exists(select 1 from public.units where code='ARM7-U06' or id=" + lit(d['ids']['unit']) + '::uuid) or exists(select 1 from public.curriculum_releases where id=' + lit(d['ids']['release']) + '::uuid)', 'new_unit6_identity_collision')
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
    exact += fail_if('(select count(*) from public.items where skill_id in (' + C.values(d['ids']['skills'].values()) + '))<>' + str(manifest['counts']['questions']), 'exact_69_new_items_required')
    exact += fail_if('(select count(*) from public.item_versions where item_id in (' + C.values(i['id'] for i in d['tables']['items']) + '))<>' + str(manifest['counts']['questions']), 'exact_69_immutable_versions_required')
    exact += fail_if('exists(select 1 from public.item_reviews where item_id in (' + C.values(i['id'] for i in d['tables']['items']) + '))', 'draft_items_must_have_no_content_approvals')
    for a in d['versionAttachments']:
        exact += fail_if('not exists(select 1 from public.item_versions where id=' + lit(a['versionId']) + '::uuid and item_id=' + lit(a['itemId']) + "::uuid and version_no=1 and snapshot->'authoringReview'=" + jsql(a['context']) + " and snapshot-'authoringReview'=private.current_item_version_snapshot(item_id))", 'exact_current_immutable_version_required')
    emit('025-exact-draft-check', exact, False, "jsonb_build_object('manifestSha256'," + lit(manifest['manifestSha256']) + ",'exactDraftItems'," + str(manifest['counts']['questions']) + ",'guides'," + str(manifest['counts']['guides']) + ",'immutableVersions'," + str(manifest['counts']['questions']) + ")")
    emit('030-configuration-import', exact + ''.join(insert(t, rows) for t, rows in p['tables'].items() if rows))
    configured = exact + ''.join(exact_rows(t, rows) for t, rows in p['tables'].items() if rows)
    configured += fail_if('exists(select 1 from public.assessment_policy_bindings where curriculum_release_id=' + lit(d['ids']['release']) + '::uuid)', 'policy_binding_forbidden_before_activation')
    checkpoint = "jsonb_build_object('schemaVersion','haiedu-armenian7-unit6-inactive-readback-v1','manifestSha256'," + lit(manifest['manifestSha256']) + ",'capturedAt',clock_timestamp(),'releaseStatus',(select status from public.curriculum_releases where id=" + lit(d['ids']['release']) + "::uuid),'runtimeBindingStatus',(select status from public.learning_model_runtime_bindings where id=" + lit(d['ids']['runtimeBinding']) + "::uuid),'draftItems'," + str(manifest['counts']['questions']) + ",'draftGuides'," + str(manifest['counts']['guides']) + ",'startingForms',1,'itemsPerForm'," + str(manifest['counts']['startingSnapshot']) + ",'activePolicyBindings',0,'newLearnerSessions',0,'applicationTables',152)"
    emit('040-inactive-readback', configured, False, checkpoint)
    contract = C.fingerprint_contract(d, load(BASE / 'fingerprint-private-packet.json'), manifest, readback)
    save(out + '/fingerprint-contract.json', contract)
    proof = "jsonb_build_object('schemaVersion','haiedu-armenian7-production-fingerprint-proof-v1','kind','production-fingerprint-matched-private-packet','manifestSha256'," + lit(manifest['manifestSha256']) + ",'registrationSha256'," + lit(d['registrationSha256']) + ",'privatePacketSha256'," + lit(contract['privatePacketSha256']) + ",'contractSha256'," + lit(sha(contract)) + ",'capturedAt',clock_timestamp(),'current'," + C.fingerprint_projection(d, contract) + ')'
    emit('051-current-fingerprint-proof', configured, False, proof)
    save(out + '/publication-configuration.json', {'reviewManifestSha256': manifest['manifestSha256'], 'approvedModelFirstInsertOnly': approved, 'runtimeRowsInserted': 0, 'tables': p['tables']})
    save(out + '/sql-index.json', index)
    save(out + '/preservation-exclusions.json', {'exactNewRowsAndDerivedRowsOnly': publication_preservation_predicates(d, p), 'all152PublicPrivateTablesBeforeAfterEveryMutation': True, 'existingArmenianRegistryRowsAndUnits1Unit2Unit3Unit4Unit5Excluded': False, 'realLearnerOrInstitutionalRowsExcluded': False, 'learnerFenceExceptionsAllowed': False})
    return index


def ascii_sql_literal(value):
    """Unambiguous ASCII PostgreSQL Unicode literal; slash is always escaped.

    Unlike a JSON string, a SQL literal must not pass backslash sequences through
    another interpretation. Every slash becomes U&'\\005c', so even source text
    containing literal backslash-u/hex strings reconstructs exactly.
    """
    require(isinstance(value, str) and '\x00' not in value, 'NUL-free source string required')
    parts = []
    for char in value:
        point = ord(char)
        if char == "'":
            parts.append("''")
        elif char == '\\' or point < 32 or point > 126:
            parts.append('\\' + (format(point, '04x') if point <= 65535 else '+' + format(point, '06x')))
        else:
            parts.append(char)
    return "U&'" + ''.join(parts) + "'"


def prepare_transport():
    """Reuse qualified factor/reconstruction functions over REAL emitted files.

    This stage has no database interface. It is deliberately separate so actual
    receipt validation and source review precede one bounded syntax parse.
    """
    from pglast import parse_sql, parse_plpgsql, __version__
    manifest, local_d, local_p, preflight, readback, metadata, owner = validate_inputs(True)
    plan = load(BASE / 'publication-plan.json'); C.self_hash(plan, 'compilationSha256')
    require(plan['helperSha256'] == file_sha(Path(__file__)) and plan['reviewManifestSha256'] == EXACT_MANIFEST and plan['approvedInactiveImportsPrepared'] is True and plan['productionWritesExecuted'] is False, 'Actual exact offline compilation required')
    d, p = production_counterpart(local_d, local_p, preflight, metadata, owner)
    require(load(BASE / 'curriculum/registration.json') == d and load(BASE / 'configuration-proposal.json') == p, 'Compiled counterpart differs from actual validated inputs')
    modules = []
    for path, digest, name in [(IMPORT_FACTOR, IMPORT_FACTOR_SHA256, 'qualified_unit3_import_factor'), (ENVELOPE, ENVELOPE_SHA256, 'qualified_exact_do_wrapper')]:
        require(file_sha(path) == digest, 'Qualified transport utility changed: ' + name)
        spec = importlib.util.spec_from_file_location(name, path); module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); modules.append(module)
    factor, wrapper = modules
    # Only replace literal encoding. Qualified dictionary assembly, exact inner
    # MD5/SHA256 reconstruction and whole wrapper equality remain unchanged.
    wrapper.quote = ascii_sql_literal
    index = load(BASE / 'executable-imports/sql-index.json'); rows = []
    for entry in index:
        for rollback in ([False, True] if entry['mutating'] else [False]):
            folder = 'rollback' if rollback else 'sql'
            source = BASE / 'executable-imports' / folder / (entry['name'] + '.sql')
            original = source.read_text()
            require(file_sha(source) == entry['rollbackSha256' if rollback else 'sha256'], 'Reviewed emitted SQL changed: ' + source.name)
            blocks = list(wrapper.DO.finditer(original)); require(len(blocks) == 1, 'Exactly one original guarded anonymous DO required')
            block = blocks[0]; inner = block.group(0)
            dictionary, parts = factor.factor(inner)
            envelope = {'schemaVersion': 'haiedu-exact-do-envelope-dictionary-v1', 'originalSqlSha256': sha(original.encode()), 'originalDoSha256': sha(inner.encode()), 'originalDoMd5': hashlib.md5(inner.encode()).hexdigest(), 'prefix': original[:block.start()], 'suffix': original[block.end():], 'dictionary': dictionary, 'parts': parts}
            wrapped = wrapper.wrapper(envelope['prefix'], envelope['suffix'], dictionary, parts, envelope['originalDoMd5'])
            require(wrapped.isascii() and wrapper.reconstruct(wrapped, envelope) == original, 'Exact ASCII wrapper reconstruction required')
            parse_sql(original); parse_plpgsql(inner)
            parse_sql(wrapped); parse_plpgsql(wrapped[len(envelope['prefix']):len(wrapped) - len(envelope['suffix'])] if envelope['suffix'] else wrapped[len(envelope['prefix']):])
            payload = max(wrapper.payload_bytes(wrapped, ascii=x) for x in [False, True])
            require(payload < 1800000, 'Transport exceeds conservative1.8MB; no transaction splitting is allowed: ' + entry['name'])
            save('transport-imports/' + folder + '/' + source.name, wrapped)
            save('transport-imports/dictionaries/' + folder + '/' + entry['name'] + '.json', envelope)
            rows.append({'name': entry['name'], 'rollback': rollback, 'sourceSha256': file_sha(source), 'sha256': sha(wrapped.encode()), 'originalDoSha256': envelope['originalDoSha256'], 'originalDoMd5': envelope['originalDoMd5'], 'asciiOnly': True, 'fullOriginalBytesReconstructed': True, 'serializedPayloadBytes': payload, 'originalAndWrapperSqlPlpgsqlParsed': True, 'productionExecuted': False})
    proof = {'schemaVersion': 'haiedu-armenian7-unit6-import-transport-v1', 'passed': True, 'manifestSha256': EXACT_MANIFEST, 'publisherSha256': file_sha(Path(__file__)), 'publicationPlanSha256': file_sha(BASE / 'publication-plan.json'), 'qualifiedFactorSha256': IMPORT_FACTOR_SHA256, 'qualifiedWrapperSha256': ENVELOPE_SHA256, 'literalEncoding': 'explicit ASCII PostgreSQL U& literal; backslash escaped as Unicode code point005c', 'parser': __version__, 'queries': rows, 'newObjectsOrExtensions': False, 'transactionSplit': False, 'productionExecuted': False}
    save('transport-imports/transport-review.json', proof)
    print(js({'preparedOfflineOnly': True, 'transportQueries': len(rows), 'maximumSerializedPayloadBytes': max(x['serializedPayloadBytes'] for x in rows), 'productionExecuted': False}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--prepare-publication', action='store_true')
    mode.add_argument('--prepare-transport', action='store_true', help='Validate real receipts and existing emitted SQL, then losslessly envelope and parse only those actual files offline.')
    parser.add_argument('--approved-imports', action='store_true', help='Prepare only, after exact actual owner receipt; never execute.')
    args = parser.parse_args()
    if args.prepare_transport:
        require(not args.approved_imports, 'Transport validates existing approved compilation; no import-generation flag accepted')
        prepare_transport(); return
    manifest, local_d, local_p, preflight, readback, metadata, receipt = validate_inputs(args.approved_imports)
    d, p = production_counterpart(local_d, local_p, preflight, metadata, receipt)
    packet = C.expected_private_packet(d, local_d)
    save('curriculum/registration.json', d); save('configuration-proposal.json', p); save('identity-plan.json', d['ids']); save('fingerprint-private-packet.json', packet)
    save('optional-teacher-task-definitions.json', load(LOCAL / 'compiler-notes/optional-teacher-task-definitions.json'))
    save('bounded-review-manifest.json', manifest)
    for name in ['question-candidates.json', 'authored-materials.json', 'allocation-proposal.json', 'author-comparison.json']:
        save(name, (LOCAL / name).read_text())
    equivalent = {'passed': True, 'acceptedReviewManifestSha256': manifest['manifestSha256'], 'localRegistrationSha256': local_d['registrationSha256'], 'productionRegistrationSha256': d['registrationSha256'], 'localConfigurationSha256': local_p['proposalSha256'], 'productionConfigurationSha256': p['proposalSha256'], 'identityPlanUnchanged': True, 'questionRowsAndAllImmutableVersionAttachmentsUnchanged': True, 'guideDefinitionsUnchanged': True, 'policySnapshotsAndModelBodyUnchanged': True, 'existingFormalProgrammeSourcesBookUnits1Unit2Unit3Unit4Unit5ReusedWithoutUpdate': True, 'canonicalGuideFingerprintsMatchActualOwnedSql': manifest['counts']['guides'], 'registrationDeltaPaths': C.differences(local_d, d), 'configurationDeltaPaths': C.differences(local_p, p), 'localQaInputSha256': file_sha(LOCAL / 'integration/qa-input.json'), 'productionQaPassed': False, 'productionWritesExecuted': False}
    save('local-production-equivalence.json', equivalent)
    index = compile_imports(d, p, preflight, readback, manifest, args.approved_imports)
    result = {'schemaVersion': 'haiedu-armenian7-unit6-publication-compilation-v1', 'reviewManifestSha256': manifest['manifestSha256'], 'ownerReceiptSha256': file_sha(BASE / 'owner-publication-acceptance.json') if receipt else None, 'preflightSha256': file_sha(BASE / 'production-preflight.json'), 'preflightReadbackSha256': file_sha(BASE / 'production/preflight-readback.json'), 'sourceCurrentnessSha256': file_sha(BASE / 'source-currentness/fresh-currentness.json'), 'helperSha256': file_sha(Path(__file__)), 'qualifiedCanonicalHelperSha256': file_sha(PRIOR_HELPER), 'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'], 'counts': manifest['counts'], 'sqlFiles': len(index), 'mutatingBatches': sum(i['mutating'] for i in index), 'rollbackTwins': sum(i['mutating'] for i in index), 'approvedInactiveImportsPrepared': bool(receipt), 'productionWritesExecuted': False, 'activationSqlGenerated': False, 'next': ['Independent source/SQL parse and exact private content/equivalence review.', 'Root only: execute reviewed inactive imports with rollback rehearsals and current guards.', 'Read actual production draft fingerprints; require exact equality to known private packet, current normal QA and finite typed/material controls.', 'Prepare separate normal item approvals and activation from actual current results/source receipts. Publish template help via version1→2 while retaining exact content; never edit any of the five earlier units.', 'Keep Mastery/Review unbound, private teacher templates unassigned, recordings deferred; no learner reset, model promotion or new runtime.']}
    result['compilationSha256'] = sha(result); save('publication-plan.json', result)
    print(js({'preparedOfflineOnly': True, 'approvedInactiveImportsPrepared': bool(receipt), 'sqlFiles': len(index), 'productionWritesExecuted': False, 'compilationSha256': result['compilationSha256']}))


if __name__ == '__main__':
    main()
