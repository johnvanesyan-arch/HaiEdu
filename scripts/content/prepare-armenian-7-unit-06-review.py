#!/usr/bin/env python3
"""Review exact Unit6 frozen inputs and offline compiler emissions only.

This companion reuses the strict subject adapter for input validation and then
checks saved metadata independently of the emitter. It is not an independent
implementation, SQL parser, content-quality evaluator or owned-runtime proof.
No SQL, network, service, browser, Git or subprocess operation exists. It never
grants approval or activation and accepts no live target or connection string.
"""
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/workspace/armenian-7-unit-06-private-20261205')
OUT = BASE / 'compiler-notes'
CODE = 'ARM7-U06'


def require(value, message):
    if not value:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else canonical(value)).hexdigest()


def read(name):
    path = BASE / name
    require(not path.is_symlink() and path.resolve().is_relative_to(BASE) and path.is_file(), 'Missing bounded preparation file: ' + name)
    return json.loads(path.read_text())


def file_sha(name):
    path = BASE / name
    require(not path.is_symlink() and path.resolve().is_relative_to(BASE) and path.is_file(), 'Missing bounded preparation file: ' + name)
    return sha(path.read_bytes())


def self_hash(value, key):
    require(value[key] == sha({k: v for k, v in value.items() if k != key}), 'Changed canonical self-hash: ' + key)


def load_compiler():
    source = ROOT / 'scripts/content/prepare-armenian-7-unit-06-local.py'
    require(not source.is_symlink() and source.is_file(), 'Exact Unit6 compiler source required')
    spec = importlib.util.spec_from_file_location('armenian7_unit6_offline_compiler', source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module, source


def review(*, local_only=False):
    require(local_only and BASE.resolve() == BASE and not BASE.is_relative_to(ROOT) and not OUT.is_symlink(), 'Explicit owned-local private preparation review only')
    C, compiler = load_compiler()
    values = C.validate_inputs(BASE, BASE / 'local-runtime-proof.json', C.EXISTING_REGISTRATION, BASE / 'model-source-metadata.json')
    packet, materials, allocation, authority, sm, runtime, previous, previous2, previous3, previous4, previous5, reference, frozen, source_map, components = values
    d, p = read('compiler-notes/registration.json'), read('compiler-notes/configuration-proposal.json')
    self_hash(d, 'registrationSha256'); self_hash(p, 'proposalSha256')
    require(d['schemaVersion'] == 'haiedu-armenian7-unit6-local-registration-v1' and d['namespace'] == C.NAMESPACE and d['ids'] == p['ids'], 'Exact new Unit6 identity scope required')
    require(d['localOnly'] is True and p['localOnly'] is True and d['productionAuthorized'] is False and p['productionAuthorized'] is False and p['productionTouched'] is False and d['approvalOrActivationIncluded'] is False, 'Preparation cannot imply publication or activation')
    require(all(d['authority'][k] is False for k in C.AUTHORITY_FLAGS) and d['authority']['ownerLocalRehearsalAuthoritySha256'] == frozen['files']['local-rehearsal-authority.json'], 'Actual frozen local authority only')
    require(d['diagnosticItems'] == 7 and d['practiceItems'] == frozen['counts']['practice'] and d['teacherTaskDefinitions'] == frozen['counts']['optionalFeedbackTeacherTemplates'], 'Saved counts differ from exact allocation')
    require(d['counts'] == {t: len(rows) for t, rows in d['tables'].items()} and p['counts'] == {t: len(rows) for t, rows in p['tables'].items()}, 'Saved emitted row counts differ')
    require(len(d['tables']['items']) == frozen['counts']['questions'] and len(d['tables']['unit_material_versions']) == 10 and len(d['tables']['skills']) == 10, 'Actual ten-component authored allocation required')
    require(d['preservation']['expectedApplicationTables'] == 152 and d['preservation']['allExistingPublicPrivateRows'] is True and d['preservation']['noUpdatesOrDeletes'] is True and d['preservation']['existingSubjectBanksReseeded'] is False, 'Whole current database preservation required')
    expected_old = C.existing_identities(previous, previous2, previous3, previous4, previous5)
    require(d['preservation']['requiredExistingIdentities'] == expected_old and len(expected_old['items']) == 226 and len(expected_old['unit_material_versions']) == 38, 'All five prior immutable banks must remain exact')
    for unit, old in enumerate([previous, previous2, previous3, previous4, previous5], 1):
        require(d['ids'][f'existingUnit{unit}Release'] == old['ids']['release'] and d['ids'][f'existingUnit{unit}Unit'] == old['ids']['unit'], 'Prior unit/release identity changed')
    recorded = d['preservation']['frozenInputs']
    require(all(recorded[name] == digest for name, digest in frozen['files'].items()) and recorded['local-compilation-inputs.json'] == file_sha('local-compilation-inputs.json'), 'Full frozen current-input references lost')
    outcomes = sm['firstOfficialTopic']['mandatoryOutcomes'] + sm['firstOfficialTopic']['additionalOutcomes']
    actual = d['tables']['learning_outcomes']; snapshots = {o['learning_outcome_id']: o for o in d['tables']['curriculum_release_outcomes']}; mappings = {o['learning_outcome_id']: o for o in d['tables']['learning_outcome_normative_mappings']}
    require(len(outcomes) == len(actual) == len(snapshots) == len(mappings) == 8, 'Eight complete literal outcomes required')
    for saved, literal in zip(actual, outcomes):
        snapshot, mapping = snapshots[saved['id']], mappings[saved['id']]
        require(saved['statement_hy'] == snapshot['statement_hy_snapshot'] == literal['verbatim'] and saved['official_code'] == snapshot['official_code_snapshot'] == literal['printedIdentifier'] and saved['requirement_level'] == snapshot['requirement_level_snapshot'] == literal['sourceRequirement'], 'Literal source wording, whitespace, numbering or level changed')
        require(mapping['framework_references'] == snapshot['framework_references_snapshot'] == literal['currentNationalFrameworkReferences'] and mapping['subject_standard_references'] == snapshot['subject_standard_references_snapshot'] == literal['subjectStandardReferences'], 'Exact derived normative locator arrays changed')
        for note in [saved['source_transcription_notes'], mapping['mapping_notes'], snapshot['source_transcription_notes_snapshot'], snapshot['mapping_notes_snapshot']]:
            require(json.loads(note)['editorialNormativeAlignment'] == literal['editorialNormativeAlignment'], 'Lossless normative crosswalk/provenance/limits missing')
    source_snapshot = d['tables']['curriculum_releases'][0]['source_snapshot']
    require(source_snapshot['officialTopic'] == sm['firstOfficialTopic'] and source_snapshot['sourceMapSha256'] == sha(sm['rawSourceAlignment']) and source_snapshot['sourceMapFileSha256'] == sha(source_map.read_bytes()), 'Exact adopted source snapshot binding changed')
    require(d['tables']['units'][0]['code'] == CODE and d['tables']['units'][0]['sequence_order'] == 6 and d['tables']['units'][0]['status'] == 'draft' and d['tables']['curriculum_releases'][0]['status'] == 'draft', 'New curriculum must remain draft')
    item_by_code = {i['code']: i for i in d['tables']['items']}; keys = {k['item_id']: k['answer'] for k in d['tables']['item_answer_keys']}
    for authored in packet['items']:
        saved = item_by_code[authored['code']]
        require(saved['prompt_hy'] == authored['prompt'] and saved['item_type'] == authored['responseType'] and saved['status'] == 'draft' and saved['version_no'] == authored['version'] == 1, 'Authored prompt/type/version changed')
        require(saved['config']['hint'] == authored['hint'] and saved['config']['feedback'] == authored['feedback'] and saved['config']['sourceProvenance'] == authored['source'], 'Authored source/hint/feedback changed')
        expected_key = authored['key']['value'] if authored['responseType'] == 'single_choice' else authored['key']
        require(keys[saved['id']] == expected_key, 'Exact authored answer key changed')
        if authored['responseType'] == 'typed_fields':
            require(saved['config']['responseDefinition'] == authored['definition'], 'Exact finite field definition changed')
        else:
            options = [o for o in d['tables']['item_options'] if o['item_id'] == saved['id']]
            require([(o['option_key'], o['content_hy']) for o in options] == [(o['id'], o['text']) for o in authored['options']], 'Authored finite choices changed')
    for saved, guide in zip(d['tables']['unit_material_versions'], materials['guides']):
        require(saved['definition'] == guide['definition'] and saved['material_key'] == guide['code'] and saved['status'] == 'draft' and saved['version_no'] == 1, 'Authored ordered draft guide changed')
    for saved in d['tables']['skills']:
        code = saved['code']; row = components[code]; rationale = json.loads(saved['description_en'])
        require(rationale['sourceOutcomeLevel'] == row['sourceOutcomeLevel'] and rationale['contentRequirementLevel'] == row['contentRequirementLevel'] and rationale['outcomeRequirementLevel'] == row['outcomeRequirementLevel'] and rationale['primaryOutcomeCoverageCredit'] is row['primaryOutcomeCoverageCredit'] and rationale['primaryOutcomeRelation'] == row['primaryOutcomeRelation'] and rationale['initiallyGated'] is row['initiallyGated'] and rationale['automaticFullOutcomeAttainment'] is False, 'Mixed source levels/supporting-only zero-credit/entry flags changed')
    require(set(p['policies']) == {'diagnostic', 'practice'}, 'Only learning modes may be configured')
    initial_skills = [d['ids']['skills'][c] for c in C.INITIAL_COMPONENTS]
    require(p['policies']['diagnostic']['deliveredSkillIds'] == initial_skills and p['policies']['diagnostic']['plannedQuestionCount'] == 7 and p['policies']['diagnostic']['hintsAllowed'] is False and p['policies']['diagnostic']['maximumCompletedBaselines'] == 1, 'Exact seven-item completion-only initial scope required')
    require(p['policies']['practice']['deliveredSkillIds'] == list(d['ids']['skills'].values()) and p['policies']['practice']['plannedQuestionCount'] == 8 and p['policies']['practice']['hintsAllowed'] is True and p['policies']['practice']['baselineRequired'] is True, 'All ten existing-engine Practice scope required')
    require(all(policy['schemaVersion'] == 'haiedu-assessment-policy-v5' and policy['responseCapabilities'] == {'typed_fields': 'haiedu-typed-fields-v1'} and policy['scoringStrategy'] == 'normalized-item-score-v1' and policy['itemWeight'] == 1 and 'scoredSkillIds' not in policy and 'readinessSkillIds' not in policy for policy in p['policies'].values()), 'Existing generic response/scoring contract required')
    model = p['tables']['learning_model_configurations'][0]; binding = p['tables']['learning_model_runtime_bindings'][0]
    require(model['configuration_kind'] == 'candidate' and binding['status'] == 'inactive' and model['model_key'] == 'armenian7_u06_owned_local_learning_only' and binding['binding_key'] == 'armenian7_u06_owned_local', 'Distinct Unit6 candidate/inactive model identity required')
    for field in ['hinting', 'mastery', 'practice', 'recentRecovery']:
        require(model['configuration'][field] == reference['baseline']['configuration'][field], 'Changed technical model baseline: ' + field)
    require(model['configuration']['recommendation'] == {'corePolicy': reference['baseline']['configuration']['recommendation']['corePolicy']} and model['configuration']['assessmentPolicyContracts'] == list(p['policies'].values()), 'Recommendation/scoring/readiness policy must not change')
    require(d['releaseGovernance']['masteryConfigured'] is False and d['releaseGovernance']['reviewConfigured'] is False and p['releaseGovernance'] == d['releaseGovernance'], 'Mastery/Review remain unconfigured')
    held = [b for b in p['tables']['assessment_blueprints'] if b['purpose'] == 'mastery_check']
    require(len(held) == 1 and 'assessmentPolicy' not in held[0]['configuration_snapshot'] and all(b['purpose'] != 'chapter_review' for b in p['tables']['assessment_blueprints']), 'Only empty governance placeholder permitted')
    sql_index = read('compiler-notes/sql-index.json')
    require(sql_index and len({row['name'] for row in sql_index}) == len(sql_index), 'Exact emitted SQL index required')
    for row in sql_index:
        require(re.fullmatch(r'(?:001-curriculum-skeleton|010-items-[0-9]{2}|011-starting-check-[0-9]{2}|020-guides)', row['name']), 'Only bounded draft import batches allowed')
        path = OUT / 'sql' / (row['name'] + '.sql')
        require(not path.is_symlink() and path.resolve().is_relative_to(OUT) and sha(path.read_bytes()) == row['sha256'] and path.stat().st_size == row['bytes'], 'Emitted SQL bytes differ: ' + row['name'])
        sql = path.read_text()
        require(sql.startswith('begin;\n') and sql.rstrip().endswith('commit;') and all(token in sql for token in [C.LOCAL_SETTING, C.LOCAL_DSN_SETTING, C.LOCAL_MARKER, 'owned_local_socket_or_loopback_required', 'current_application_schema_required', 'preexisting_application_rows_changed']), 'Both externally set owned-local markers, local socket fence and full preservation guard required')
        require('set_config(' not in sql and 'insert into public.learning_model_configurations' not in sql and 'insert into public.learning_model_runtime_bindings' not in sql, 'Compiler must never self-authorize or insert/promote a model')
    exclusions = read('compiler-notes/preservation-exclusions.json')
    require(exclusions['configurationSqlEmitted'] is False and exclusions['allPublicPrivateTables'] is True and exclusions['learnerFenceExceptionsAllowed'] is False and exclusions['existingArmenianRegistryRowsAndUnit1Unit2Unit3Unit4Unit5RemainPreserved'] is True, 'Only exact new-row exclusions permitted')
    result = {'schemaVersion': 'haiedu-armenian7-unit6-compiled-metadata-review-v1', 'passed': True, 'reviewedAt': datetime.now(timezone.utc).isoformat(), 'scope': 'Exact root-frozen current inputs and emitted private metadata/source/identity/guard commitments only. Reuses compiler input adapter; not independent SQL parsing, content review, technical QA or runtime evidence.', 'frozenInputsSha256': file_sha('local-compilation-inputs.json'), 'compilerSourceSha256': sha(compiler.read_bytes()), 'reviewHelperSourceSha256': sha(Path(__file__).read_bytes()), 'registrationSha256': d['registrationSha256'], 'proposalSha256': p['proposalSha256'], 'counts': frozen['counts'], 'priorItems': 226, 'priorGuides': 38, 'priorUnits': 5, 'literalOutcomes': 8, 'editorialComponents': 10, 'initialComponents': C.INITIAL_COMPONENTS, 'noninitialComponents': C.NONINITIAL_COMPONENTS, 'sqlFiles': len(sql_index), 'allCurrentPrivateFrozenInputsMatched': True, 'candidateInactiveOnly': True, 'masteryReviewUnconfigured': True, 'scoringReadinessRecommendationChanged': False, 'localOnly': True, 'productionTouched': False, 'productionApproval': False, 'ownerBankAcceptance': False, 'humanSmeApproved': False, 'actualSqlExecuted': False, 'actualLocalJourneyExecuted': False, 'sqlParserValidationClaimed': False}
    target = OUT / 'compiled-metadata-review.json'
    require(not target.is_symlink() and target.resolve().is_relative_to(OUT), 'Bounded review output required')
    target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n'); target.chmod(0o600)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--local-only', action='store_true', required=True)
    args = parser.parse_args()
    result = review(local_only=args.local_only)
    print(json.dumps({k: result[k] for k in ['passed', 'scope', 'registrationSha256', 'proposalSha256', 'actualSqlExecuted', 'actualLocalJourneyExecuted', 'productionApproval']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
