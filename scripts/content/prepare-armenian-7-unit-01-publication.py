#!/usr/bin/env python3
"""Prepare the exact Armenian7 Unit1 publication packet OFFLINE; execute nothing.

Default output is preapproval review SQL. Every mutation unconditionally refuses
before writes. --executable-imports requires a later exact bounded owner receipt,
fresh production metadata, and the same immutable manifest. It only prepares
inactive imports/configuration, never QA approvals or activation SQL. No database,
network, source push, deployment, local marker setting, or approval is performed.
Private output is separate from the frozen owned-local rehearsal. The caller
owns production/ and source-currency/; this helper never writes either directory.
"""
import argparse
import collections
import copy
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
import subprocess
import uuid

ROOT = Path(__file__).resolve().parents[2]
LOCAL = Path('/workspace/armenian-7-chapter-01-private-20261203')
BASE = Path('/workspace/armenian-7-unit-01-publication-private-20261203')
LOCAL_COMPILER = ROOT / 'scripts/content/prepare-armenian-7-unit-01-local.py'
SOURCE_MAP = ROOT / 'docs/content/armenian-7-unit-01-source-map-20261203.json'
GUC = 'haiedu.owned_local_content_rehearsal'
CODE = 'ARM7-U01'
COUNT = {'questions': 28, 'singleChoice': 27, 'typedFields': 1, 'choiceCases': 81,
         'practiceQuestions': 22, 'startingQuestions': 6, 'startingForms': 1,
         'questionsPerForm': 6, 'guides': 6, 'optionalTeacherTaskDefinitions': 2,
         'editorialComponents': 6, 'mandatoryProgrammeParagraphs': 3,
         'additionalProgrammeParagraphs': 1, 'authoredStaticAssets': 0}
CANDIDATES = ['question-candidates.json', 'authored-materials.json', 'allocation-proposal.json',
              'author-comparison.json', 'prompt-first-review.json', 'authoring-notes.md']
SQL_FUNCTIONS = ['private.grade_typed_fields(jsonb,jsonb,jsonb)',
                 'private.unit_material_issues(public.unit_material_versions)',
                 'private.current_item_version_snapshot(uuid)',
                 'public.approve_item_if_family_qa_current(uuid,uuid,text,text)']
BANK_METADATA_PROJECTIONS = {'subjects': "(select jsonb_agg(jsonb_build_object('id',s.id,'code',s.code,'name_hy',s.name_hy,'status',s.status,'skills',(select count(*)from public.skills k where k.subject_id=s.id),'items',(select count(*)from public.items i join public.skills k on k.id=i.skill_id where k.subject_id=s.id),'versions',(select count(*)from public.item_versions v join public.items i on i.id=v.item_id join public.skills k on k.id=i.skill_id where k.subject_id=s.id),'programmes',(select count(*)from public.subject_programs p where p.subject_id=s.id))order by s.code)from public.subjects s)", 'skillMetadata': "(select jsonb_agg(jsonb_build_object('id',k.id,'subject',s.code,'code',k.code,'name_hy',k.name_hy,'name_en',k.name_en,'status',k.status)order by k.id)from public.skills k join public.subjects s on s.id=k.subject_id)", 'outcomeMetadata': "(select jsonb_agg(jsonb_build_object('id',o.id,'statement_hy',o.statement_hy,'statement_en',o.statement_en,'source_reference',o.source_reference,'source_locator',o.source_locator,'status',o.status)order by o.id)from public.learning_outcomes o)", 'directLinks': '(select jsonb_agg(to_jsonb(m)order by m.skill_id,m.learning_outcome_id)from public.skill_outcomes m)', 'reconciledLinks': "(select jsonb_agg(jsonb_build_object('skill_id',m.skill_id,'learning_outcome_id',m.learning_outcome_id,'type',m.mapping_type,'rationale',m.rationale)order by m.skill_id,m.learning_outcome_id)from public.skill_outcome_curriculum_mappings m)"}
QA_SOURCES = ['supabase/functions/manage-content-quality/index.ts', 'backend/core/grading.ts',
              'supabase/functions/_shared/typed-fields.mjs', 'supabase/functions/_shared/arrangement-responses.mjs',
              'supabase/functions/_shared/exact-number.mjs']


def require(ok, message):
    if not ok:
        raise ValueError(message)


def js(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else js(value).encode()).hexdigest()


def file_sha(path):
    return sha(path.read_bytes())


def load(path):
    return json.loads(path.read_text())


def save(path, value):
    require(path.resolve().is_relative_to(BASE) and not path.resolve().is_relative_to(BASE / 'production') and not path.resolve().is_relative_to(BASE / 'source-currency'), 'Output must stay in helper-owned private paths')
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.write_text(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    path.chmod(0o600)


def lit(value):
    return "'" + str(value).replace("'", "''") + "'"


def jsql(value):
    return lit(js(value)) + '::jsonb'


def values(rows):
    return ','.join(map(lit, rows))


def insert(table, rows):
    require(bool(rows) and re.fullmatch('[a-z_]+', table), 'Invalid append-only table')
    columns = list(rows[0])
    require(all(list(row) == columns for row in rows), 'Inconsistent authored columns')
    names = ','.join(columns)
    return 'insert into public.' + table + '(' + names + ') select ' + names + ' from jsonb_populate_recordset(null::public.' + table + ',' + jsql(rows) + ');'


def self_hash(data, key):
    require(re.fullmatch('[a-f0-9]{64}', data[key]) and sha({k: v for k, v in data.items() if k != key}) == data[key], 'Self hash differs: ' + key)


def fresh(value, label):
    d = datetime.fromisoformat(value.replace('Z', '+00:00'))
    require(d.tzinfo is not None and -300 <= (datetime.now(timezone.utc) - d).total_seconds() <= 86400, label + ' must be an actual observation within24hours')


def differences(a, b, path=''):
    if type(a) != type(b):
        return [path]
    if isinstance(a, dict):
        return [p for k in sorted(set(a) | set(b)) for p in ([path + '/' + k] if k not in a or k not in b else differences(a[k], b[k], path + '/' + k))]
    if isinstance(a, list):
        require(len(a) == len(b), 'Unexpected authored count delta: ' + path)
        return [p for n, (x, y) in enumerate(zip(a, b)) for p in differences(x, y, path + '/' + str(n))]
    return [] if a == b else [path]


def pg_jsonb(value):
    """Qualified canonical jsonb encoder; measured local guide hashes must agree."""
    if isinstance(value, dict):
        return '{' + ', '.join(json.dumps(k, ensure_ascii=False) + ': ' + pg_jsonb(value[k]) for k in sorted(value, key=lambda k: (len(k.encode()), k.encode()))) + '}'
    if isinstance(value, list):
        return '[' + ', '.join(map(pg_jsonb, value)) + ']'
    if isinstance(value, float):
        return format(Decimal(str(value)), 'f')
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def md5(value):
    return hashlib.md5(pg_jsonb(value).encode()).hexdigest()


def material_fingerprint(row):
    fields = ['subject_program_id', 'curriculum_release_id', 'unit_id', 'material_key', 'kind', 'version_no', 'sequence_order', 'definition', 'review_package']
    return hashlib.sha256(pg_jsonb([row[k] for k in fields]).encode()).hexdigest()


def normalize_release_rows(rows):
    return [{'id': row['id'], 'release_key': row.get('release_key', row.get('key')),
             'subject_program_id': row.get('subject_program_id', row.get('subjectProgramId')), 'status': row['status']} for row in rows]


def normalize_readback(raw):
    result = copy.deepcopy(raw)
    result['actorValid'] = raw.get('actorValid', raw.get('actor', {}).get('valid'))
    result['existingReleaseStatuses'] = normalize_release_rows(raw['existingReleaseStatuses'])
    hashes = result['sqlImplementationHashes']
    for full, short in [('private.unit_material_issues(public.unit_material_versions)', 'private.unit_material_issues(unit_material_versions)'),
                        ('public.approve_item_if_family_qa_current(uuid,uuid,text,text)', 'approve_item_if_family_qa_current(uuid,uuid,text,text)')]:
        if full not in hashes and short in hashes:
            hashes[full] = hashes[short]
    return result


def root_proof(reference):
    require(reference['passed'] is True, 'Root recorded proof must pass')
    paths = [(BASE / reference['file']).resolve(), (BASE / 'production' / reference['file']).resolve()]
    matches = [p for p in paths if p.is_relative_to(BASE) and p.is_file() and file_sha(p) == reference['sha256']]
    require(bool(matches), 'Hash-bound root production proof missing: ' + reference['file'])
    proof = load(matches[0])
    require(proof['passed'] is True, 'Root proof does not record actual passed verification')
    return proof


def validate_production_metadata(preflight, readback, metadata, prereq):
    fresh(preflight['capturedAt'], 'Production preflight')
    fresh(readback['capturedAt'], 'Production readback')
    require(preflight['projectRef'] == 'xzyjvwiiibuarpotppid' and preflight['applicationTables'] == readback['applicationTables'] == 152, 'Current production project/catalogue required')
    require(preflight['actor']['valid'] is True and readback['actorValid'] is True, 'Existing protected administrative actor must be verified')
    require(preflight['baselineCurrent'] is True and preflight['academicActive'] is True, 'Existing neutral baseline and academic lifecycle must remain current')
    provenance = metadata['provenance']
    require(provenance.get('productionWrites') is False and provenance['sourceReadbackSha256'] == file_sha(BASE / 'production/preflight-readback.json') and provenance['kind'].startswith('fresh read-only production metadata'), 'Fresh real production model metadata must bind actual readback')
    fresh(provenance['capturedAt'], 'Fresh model metadata')
    require(all(readback['baselineRow'].get(k) == v for k, v in metadata['baseline'].items()) and all(readback['academicRow'].get(k) == v for k, v in metadata['academic'].items()), 'Fresh baseline/academic fields not bound to readback')
    require(preflight['newArmenianSubjectPresent'] is False and preflight['newReleasePresent'] is False, 'Initial Armenian identities must be absent')
    require(preflight['applicableArmenianItems'] == preflight['applicableArmenianVersions'] == preflight['applicableArmenianEquivalentMappedSkills'] == 0, 'Fresh applicable Armenian bank/history must remain empty')
    bank = root_proof(preflight['bankProof'])
    require(bank['currentApplicableArmenianItems'] == bank['currentApplicableArmenianVersions'] == bank['equivalentMappedSkills'] == 0 and bank['allFourMappingArraysExactlyUnchanged'] is True and bank['sourceReadbackSha256'] == provenance['sourceReadbackSha256'], 'Fresh whole-applicable-bank history/mapping proof required')
    require(bank['priorAuthoringCatalogueSha256'] == file_sha(LOCAL / 'catalogue-snapshot.json') and bank['priorMappingInventorySha256'] == file_sha(LOCAL / 'mapping-inventory.json'), 'Current bank comparison does not bind authoring catalogue/mappings')
    root_proof(preflight['sqlSourceVerification'])
    root_proof(preflight['runtimeSourceVerification'])
    require(set(preflight['sharedRegistryRows']) == set(prereq['tables']), 'Only explicit shared registry identities may be reused')
    for table, rows in prereq['tables'].items():
        fresh_rows = preflight['sharedRegistryRows'][table]
        require(len(rows) == len(fresh_rows) and all(any(all(got.get(k) == v for k, v in wanted.items()) for got in fresh_rows) for wanted in rows), 'Existing global grade/authority/framework row differs: ' + table)
    require(preflight['existingReleaseStatuses'] == readback['existingReleaseStatuses'] and preflight['existingReleaseStatuses'], 'All preexisting release identities/statuses must be pinned')
    require(all(set(row) >= {'id', 'subject_program_id', 'status'} for row in preflight['existingReleaseStatuses']), 'Existing release rows need exact programme and status')
    for key in ['learnerSessions', 'learnerAnswers']:
        require(preflight[key] == readback[key] and isinstance(preflight[key], int), 'Learner before-state counts differ: ' + key)
    fingerprints = preflight['bankMappingFingerprints']
    require(set(fingerprints) == set(BANK_METADATA_PROJECTIONS), 'Complete corpus/mapping fingerprint guard required')
    require(all(re.fullmatch('[a-f0-9]{32}', fingerprints[k]) and md5(readback[k]) == fingerprints[k] for k in fingerprints), 'Compared catalogue/mapping snapshot drift')
    runtime = metadata['runtimeReference']
    require(runtime['id'] == readback['runtime']['id'] == preflight['runtime']['id'], 'Actual existing production runtime identity required')
    require(runtime['source_commit'] == readback['runtime']['source_commit'] == preflight['runtime']['source_commit'], 'Runtime deployed source commit differs')
    require(runtime['currentRuntimeManifest'] == readback['runtime']['implementation_manifest'], 'Actual runtime implementation manifest must remain exact')
    require(preflight['runtime']['sourceFiles'] == runtime['sourceFiles'] and preflight['runtime']['matchesPreparedFiles'] is True, 'Actual runtime dependency verification required')
    require(runtime['actualRuntimeFingerprint'] == readback['runtime']['snapshot_fingerprint'], 'Actual runtime fingerprint required')
    local = load(LOCAL / 'local-runtime-proof.json')
    require(local['runtimeId'] == runtime['id'] and set(local['sourceFiles']) <= set(runtime['sourceFiles']), 'Fresh production verification must cover all local SC/typed policy/serving dependencies')
    for name, digest in runtime['sourceFiles'].items():
        path = (ROOT / name).resolve()
        require(path.is_relative_to(ROOT) and file_sha(path) == digest and (name not in local['sourceFiles'] or local['sourceFiles'][name] == digest), 'Prepared/runtime source drift: ' + name)
    require(set(readback['sqlImplementationHashes']) >= set(SQL_FUNCTIONS) and all(re.fullmatch('[a-f0-9]{32}', readback['sqlImplementationHashes'][f]) for f in SQL_FUNCTIONS), 'Current typed/snapshot/material/normal-approval SQL implementation fingerprints required')


def production_counterpart(local_d, local_p, preflight, metadata):
    """Explicit provenance-only delta; protected authored payloads stay identical."""
    d, p = copy.deepcopy(local_d), copy.deepcopy(local_p)
    for table in ['curriculum_reconciliation_runs', 'curriculum_releases']:
        snapshot = d['tables'][table][0]['source_snapshot']
        snapshot['localOnly'] = False
        snapshot['compilationMode'] = 'publication-preparation-not-approved'
        snapshot['productionPreflightSha256'] = file_sha(BASE / 'production/preflight.json')
    d['tables']['curriculum_reconciliation_runs'][0]['notes'] = 'Technical scoped source alignment only. Production preparation; human production/oral/autonomy dimensions remain unassessed.'
    d['tables']['curriculum_releases'][0]['notes'] = 'Inactive publication-preparation candidate only. No actual owner publication approval, learner reset, predecessor/supersession or official school marks.'
    d['tables']['subject_program_source_bindings'][0]['notes'] = 'New formal Armenian Language programme, bound to current verified normative sources; existing shared registries reused. Publication preparation only, no release approval.'
    d['localOnly'] = False
    d['productionHistoryFreshnessVerified'] = True
    d['preparationMode'] = 'publication-preparation-not-approved'
    d['productionPreflightSha256'] = file_sha(BASE / 'production/preflight.json')
    d['freshProductionMetadataSha256'] = file_sha(BASE / 'model-source-metadata.json')
    d['historicalLocalOriginMetadata'] = 'Unchanged item/family/remediation/guide attachment localOnly fields describe their authored local origin; they confer no production execution authority.'
    d['authority']['localIntegrationAccepted'] = True
    d['registrationSha256'] = sha({k: v for k, v in d.items() if k != 'registrationSha256'})
    p['localOnly'] = False
    p['preparationMode'] = 'publication-preparation-not-approved'
    p['runtimeReference'] = {'id': d['ids']['runtime'], 'newBuildInserted': False, 'deployedSourceCommit': metadata['runtimeReference']['source_commit'],
                             'sourceFiles': metadata['runtimeReference']['sourceFiles'], 'actualRuntimeFingerprint': metadata['runtimeReference']['actualRuntimeFingerprint'],
                             'currentRuntimeManifest': metadata['runtimeReference']['currentRuntimeManifest'], 'verifiedAt': preflight['capturedAt'],
                             'freshProductionEquivalenceClaimed': True, 'scope': 'Fresh root-verified actual production runtime/dependency metadata; not new content QA or learner production QA.'}
    model = p['tables']['learning_model_configurations'][0]
    model['deployment_manifest']['localOnly'] = False
    model['deployment_manifest']['publicationPreparation'] = True
    model['deployment_manifest']['authority'] = {'productionApproval': False, 'ownerPublicationAcceptance': False, 'humanSmeApproved': False, 'recordings': 'deferred', 'scope': 'Exact candidate packet prepared for a later owner publication decision'}
    model['notes'] = 'Inactive candidate only. A later exact owner receipt is required for a first-insert approved copy. No candidate promotion, new runtime, empirical calibration or school pass mark.'
    p['tables']['learning_model_runtime_bindings'][0]['notes'] = 'Inactive content-only binding to actual unchanged production runtime; later exact owner approval/current QA/source delivery required before activation.'
    p['authority'] = copy.deepcopy(model['deployment_manifest']['authority'])
    p['proposalSha256'] = sha({k: v for k, v in p.items() if k != 'proposalSha256'})
    # Exact immutable questions, versions, guides, IDs, neutral model and policies.
    require(d['ids'] == local_d['ids'] and d['versionAttachments'] == local_d['versionAttachments'], 'Identity/version attachment delta forbidden')
    allowed = {'curriculum_reconciliation_runs', 'curriculum_releases', 'subject_program_source_bindings'}
    require(all(rows == local_d['tables'][t] for t, rows in d['tables'].items() if t not in allowed), 'Authored table changed')
    require(p['policies'] == local_p['policies'] and model['configuration'] == local_p['tables']['learning_model_configurations'][0]['configuration'], 'Accepted model/policies changed')
    require(all(rows == local_p['tables'][t] for t, rows in p['tables'].items() if t not in {'learning_model_configurations', 'learning_model_runtime_bindings'}), 'Pool/form/blueprint membership changed')
    return d, p


def expected_private_packet(d, local_d):
    source = LOCAL / 'integration/qa-input.json'
    local = load(source)
    require(local['kind'] == 'actual-owned-local-sql-rows' and local['registrationSha256'] == local_d['registrationSha256'] and load(LOCAL / 'integration/qa-results.json')['passed'] is True, 'Qualified retained actual local QA required')
    rows = copy.deepcopy(local['rows'])
    for table in ['items', 'item_templates', 'item_families', 'item_options', 'item_answer_keys', 'unit_material_versions']:
        require(len(rows[table]) == len(d['tables'][table]), 'Retained row count differs: ' + table)
        key = 'id' if 'id' in d['tables'][table][0] else 'item_id'
        for wanted in d['tables'][table]:
            got = next(x for x in rows[table] if x[key] == wanted[key])
            require(all(got[k] == v for k, v in wanted.items() if not (table == 'unit_material_versions' and k == 'fingerprint')), 'Retained local authored row differs: ' + table)
            if table == 'unit_material_versions':
                require(material_fingerprint(got) == got['fingerprint'], 'Canonical encoder must match measured actual local guide fingerprint')
    for a in d['versionAttachments']:
        v = next(x for x in rows['item_versions'] if x['id'] == a['versionId'])
        require(v['item_id'] == a['itemId'] and v['version_no'] == 1 and v['snapshot']['authoringReview'] == a['context'], 'Actual immutable local version attachment differs')
    return {'schemaVersion': 'haiedu-armenian7-prepared-private-fingerprint-packet-v1', 'kind': 'known-private-publication-registration-packet',
            'registrationSha256': d['registrationSha256'], 'derivedFromActualOwnedLocalQaInputSha256': file_sha(source), 'rows': rows, 'rowsSha256': sha(rows),
            'productionContentExported': False, 'actualProductionRowExportClaimed': False, 'currentProductionFingerprintMatched': False, 'productionQaPassed': False,
            'method': 'Unchanged known-private authored rows and operational defaults retained from measured owned-local rows. Future actual production canonical fingerprints must match before current QA. No production prompt/key export.'}


def fail_if(condition, code):
    return "if " + condition + " then raise exception '" + code + "';end if;"


def exact_rows(table, rows, omit=()):
    result = ''
    for row in rows:
        wanted = {k: v for k, v in row.items() if k not in omit}
        # Equality across every authored column, including complete nested JSON;
        # containment would silently admit changed/extra policy or key fields.
        projected = '(select jsonb_object_agg(f.key,to_jsonb(a)->f.key) from jsonb_array_elements_text(' + jsql(list(wanted)) + ') f(key))'
        result += fail_if('not exists(select 1 from public.' + table + ' a where ' + projected + '=' + jsql(wanted) + ')', 'exact_prepared_' + table + '_row_required')
    return result


def normalize_row(row, version=False):
    row = copy.deepcopy(row)
    for key in ['created_at', 'updated_at']:
        row.pop(key, None)
    if version:
        for key in ['item', 'answerKey']:
            row['snapshot'][key] = normalize_row(row['snapshot'][key])
        row['snapshot']['options'] = [normalize_row(x) for x in row['snapshot']['options']]
    return row


def fingerprint_contract(d, packet, manifest, readback):
    rows, expected = packet['rows'], []
    for item in sorted(rows['items'], key=lambda x: x['id']):
        template = next(x for x in rows['item_templates'] if x['id'] == item['item_template_id'])
        family = next(x for x in rows['item_families'] if x['id'] == template['item_family_id'])
        bundle = {'item': normalize_row(item), 'template': normalize_row(template), 'family': normalize_row(family)}
        for table in ['item_options', 'item_answer_keys', 'item_misconception_mappings', 'item_versions']:
            selected = sorted((x for x in rows[table] if x['item_id'] == item['id']), key=lambda x: x.get('id', x['item_id']))
            bundle[table] = [normalize_row(x, table == 'item_versions') for x in selected]
        generation = template['generation_config']
        siblings = sorted((x for x in rows['items'] if x['item_template_id'] == template['id'] and x['retired_at'] is None), key=lambda x: x['id'])
        state = '|'.join(['haiedu-family-state-v1', template['id'], str(template['template_version']), generation['authoringProfileVersion'], generation['evidenceBlueprintPolicy'], ','.join(generation['requiredEvidencePurposes']), '1' if generation['enforceUniqueEvidencePurposes'] else '0', ','.join(x['id'] + ':' + str(x['version_no']) + ':' + x['config']['evidencePurpose'] for x in siblings)])
        expected.append({'itemId': item['id'], 'bundleFingerprint': md5(bundle), 'familyStateFingerprint': state, 'relatedCounts': {t: len(bundle[t]) for t in ['item_options', 'item_answer_keys', 'item_misconception_mappings', 'item_versions']}})
    return {'schemaVersion': 'haiedu-armenian7-prepared-fingerprint-contract-v1', 'kind': 'production-fingerprint-matched-private-packet',
            'manifestSha256': manifest['manifestSha256'], 'registrationSha256': d['registrationSha256'], 'privatePacketSha256': file_sha(BASE / 'fingerprint-private-packet.json'), 'privateRowsSha256': packet['rowsSha256'],
            'expectedItems': expected, 'expectedGuides': [{'id': x['id'], 'rowFingerprint': md5(normalize_row(x)), 'fingerprint': x['fingerprint']} for x in sorted(rows['unit_material_versions'], key=lambda x: x['id'])],
            'expectedSqlImplementationHashes': {name: readback['sqlImplementationHashes'][name] for name in SQL_FUNCTIONS},
            'normalization': 'Exclude only operational created_at/updated_at at row top level and version snapshot item/answerKey/options. All content, source, hint, review, key, change-summary and family metadata remain strict.',
            'expectedResultsOnly': True, 'currentProductionFingerprintMatched': False, 'currentProductionQaPassed': False, 'noProductionContentExport': True}


def fingerprint_projection(d, contract):
    def norm(alias, version=False):
        value = '(to_jsonb(' + alias + ")-array['created_at','updated_at'])"
        if version:
            value = 'jsonb_set(' + value + ",'{snapshot,item}',((to_jsonb(" + alias + ")#>'{snapshot,item}')-array['created_at','updated_at']))"
            value = 'jsonb_set(' + value + ",'{snapshot,answerKey}',((to_jsonb(" + alias + ")#>'{snapshot,answerKey}')-array['created_at','updated_at']))"
            value = 'jsonb_set(' + value + ",'{snapshot,options}',coalesce((select jsonb_agg(o.value-array['created_at','updated_at'] order by o.ordinality) from jsonb_array_elements(to_jsonb(" + alias + ")#>'{snapshot,options}') with ordinality o(value,ordinality)),'[]'::jsonb))"
        return value
    fields = ["'item'," + norm('i'), "'template'," + norm('t'), "'family'," + norm('f')]
    for n, table in enumerate(['item_options', 'item_answer_keys', 'item_misconception_mappings', 'item_versions']):
        alias = 'r' + str(n)
        order = alias + '.item_id' if table == 'item_answer_keys' else alias + '.misconception_id,' + alias + '.response_key' if table == 'item_misconception_mappings' else alias + '.id'
        fields.append(lit(table) + ',(select coalesce(jsonb_agg(' + norm(alias, table == 'item_versions') + ' order by ' + order + "),'[]'::jsonb) from public." + table + ' ' + alias + ' where ' + alias + '.item_id=i.id)')
    bundle = 'jsonb_build_object(' + ','.join(fields) + ')'
    state = "'haiedu-family-state-v1|'||t.id::text||'|'||t.template_version::text||'|'||coalesce(t.generation_config->>'authoringProfileVersion','')||'|'||coalesce(t.generation_config->>'evidenceBlueprintPolicy','')||'|'||coalesce((select string_agg(v.value,',' order by v.ordinality) from jsonb_array_elements_text(t.generation_config->'requiredEvidencePurposes') with ordinality v(value,ordinality)),'')||'|'||case when t.generation_config->'enforceUniqueEvidencePurposes'='true'::jsonb then '1' else '0' end||'|'||coalesce((select string_agg(s.id::text||':'||s.version_no::text||':'||coalesce(s.config->>'evidencePurpose',''),',' order by s.id::text collate \"C\") from public.items s where s.item_template_id=t.id and s.retired_at is null),'')"
    expected = jsql([{'item_id': x['itemId'], 'bundle_md5': x['bundleFingerprint'], 'family_md5': hashlib.md5(x['familyStateFingerprint'].encode()).hexdigest()} for x in contract['expectedItems']])
    item_rows = "(select coalesce(jsonb_agg(jsonb_build_object('itemId',i.id,'bundleFingerprint',md5(" + bundle + "::text),'familyStateFingerprint'," + state + ",'matchesExpectedBundle',md5(" + bundle + "::text)=e.bundle_md5,'matchesExpectedFamily',md5(" + state + ")=e.family_md5,'samePromptDuplicateCount',(select count(*) from public.items du where du.id<>i.id and du.skill_id=i.skill_id and du.prompt_hy=i.prompt_hy and du.retired_at is null)) order by i.id),'[]'::jsonb) from public.items i join jsonb_to_recordset(" + expected + ") e(item_id uuid,bundle_md5 text,family_md5 text) on e.item_id=i.id join public.item_templates t on t.id=i.item_template_id join public.item_families f on f.id=t.item_family_id)"
    guides_expected = jsql([{'id': x['id'], 'row_md5': x['rowFingerprint']} for x in contract['expectedGuides']])
    guides = "(select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'rowFingerprint',md5(" + norm('g') + "::text),'fingerprint',g.fingerprint,'matchesExpectedGuide',md5(" + norm('g') + "::text)=e.row_md5,'issues',private.unit_material_issues(g)) order by g.id),'[]'::jsonb) from public.unit_material_versions g join jsonb_to_recordset(" + guides_expected + ') e(id uuid,row_md5 text) on e.id=g.id)'
    typed_response = "jsonb_build_object('schemaVersion','haiedu-typed-fields-v1','fields',(select jsonb_object_agg(f.key,f.value->'accepted'->0) from jsonb_each(ak.answer->'fields') f))"
    typed = "(select coalesce(jsonb_agg(jsonb_build_object('itemId',i.id,'canonicalKeyScoresOne',(private.grade_typed_fields(i.config->'responseDefinition',ak.answer," + typed_response + ")->>'score')::numeric=1) order by i.id),'[]'::jsonb) from public.items i join public.item_answer_keys ak on ak.item_id=i.id where i.id in (" + values(x['id'] for x in d['tables']['items']) + ") and i.item_type::text='typed_fields')"
    functions = 'jsonb_build_object(' + ','.join(lit(f) + ',md5(pg_get_functiondef(to_regprocedure(' + lit(f) + ')))' for f in SQL_FUNCTIONS) + ')'
    return "jsonb_build_object('items'," + item_rows + ",'guides'," + guides + ",'typedCanonicalKeys'," + typed + ",'sqlImplementationHashes'," + functions + ')'


def production_guard(d, p, preflight, readback):
    ids = d['ids']
    exclusions = {
        'subjects': 's.id<>' + lit(ids['subject']),
        'skillMetadata': 'k.id not in (' + values(ids['skills'].values()) + ')',
        'outcomeMetadata': 'o.id not in (' + values(ids['outcomes'].values()) + ')',
        'directLinks': 'm.skill_id not in (' + values(ids['skills'].values()) + ')',
        'reconciledLinks': 'm.skill_id not in (' + values(ids['skills'].values()) + ')',
    }
    corpus_guard = ''
    for name, projection in BANK_METADATA_PROJECTIONS.items():
        # Ignore only this exact new Armenian scope after its own append; the
        # complete preexisting catalogue and equivalence mappings must stay pinned.
        expression = projection[:-1] + ' where ' + exclusions[name] + ')'
        corpus_guard += fail_if('md5(' + expression + '::text) is distinct from ' + lit(preflight['bankMappingFingerprints'][name]), 'whole_bank_mapping_metadata_changed')
    result = fail_if("nullif(current_setting(" + lit(GUC) + ",true),'') is not null", 'owned_local_context_forbidden_for_publication')
    result += fail_if("clock_timestamp()>" + lit(preflight['capturedAt']) + "::timestamptz+interval '24 hours'", 'fresh_production_preflight_required')
    result += fail_if("(select count(*) from pg_tables where schemaname in('public','private'))<>152", 'full_current_152_table_catalogue_required')
    actor = preflight['actor']['id']
    result += fail_if('not exists(select 1 from public.profiles where id=' + lit(actor) + " and role::text='admin' and account_status='active' and master_admin_protected_at is not null)", 'existing_protected_administrative_actor_required')
    result += fail_if("to_regprocedure('private.grade_typed_fields(jsonb,jsonb,jsonb)') is null", 'existing_typed_fields_capability_required')
    result += exact_rows('runtime_builds', [readback['runtime']])
    result += exact_rows('academic_mastery_policy_versions', [readback['academicRow']])
    result += exact_rows('learning_model_configurations', [readback['baselineRow']])
    for table, rows in preflight['sharedRegistryRows'].items():
        result += exact_rows(table, rows)
    result += exact_rows('curriculum_releases', preflight['existingReleaseStatuses'])
    for table, count in [('learning_sessions', preflight['learnerSessions']), ('attempts', preflight['learnerAnswers'])]:
        result += fail_if('(select count(*) from public.' + table + ')<>' + str(count), 'existing_learner_before_state_changed_' + table)
    result += fail_if('exists(select 1 from public.learning_sessions where curriculum_release_id=' + lit(ids['release']) + ')', 'new_release_must_have_no_real_sessions')
    result += fail_if("exists(select 1 from public.subjects where (code='armenian' or lower(name_en)='armenian language') and id<>" + lit(ids['subject']) + ')', 'unexpected_existing_armenian_subject')
    result += fail_if('exists(select 1 from public.subject_programs where subject_id=' + lit(ids['subject']) + ' and id<>' + lit(ids['programme']) + ')', 'unexpected_existing_armenian_programme')
    result += fail_if('exists(select 1 from public.curriculum_releases where subject_program_id=' + lit(ids['programme']) + ' and id<>' + lit(ids['release']) + ')', 'unexpected_armenian_release_history')
    result += fail_if("exists(select 1 from public.skills where (subject_id=" + lit(ids['subject']) + " or code like 'ARM7-%') and id not in (" + values(ids['skills'].values()) + '))', 'uncompared_armenian_skill_bank')
    result += fail_if("exists(select 1 from public.items i join public.skills s on s.id=i.skill_id where (s.subject_id=" + lit(ids['subject']) + " or i.code like 'ARM7-%') and i.id not in (" + values(x['id'] for x in d['tables']['items']) + '))', 'uncompared_armenian_item_history')
    for name in SQL_FUNCTIONS:
        result += fail_if('md5(pg_get_functiondef(to_regprocedure(' + lit(name) + '))) is distinct from ' + lit(readback['sqlImplementationHashes'][name]), 'current_sql_implementation_changed')
    return result + corpus_guard


def preservation_predicates(d, p):
    result = {}
    for table, rows in {**d['tables'], **p['tables']}.items():
        if not rows:
            continue
        key = next(k for k in ['id', 'curriculum_release_id', 'reconciliation_id', 'item_id', 'skill_id', 'subject_program_id', 'pool_id', 'assessment_blueprint_id', 'form_id'] if k in rows[0])
        result['public.' + table] = key + ' not in (' + values(sorted({row[key] for row in rows})) + ')'
    result['public.item_versions'] = 'item_id not in (' + values(x['id'] for x in d['tables']['items']) + ')'
    result['public.unit_material_events'] = 'material_version_id not in (' + values(d['ids']['materials'].values()) + ')'
    result['public.remediation_guide_versions'] = "not(guide_scope='template' and guide_source_id in (" + values(x['id'] for x in d['tables']['item_template_remediation_guides']) + '))'
    extra = [x['id'] for x in d['tables']['items']] + [x['id'] for t in ['assessment_pools', 'assessment_forms'] for x in p['tables'][t]]
    result['private.mastery_form_serialization_fences'] = 'entity_id not in (' + values(extra) + ')'
    return result


def guarded(body, d, p, preflight, readback, approved):
    predicates = preservation_predicates(d, p)
    aggregate = "select jsonb_build_object('rows',count(*),'md5',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),''))) from %I.%I r where %s"
    capture = "for t in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop pred:=coalesce(" + jsql(predicates) + "->>(t.schemaname||'.'||t.tablename),'true');execute format(" + lit(aggregate) + ",t.schemaname,t.tablename,pred) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',t.schemaname,'table',t.tablename,'state',state));end loop;"
    refusal = fail_if('not ' + str(approved).lower(), 'exact_owner_publication_approval_required')
    return "begin;\n-- PRIVATE PREPARATION ONLY. DEFAULT OWNER GATE IS UNCONDITIONALLY FALSE.\nset local timezone='UTC';set local lock_timeout='5s';set local statement_timeout='90s';\ndo $publication$ declare t record;pred text;state jsonb;inventory jsonb:='[]';before_rows jsonb;begin " + refusal + production_guard(d, p, preflight, readback) + capture + 'before_rows:=inventory;' + body + "inventory:='[]';" + capture + fail_if('inventory is distinct from before_rows', 'preexisting_public_private_rows_changed') + 'end $publication$;\ncommit;\n'


def owner_receipt(manifest, path):
    r = load(path)
    require(r['approved'] is True and r['manifestSha256'] == manifest['manifestSha256'] and r['registrationSha256'] == manifest['registrationSha256'] and r['configurationProposalSha256'] == manifest['configurationProposalSha256'], 'Exact real owner acceptance of this bounded manifest required')
    require(r['scope'] == COUNT and isinstance(r['ownerDecision'], str) and r['ownerDecision'].strip(), 'Exact accepted content/material/model scope required')
    require(all(r[k] is True for k in ['specificProductionContentChangesApproved', 'materialsAndLearningContractAccepted', 'individualManualReviewWaived', 'specialistExposureReviewDeferred', 'recordingsDeferred', 'finalCheckPassed']), 'Explicit production/MVP/material/model/deferral receipt required')
    require(r['independentSmeApproved'] is False and r['specialistExposureReviewPassed'] is False, 'Deferred human reviews must not be represented as passed')
    return r


def compile_imports(d, p, preflight, readback, manifest, approved=False, receipt=None):
    out = BASE / ('executable-imports' if approved else 'review-only')
    require(not list(out.glob('sql/060*')) and not list(out.glob('sql/070*')) and not list(out.glob('sql/071*')), 'No QA/activation SQL belongs in this helper')
    index = []
    def emit(name, body, mutating=True, result=None):
        if mutating:
            text = guarded(body, d, p, preflight, readback, approved)
        else:
            text = "begin read only;set local timezone='UTC';set local statement_timeout='90s';do $read$ begin " + production_guard(d, p, preflight, readback) + body + 'end $read$;'
            if result:
                text += 'select ' + result + ' as bounded_readback;'
            text += 'commit;\n'
        save(out / 'sql' / (name + '.sql'), text)
        index.append({'name': name, 'sha256': sha(text.encode()), 'bytes': len(text.encode()), 'mutating': mutating, 'preapprovalRefusal': mutating and not approved})
    skeleton = ['subjects', 'curriculum_source_documents', 'subject_programs', 'subject_program_source_bindings', 'textbooks', 'units', 'topics', 'curriculum_reconciliation_runs', 'curriculum_releases', 'curriculum_release_units', 'curriculum_release_reconciliations', 'learning_outcomes', 'learning_outcome_normative_mappings', 'curriculum_release_outcomes', 'skills', 'curriculum_release_skills', 'skill_curriculum_reconciliations', 'skill_outcome_curriculum_mappings', 'skill_outcomes', 'textbook_mappings']
    collision = fail_if("exists(select 1 from public.subjects where code='armenian' or id=" + lit(d['ids']['subject']) + ') or exists(select 1 from public.units where code=' + lit(CODE) + ')', 'new_armenian_course_identity_collision')
    emit('001-curriculum-skeleton', collision + ''.join(insert(t, d['tables'][t]) for t in skeleton))
    for mode, prefix in [('practice', '010-items-'), ('diagnostic', '011-starting-check-')]:
        selected = [x for x in d['tables']['items'] if d['ids']['items'][x['code']]['purpose'] == mode]
        for start in range(0, len(selected), 10):
            batch = selected[start:start + 10]
            item_ids, template_ids = {x['id'] for x in batch}, {x['item_template_id'] for x in batch}
            family_ids = {d['ids']['items'][x['code']]['family'] for x in batch}
            body = ''
            for table, key, allowed in [('item_families', 'id', family_ids), ('item_templates', 'id', template_ids), ('item_family_curriculum_reconciliations', 'item_family_id', family_ids), ('curriculum_release_item_families', 'item_family_id', family_ids), ('items', 'id', item_ids), ('item_options', 'item_id', item_ids), ('item_answer_keys', 'item_id', item_ids), ('item_curriculum_scopes', 'item_id', item_ids)]:
                rows = [x for x in d['tables'][table] if x[key] in allowed]
                if rows:
                    body += insert(table, rows)
            retained_versions = load(BASE / 'fingerprint-private-packet.json')['rows']['item_versions']
            attachments = [{**x, 'changeSummary': next(v['change_summary'] for v in retained_versions if v['id'] == x['versionId'])} for x in d['versionAttachments'] if x['itemId'] in item_ids]
            # Preserve the exact immutable version metadata as historical local
            # origin, alongside the exact content/context; no silent new version.
            body += "insert into public.item_versions(id,item_id,version_no,snapshot,change_summary) select (v->>'versionId')::uuid,(v->>'itemId')::uuid,1,private.current_item_version_snapshot((v->>'itemId')::uuid)||jsonb_build_object('authoringReview',v->'context'),v->>'changeSummary' from jsonb_array_elements(" + jsql(attachments) + ') v;'
            emit(prefix + str(start // 10 + 1).zfill(2), body)
    emit('020-guides', ''.join(insert(t, d['tables'][t]) for t in ['unit_material_versions', 'item_template_remediation_guides']))
    exact = ''.join(exact_rows(t, rows, ('fingerprint',) if t == 'unit_material_versions' else ()) for t, rows in d['tables'].items())
    exact += fail_if('(select count(*) from public.items where skill_id in (' + values(d['ids']['skills'].values()) + '))<>28', 'exact_twenty_eight_new_items_required')
    exact += fail_if('(select count(*) from public.item_versions where item_id in (' + values(x['id'] for x in d['tables']['items']) + '))<>28', 'exact_twenty_eight_immutable_versions_required')
    exact += fail_if('exists(select 1 from public.item_reviews where item_id in (' + values(x['id'] for x in d['tables']['items']) + '))', 'drafts_must_have_no_content_approvals')
    for a in d['versionAttachments']:
        exact += fail_if('not exists(select 1 from public.item_versions where id=' + lit(a['versionId']) + ' and item_id=' + lit(a['itemId']) + " and version_no=1 and snapshot->'authoringReview'=" + jsql(a['context']) + " and snapshot-'authoringReview'=private.current_item_version_snapshot(item_id))", 'exact_current_immutable_version_required')
    emit('025-exact-draft-check', exact, False, "jsonb_build_object('manifestSha256'," + lit(manifest['manifestSha256']) + ",'capturedAt',clock_timestamp(),'exactDraftItems',28,'guides',6,'immutableVersions',28)")
    rows = copy.deepcopy(p['tables'])
    model = rows['learning_model_configurations'][0]
    if approved:
        model['configuration_kind'] = 'approved'
        model['deployment_manifest']['ownerPublicationAcceptance'] = receipt
        model['notes'] = 'Exact owner-bounded configuration approved only on first insert; binding stays inactive. Individual manual review waived; human specialist/exposure review deferred, not passed. No model-body/policy change.'
    emit('030-configuration-import', exact + ''.join(insert(t, records) for t, records in rows.items() if records))
    configured_exact = exact + ''.join(exact_rows(t, records) for t, records in rows.items() if records)
    configured_exact += fail_if('exists(select 1 from public.assessment_policy_bindings where curriculum_release_id=' + lit(d['ids']['release']) + ')', 'no_policy_binding_before_activation')
    checkpoint = "jsonb_build_object('manifestSha256'," + lit(manifest['manifestSha256']) + ",'capturedAt',clock_timestamp(),'releaseStatus',(select status from public.curriculum_releases where id=" + lit(d['ids']['release']) + "),'runtimeBindingStatus',(select status from public.learning_model_runtime_bindings where id=" + lit(d['ids']['runtimeBinding']) + "),'draftItems',28,'draftGuides',6,'startingForms',1,'itemsPerForm',6,'activePolicyBindings',0,'newLearnerSessions',0,'applicationTables',152,'learnerSessions',(select count(*) from public.learning_sessions),'learnerAnswers',(select count(*) from public.attempts))"
    emit('040-inactive-readback', configured_exact, False, checkpoint)
    contract = fingerprint_contract(d, load(BASE / 'fingerprint-private-packet.json'), manifest, readback)
    save(out / 'fingerprint-contract.json', contract)
    proof = "jsonb_build_object('schemaVersion','haiedu-armenian7-production-fingerprint-proof-v1','kind','production-fingerprint-matched-private-packet','manifestSha256'," + lit(manifest['manifestSha256']) + ",'registrationSha256'," + lit(d['registrationSha256']) + ",'privatePacketSha256'," + lit(contract['privatePacketSha256']) + ",'contractSha256'," + lit(sha(contract)) + ",'capturedAt',clock_timestamp(),'current'," + fingerprint_projection(d, contract) + ')'
    emit('051-current-fingerprint-proof', configured_exact, False, proof)
    save(out / 'publication-configuration.json', {'manifestSha256': manifest['manifestSha256'], 'reviewOnly': not approved, 'approvedModelFirstInsertOnly': approved, 'runtimeRowsInserted': 0, 'tables': rows})
    save(out / 'sql-index.json', index)
    save(out / 'preservation-exclusions.json', {'exactNewRowsAndDerivedRowsOnly': preservation_predicates(d, p), 'all152PublicPrivateTablesBeforeAfterEveryMutation': True, 'sharedRegistryRowsExcluded': False, 'realLearnerOrInstitutionalRowsExcluded': False, 'learnerFenceExceptionsAllowed': False})
    return index


def build(args):
    require(args.private_input.resolve() == LOCAL and args.publication_dir.resolve() == BASE, 'Use only the separately designated private paths')
    BASE.mkdir(parents=True, exist_ok=True, mode=0o700)
    BASE.chmod(0o700)
    preflight = load(BASE / 'production/preflight.json')
    readback = normalize_readback(load(BASE / 'production/preflight-readback.json'))
    preflight['existingReleaseStatuses'] = normalize_release_rows(preflight['existingReleaseStatuses'])
    metadata = load(BASE / 'model-source-metadata.json')
    prereq = load(LOCAL / 'local-prerequisites.json')
    validate_production_metadata(preflight, readback, metadata, prereq)
    local_d = load(LOCAL / 'integration-preparation/registration.json')
    local_p = load(LOCAL / 'integration-preparation/configuration-proposal.json')
    self_hash(local_d, 'registrationSha256')
    self_hash(local_p, 'proposalSha256')
    for name, digest in local_d['preservation']['frozenInputs'].items():
        path = Path(name) if name.startswith('/') else LOCAL / name
        require(file_sha(path) == digest, 'Frozen authored input changed: ' + name)
    require(local_d['practiceItems'] == 22 and local_d['diagnosticItems'] == 6 and local_d['teacherTaskDefinitions'] == 2 and len(local_d['tables']['unit_material_versions']) == 6, 'Accepted bounded local scope differs')
    require(len(local_d['tables']['items']) == 28 and len(local_d['tables']['item_options']) == 81 and len(local_d['tables']['learning_outcomes']) == 4, 'Exact bank/outcome scope required')
    require(local_d['ids']['runtime'] == metadata['runtimeReference']['id'], 'Runtime identity change forbidden')
    require(not (set(local_d['ids']['skills'].values()) & {r['id'] for r in readback['skillMetadata']}) and not (set(local_d['ids']['outcomes'].values()) & {r['id'] for r in readback['outcomeMetadata']}) and local_d['ids']['subject'] not in {r['id'] for r in readback['subjects']}, 'New Armenian metadata IDs must not already exist in the compared corpus')
    baseline = metadata['baseline']
    require(local_p['baselineReference']['id'] == baseline['id'] and local_p['baselineReference']['fingerprint'] == baseline['snapshot_fingerprint'] and local_p['academicReference']['id'] == metadata['academic']['id'], 'Neutral model/lifecycle changed since owned rehearsal')
    for field in ['hinting', 'mastery', 'practice', 'recentRecovery']:
        require(local_p['tables']['learning_model_configurations'][0]['configuration'][field] == baseline['configuration'][field], 'Named neutral reference behavior changed: ' + field)
    require(local_p['tables']['learning_model_configurations'][0]['configuration']['recommendation']['corePolicy'] == baseline['configuration']['recommendation']['corePolicy'], 'Named neutral recommendation changed')
    require(set(local_p['policies']) == {'diagnostic', 'practice'} and local_p['tables']['runtime_builds'] == [], 'No Mastery/Review or runtime insertion allowed')
    currency = load(args.source_currency)
    require(currency['passed'] is True and currency.get('textbookSha256', currency.get('bookSha256')) == load(SOURCE_MAP)['sources']['textbook']['sha256'], 'Root current-official/textbook proof required')
    fresh(currency.get('verifiedAt', currency.get('capturedAt')), 'Official currentness check')
    d, p = production_counterpart(local_d, local_p, preflight, metadata)
    packet = expected_private_packet(d, local_d)
    delta = differences(local_d['tables'], d['tables'])
    allowed = ['/subject_program_source_bindings/0/notes', '/curriculum_reconciliation_runs/0/notes', '/curriculum_releases/0/notes']
    allowed += ['/' + t + '/0/source_snapshot/' + k for t in ['curriculum_reconciliation_runs', 'curriculum_releases'] for k in ['localOnly', 'compilationMode', 'productionPreflightSha256']]
    require(sorted(delta) == sorted(allowed), 'Unexpected authored provenance delta')
    equivalent = {'schemaVersion': 'haiedu-armenian7-local-publication-equivalence-v1', 'passed': True, 'exactAuthoredDeltaPaths': delta,
                  'localRegistrationSha256': local_d['registrationSha256'], 'productionRegistrationSha256': d['registrationSha256'], 'localConfigurationSha256': local_p['proposalSha256'], 'productionConfigurationSha256': p['proposalSha256'],
                  'identityPlanUnchanged': True, 'questionRowsAndAllImmutableVersionsUnchanged': True, 'guideDefinitionsAndRowsUnchanged': True, 'teacherTaskDefinitionsUnchanged': True, 'policySnapshotsAndModelBodyUnchanged': True,
                  'canonicalGuideFingerprintEncoderMatchedActualOwnedSql': 6, 'localQaInputSha256': file_sha(LOCAL / 'integration/qa-input.json'), 'privatePacketRowsSha256': packet['rowsSha256'], 'currentProductionQaPassed': False,
                  'configurationDeltaPaths': differences(local_p, p), 'method': 'Only explicitly listed provenance/deployed-runtime metadata differs. Familiar learning evidence retained; no independent unseen/equivalent/full-outcome claim.'}
    save(BASE / 'curriculum/registration.json', d)
    save(BASE / 'identity-plan.json', d['ids'])
    save(BASE / 'configuration-proposal.json', p)
    save(BASE / 'fingerprint-private-packet.json', packet)
    save(BASE / 'local-production-equivalence.json', equivalent)
    for name in CANDIDATES:
        save(BASE / name, (LOCAL / name).read_text())
    save(BASE / 'optional-teacher-task-definitions.json', load(LOCAL / 'integration-preparation/optional-teacher-task-definitions.json'))
    evidence = [LOCAL / 'integration/qa-results.json', LOCAL / 'integration/sql-verification.json', LOCAL / 'integration/journey-result.json', LOCAL / 'integration/sql-typed-controls.json', LOCAL / 'integration/actual-browser-result.json', LOCAL / 'integration/owned-cleanup-independent.json']
    require(all(load(path).get('passed', load(path).get('resourcesAbsent', False)) is True for path in evidence[:-1]), 'Retained local evidence must pass')
    counts = COUNT.copy()
    manifest = {'schemaVersion': 'haiedu-armenian7-unit1-publication-review-manifest-v1', 'unit': CODE, 'titleHy': 'Հայոց լեզու7․ Խոսքի մասեր', 'counts': counts,
                'curriculum': d['ids'], 'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'],
                'sourceMapSha256': file_sha(SOURCE_MAP), 'sourceCurrencyProofSha256': file_sha(args.source_currency), 'candidateFilesSha256': {name: file_sha(BASE / name) for name in CANDIDATES},
                'itemVersions': [{'itemId': x['itemId'], 'versionId': x['versionId'], 'versionNo': 1} for x in d['versionAttachments']],
                'privatePacketSha256': file_sha(BASE / 'fingerprint-private-packet.json'), 'localProductionEquivalenceSha256': file_sha(BASE / 'local-production-equivalence.json'),
                'productionPreflightSha256': file_sha(BASE / 'production/preflight.json'), 'productionReadbackSha256': file_sha(BASE / 'production/preflight-readback.json'), 'freshModelMetadataSha256': file_sha(BASE / 'model-source-metadata.json'),
                'retainedOwnedLocalEvidenceSha256': {str(path): file_sha(path) for path in evidence}, 'helperSha256': file_sha(Path(__file__)),
                'learningContract': {'modes': ['diagnostic', 'practice'], 'startingSnapshot': 'One familiar six-item form, one/editorial component; completion at any score.', 'practiceMaxQuestions': 8, 'practiceBankItems': 22, 'practiceRepetition': p['practiceExposureLimit'], 'mastery': 'Empty existing-governance placeholder, unbound and unavailable.', 'review': 'unconfigured', 'thresholdOrSchoolMarks': None, 'recordings': 'deferred', 'teacherWork': 'Two private import-ready PDF/DOCX feedback-only teacher-created task templates; no precreated/automatically assignable tasks.'},
                'preservation': {'applicationTables': 152, 'allExistingReleases': preflight['existingReleaseStatuses'], 'existingLearnerSessions': preflight['learnerSessions'], 'existingLearnerAnswers': preflight['learnerAnswers'], 'learnerReset': False, 'newRuntimeBuilds': 0, 'schemaChanges': 0, 'browserChanges': 0, 'teacherAssignmentsCreated': 0},
                'scopeLimits': ['Exact3 unnumbered mandatory paragraphs+1additional; six editorial partial components, not six official lessons.', 'Grammar pp5–9 is prerequisite; official Theme1 Parts of Speech pp10–14. NounTheme2 is not expanded.', 'Selected/typed/reading evidence is partial; oral/listening/autonomy/full-production evidence remains human/unassessed.', 'Familiar intentionally reused practice and starting exposure; no new independent/unseen/form-equivalence qualification.', 'No third-party delivery guarantees.'],
                'ownerPublicationAcceptance': False, 'individualManualReviewWaived': False, 'materialsAndLearningContractAccepted': False, 'specialistExposureReviewDeferredByOwner': False, 'independentSmeApproved': False, 'specialistExposureReviewPassed': False, 'productionApproval': False, 'productionWrites': False, 'published': False, 'currentProductionQaPassed': False, 'sourceDeliveryPassed': False,
                'requiredOwnerDecision': 'Accept this exact28-version bank,6guides,2private feedback document-task templates and unchanged learning-only model/policies; authorize bounded MVP manual-review waiver, human specialist/exposure and recording deferrals, then normal reviewed source delivery and guarded production content publication.'}
    manifest['manifestSha256'] = sha(manifest)
    old = BASE / 'bounded-review-manifest.json'
    if args.executable_imports:
        require(old.exists() and load(old) == manifest, 'Executable preparation cannot replace the previously reviewed exact manifest')
        receipt = owner_receipt(manifest, args.owner_receipt or BASE / 'production/owner-publication-acceptance.json')
    else:
        receipt = None
    save(old, manifest)
    index = compile_imports(d, p, preflight, readback, manifest, args.executable_imports, receipt)
    plan = {'schemaVersion': 'haiedu-armenian7-publication-plan-v1', 'manifestSha256': manifest['manifestSha256'], 'counts': COUNT, 'productionWritesExecuted': False,
            'ownerPublicationApproval': False, 'currentProductionQaPassed': False, 'actualSourceDeliveryPassed': False, 'activationSqlGenerated': False,
            'stages': ['Independent offline package and fail-closed SQL review', 'Exact bounded owner bank/material/model/MVP/deferral acceptance; separate reviewed source-delivery coordination', 'Fresh production-read-only metadata and source/currentness guards; approved-first-insert configuration and inactive exact draft imports', 'Readback exact draft rows/immutable versions and data-minimized canonical fingerprint equality to known private packet; current family state and typed canonical/finite-case controls; six actual SQL guide checks', 'Existing current QA evaluator on fingerprint-matched private packet,81 choice cases+1typed key; retained local evidence is not production QA', 'Actual reviewed-head and merged-main required CI success, three public aliases source verification and unchanged browser/runtime proof; no new assets or deployment assumptions', 'Separately reviewed future QA receipts/rollback rehearsal/normal approve_item_if_family_qa_current/guide publication/D+P policy binding and activation', 'Independent actual readback: all old releases/152table rows/learner before-state preserved,28approved versions/6guides/1six-item form, no new sessions/tasks/runtime or Mastery/Review binding'],
            'normalServices': ['manage-content-quality existing evaluator', 'public.approve_item_if_family_qa_current(uuid,uuid,text,text)', 'private.unit_material_issues(public.unit_material_versions)', 'public.service_bind_assessment_policy(uuid)'],
            'pendingHumanGate': 'Independent human subject specialist/exposure review is not passed; a later owner may explicitly defer it only for this exact manifest.', 'noFakeReceipts': True,
            'futureReadback': {'newSubjectPublished': 'pending', 'newProgrammePublished': 'pending', 'releasePilot': 'pending', 'questions': 28, 'guides': 6, 'forms': 1, 'itemsPerForm': 6, 'boundModes': ['diagnostic', 'practice'], 'masteryReviewBindings': 0, 'newLearnerSessions': 0, 'automaticallyCreatedTeacherTasks': 0}}
    save(BASE / 'publication-plan.json', plan)
    save(BASE / 'draft-qa-plan.json', {'manifestSha256': manifest['manifestSha256'], 'currentProductionQaPassed': False, 'privatePacketSha256': manifest['privatePacketSha256'], 'rowsSha256': packet['rowsSha256'], 'expectedItems': 28, 'expectedImmutableVersions': 28, 'expectedChoiceCases': 81, 'expectedTypedKeys': 1, 'expectedSqlGuidePasses': 6, 'requiredCurrentSqlImplementationHashes': {name: readback['sqlImplementationHashes'][name] for name in SQL_FUNCTIONS}, 'requiredQaSourceFiles': {name: file_sha(ROOT / name) for name in QA_SOURCES}, 'method': 'Actual read-only production canonical bundle+family+guide fingerprints and execution receipt must equal the retained private expected packet. Then evaluate unchanged current QA over that private packet. No production content/key export and no prospective passing result.', 'existingLocalTypedControlsSha256': file_sha(LOCAL / 'integration/sql-typed-controls.json'), 'futureApprovalRoute': 'Only normal version-specific approval service after fresh current QA and exact owner/source approvals; no QA receipt/approval/activation SQL generated here.'})
    audit = {'schemaVersion': 'haiedu-armenian7-publication-preparation-audit-v1', 'blockingFindings': [], 'status': 'offline_package_prepared_pending_independent_review_and_owner_publication_decision', 'manifestSha256': manifest['manifestSha256'], 'registrationSha256': d['registrationSha256'], 'proposalSha256': p['proposalSha256'], 'sqlFiles': len(index), 'mutatingSqlFiles': sum(x['mutating'] for x in index), 'reviewOnly': not args.executable_imports, 'productionExecuted': False, 'noGucAuthorizationOverride': True, 'localOriginPacketFrozenAndUnchanged': True, 'actualLocalGuideFingerprintMatches': 6, 'pglastParsedByThisHelper': False, 'newSubjectDifferences': ['Shared registry rows reused/required exact, not reseeded or updated.', 'New Armenian subject,programme,normative source docs,textbook,unit; no prior Armenian bank/release is superseded.', '27SC+1typed_fields,81choice cases,1familiar6-item form; no exact_number/SVG assumptions.', 'Two teacher feedback task templates remain private definitions, not unit_material writing rows or assignable tasks.'], 'limitations': ['SQL parsing and independent review required before any later executable import.', 'Only preparation authorized now; owner publication acceptance/MVP waiver/source release/current production QA/activation remain pending.', 'No new backend/runtime/browser/platform verification repeated.']}
    save(BASE / 'compiler-preparation-review.json', audit)
    return audit


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private-input', type=Path, default=LOCAL)
    parser.add_argument('--publication-dir', type=Path, default=BASE)
    parser.add_argument('--source-currency', type=Path, required=True, help='Root-owned actual proof {passed:true,capturedAt,bookSha256}, or verifiedAt/textbookSha256 aliases; never modified.')
    parser.add_argument('--review-only', action='store_true', help='Explicit alias for default fail-closed preapproval output')
    parser.add_argument('--executable-imports', action='store_true', help='Only later, after exact real owner receipt; no approval/activation SQL generated')
    parser.add_argument('--owner-receipt', type=Path)
    args = parser.parse_args()
    require(not (args.review_only and args.executable_imports), 'Review-only and executable modes are separate')
    require(args.executable_imports or args.owner_receipt is None, 'Default preparation never consumes or creates owner publication approval')
    print(js(build(args)))


if __name__ == '__main__':
    main()
