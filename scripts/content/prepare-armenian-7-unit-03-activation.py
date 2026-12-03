#!/usr/bin/env python3
"""Private offline Unit3 activation preparation. Default plan only; never execute.
Compile refuses until actual current fingerprint/typed QA and delivered-source
receipts are present. Root alone executes reviewed SQL. All output stays in the
private activation-adapter-notes directory. Commit SQL is withheld until actual
rollback execution and independent full restoration are hash-bound and verified.
"""
import argparse
import copy
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import uuid
import sys
sys.dont_write_bytecode = True
ROOT=Path(__file__).resolve().parents[2]
BASE=Path('/workspace/armenian-7-unit-03-publication-private-20261204')
PRODUCTION=BASE/'production'
OUT=BASE/'activation-adapter-notes'
LIVE_AUTHORITY=BASE/'owner-publication-acceptance.json'
MANIFEST='6a745ee8aa93cb226c96a145de7287563ff3c22608ecf3d1aa65e2267a93b871'
HELPER=ROOT/'scripts/content/prepare-armenian-7-unit-03-publication.py'
HELPER_SHA='7df59a42acc1ae92d897dea916f0410e6fbeb1797a86028ebabdde497b8dadbf'
TRANSPORT_SHA='839b34bb7b9103b12caa889f5ecfca26a7101b00a0066bdc4d689ef287c0e4b1'
KIND='production-fingerprint-matched-private-packet'
CI_JOBS={'test','role-layout-browser','phase3-postgres-17','institutional-concurrency','Platform release checks'}
DOMAINS={'https://www.haiedu.am','https://haiedu.am','https://armenian-mastery-platform.vercel.app'}
BROWSER_PATHS=['web/unit-guides.mjs','web/learning-stimulus.mjs','web/components.css','web/course-workspace.css','web/written-work.css']
MANDATORY_COMPONENTS=['ARM7-U03-S01','ARM7-U03-S05','ARM7-U03-S06']
ADDITIONAL_COMPONENTS=['ARM7-U03-S02','ARM7-U03-S03','ARM7-U03-S04']
LOCAL_REGISTRATION='e86fcca847e20e9a22d20dcb6a81e2817fbf14bd2104b176152cbfba797c685f'
LOCAL_PROPOSAL='bc8fe5ee9ae267e5c628901f963e06757c4e6c37ae843d0822425b5d73bbabc2'
PRIOR=Path('/workspace/armenian-7-unit-02-publication-private-20261203')
PRIOR_BUILDER_SHA='ceaac43ef7adf6c2caafcb8a8a312e66b44ed87c1e988d1ed52c23eeee16bcb1'
ENVELOPE_SHA='27b6c4c4730cef16e84ead09330389880aa8359be34fc9bebc2892496ec8c65b'
IMPORT_TRANSPORT_SHA='67f419797d645868c3363dce0358b578a53b462bb1159d4d6926c74b0e97a582'


def require(condition, message):
    if not condition:
        raise ValueError(message)

def js(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))

def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else js(value).encode()).hexdigest()

def file_sha(path):
    return sha(path.read_bytes())

def load(path):
    return json.loads(path.read_text())

def save(name, value):
    target = (OUT / name).resolve()
    require(target.is_relative_to(OUT), 'Activation helper may write only its own private directory')
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    target.write_text(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    target.chmod(0o600)

def load_inputs():
    require(isinstance(HELPER_SHA,str) and re.fullmatch('[a-f0-9]{64}',HELPER_SHA),'Explicit reviewed publication-helper SHA256 required')
    require(file_sha(HELPER)==HELPER_SHA,'Frozen approved publication helper changed')
    spec=importlib.util.spec_from_file_location('unit3_publication',HELPER)
    c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
    for name in ['fingerprint_contract','fingerprint_projection','preservation_predicates','fresh','QA_SOURCES','values']:
        setattr(c,name,getattr(c.C,name))
    require(c.ROOT.resolve()==ROOT and c.BASE.resolve()==BASE,'Publisher root/private scope mismatch')
    m,ld,lp,preflight,readback,metadata,owner=c.validate_inputs(True)
    require(ld['registrationSha256']==LOCAL_REGISTRATION and lp['proposalSha256']==LOCAL_PROPOSAL,'Exact approved local origin changed')
    require(m['manifestSha256']==MANIFEST,'Only exact actually accepted Unit3 manifest allowed')
    d,p=load(BASE/'curriculum/registration.json'),load(BASE/'configuration-proposal.json')
    c.C.self_hash(d,'registrationSha256');c.C.self_hash(p,'proposalSha256')
    expected_d,expected_p=c.production_counterpart(ld,lp,preflight,metadata,owner)
    require(d==expected_d and p==expected_p,'Exact qualified inactive production counterpart changed')
    compilation=load(BASE/'publication-plan.json');c.C.self_hash(compilation,'compilationSha256')
    require(compilation['helperSha256']==HELPER_SHA and compilation['registrationSha256']==d['registrationSha256'] and compilation['configurationProposalSha256']==p['proposalSha256'],'Frozen compilation differs')
    unit3_contract(d,p)
    # Derived private hash is not claimed as a field in the owner-reviewed JSON.
    m=copy.deepcopy(m);m['privatePacketSha256']=file_sha(BASE/'fingerprint-private-packet.json')
    browser={'baseSourceCommit':m['sourceCommit'],'buildId':load(ROOT/'web-build/current.json')['buildId'],'assetManifestSha256':file_sha(ROOT/'web-build/current.json'),'browserSourceFilesSha256':{x:file_sha(ROOT/x)for x in BROWSER_PATHS}}
    return c,m,d,p,preflight,readback,owner,browser


def source_delivery(c, p, browser):
    path = PRODUCTION / 'source-delivery-proof.json'
    proof = load(path)
    require(proof['schemaVersion'] == 'haiedu-reviewed-source-delivery-v1' and proof['passed'] is True and proof['manifestSha256'] == MANIFEST, 'Actual exact source delivery proof required')
    c.fresh(proof['verifiedAt'], 'Actual source/CI/domain receipt')
    require(re.fullmatch('[a-f0-9]{40}', proof['sourceCommit']), 'Actual merged source commit required')
    for key in ['reviewedHead', 'mergedMain']:
        ci = proof[key]
        require(ci['passed'] is True and re.fullmatch('[a-f0-9]{40}', ci['commit']) and ci['runId'] and ci['url'], 'Actual reviewed/main CI receipt required')
        require(len(ci['jobs']) == 5 and {j['name'] for j in ci['jobs']} == CI_JOBS and all(j['conclusion'] == 'success' for j in ci['jobs']), 'All five required CI jobs must have actually passed')
    require(proof['mergedMain']['commit'] == proof['sourceCommit'], 'Merged-main CI must cover delivered source')
    subprocess.run(['git', 'merge-base', '--is-ancestor', proof['reviewedHead']['commit'], proof['sourceCommit']], cwd=ROOT, capture_output=True, check=True)
    subprocess.run(['git', 'diff', '--quiet', proof['reviewedHead']['commit'], proof['sourceCommit']], cwd=ROOT, capture_output=True, check=True)
    require(len(proof['domains']) == 3 and {x['host'] for x in proof['domains']} == DOMAINS and all(x['passed'] is True and x['httpStatus'] == 200 and x['sourceCommit'] == proof['sourceCommit'] for x in proof['domains']), 'Three unique actual public aliases must serve exact merged source')
    actual = proof['unchangedBrowser']
    require(actual['passed'] is True and actual['changedRuntimeOrBrowserPaths'] == [], 'Actual unchanged browser/runtime source proof required')
    for key in ['baseSourceCommit', 'buildId', 'assetManifestSha256', 'browserSourceFilesSha256']:
        require(actual[key] == browser[key], 'Delivered browser differs from historical baseline: ' + key)
    require(actual['runtimeSourceFilesSha256'] == load(PRODUCTION/'edge-source-verification.json')['sourceFiles'], 'Full actual runtime dependency hash set required')
    changed = subprocess.run(['git', 'diff', '--name-only', browser['baseSourceCommit'], proof['sourceCommit']], cwd=ROOT, text=True, capture_output=True, check=True).stdout.splitlines()
    protected = lambda name: name.startswith(('web/', 'web-build/', 'backend/core/', 'supabase/', 'scripts/build-', 'scripts/build_')) or re.fullmatch(r'package[^/]*\.json', name) is not None
    require(not [name for name in changed if protected(name)], 'Runtime/browser/schema/build paths changed outside this accepted content-only scope')
    for name, digest in {**actual['runtimeSourceFilesSha256'], **actual['browserSourceFilesSha256']}.items():
        require(file_sha(ROOT / name) == digest, 'Current reviewed dependency source drift: ' + name)
        require(sha(subprocess.run(['git', 'show', proof['sourceCommit'] + ':' + name], cwd=ROOT, capture_output=True, check=True).stdout) == digest, 'Delivered dependency source drift: ' + name)
    for source in [HELPER,Path(__file__)]:
        name=source.relative_to(ROOT).as_posix()
        require(sha(subprocess.run(['git','show',proof['sourceCommit']+':'+name],cwd=ROOT,capture_output=True,check=True).stdout)==file_sha(source),'Delivered activation/publication source differs:'+name)
    return proof, file_sha(path)

def pure_helper(path, digest, name):
    require(file_sha(path)==digest,'Qualified pure transport helper changed')
    spec=importlib.util.spec_from_file_location(name,path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module

def reviewed_queries(name, index_path, original):
    index={x['name']:x for x in load(index_path)}
    require(name in index and file_sha(original)==index[name]['sha256'],'Frozen original query changed:'+name)
    allowed={file_sha(original)}
    # Transport is optional. A present transport must reconstruct the same full
    # original transaction using the already qualified pure Unit2 helper.
    for directory, envelope in [('transport',False),('transport-activation',False),('transport-activation-envelope',True),('transport-imports',True)]:
        root=BASE/directory;path=root/'sql'/(name+'.sql');meta=root/'dictionaries'/(name+'.json')
        if not path.exists() and not meta.exists():continue
        require(path.is_file() and meta.is_file(),'Incomplete reviewed transport:'+name)
        proof=load(root/('envelope-review.json' if envelope and directory!='transport-imports' else 'transport-review.json'))
        expected_sha=IMPORT_TRANSPORT_SHA if directory=='transport-imports' else ENVELOPE_SHA if envelope else TRANSPORT_SHA
        require(proof['passed'] is True and proof['adapterSha256']==expected_sha and proof['sourceIndexSha256']==file_sha(index_path),'Exact transport review/source index required')
        rows=[x for x in proof['queries'] if x['name']==name];require(len(rows)==1,'Exact single transport review row required')
        row=rows[0]
        require(row['sourceSha256']==file_sha(original) and row['sha256']==file_sha(path) and row['dictionarySha256']==file_sha(meta),'Reviewed transport bytes changed')
        helper=root/'prepare_wrappers.py' if directory=='transport-imports' else PRIOR/('transport-activation-envelope/prepare_envelopes.py' if envelope else 'transport/factor_json_literals.py')
        transport=pure_helper(helper,expected_sha,'unit3_pure_transport_'+directory.replace('-','_'))
        require(transport.reconstruct(path.read_text(),load(meta))==original.read_text(),'Transport must recover full original SQL byte-for-byte')
        if envelope:
            require(proof['newDbObjectsOrExtensions'] is False and proof['transactionSplit'] is False and row['runtimeMd5GuardBeforeExecute'] is True,'Envelope must retain one unchanged guarded transaction')
        if directory=='transport-imports':
            require(proof['schemaVersion']=='haiedu-unit3-exact-do-import-envelopes-v1' and proof['qualifiedLiteralUtilitiesSha256']==TRANSPORT_SHA and proof['publicationCompilerSha256']==file_sha(BASE/'publication-plan.json') and proof['ownerAcceptanceSha256']==file_sha(LIVE_AUTHORITY) and proof['allOriginalSqlRecoveredByteForByte'] is True,'Exact Unit3 import transport authority/provenance required')
            require(all(row[k] is True for k in ['under1MBSerialized','originalRecoveredByteForByte','originalTransactionPrefixSuffixExact','runtimeMd5GuardBeforeExecute','wrapperAndOriginalSqlPlpgsqlParsed','extraExecutionTamperRejected','dictionaryTamperRejected']),'Complete exact-DO import transport qualification required')
            metadata=load(meta);blocks=list(re.finditer(r'\bdo\s+\$(\w+)\$(.*?)\$\1\$;',original.read_text(),re.S|re.I))
            require(len(blocks)==1 and metadata['prefix']==original.read_text()[:blocks[0].start()] and metadata['suffix']==original.read_text()[blocks[0].end():] and metadata['originalDoSha256']==row['originalDoSha256']==sha(blocks[0].group(0).encode()) and metadata['originalDoMd5']==row['originalDoMd5']==hashlib.md5(blocks[0].group(0).encode()).hexdigest(),'Exactly the original single DO and transaction prefix/suffix must be retained')
            payloads=[transport.payload(path.read_text(),ascii=mode) for mode in [True,False]]
            require(payloads==[row['connectorAsciiJsonPayloadBytes'],row['connectorUtf8JsonPayloadBytes']] and max(payloads)<1000000 and row['bytes']==path.stat().st_size,'Actual serialized import transport must stay below1MB')
        allowed.add(file_sha(path))
    return allowed

def reviewed_fingerprint_queries(c,d):
    return reviewed_queries('051-current-fingerprint-proof',BASE/'executable-imports/sql-index.json',BASE/'executable-imports/sql/051-current-fingerprint-proof.sql')


def current_qa(c, m, d, args):
    packet = load(BASE / 'fingerprint-private-packet.json')
    contract_path = BASE / 'executable-imports/fingerprint-contract.json'
    contract, proof, binding, payload, qa = (load(path) for path in [contract_path, args.fingerprint_proof, args.fingerprint_binding, args.qa_input, args.qa_results])
    require(contract == c.fingerprint_contract(d, packet, m, c.C.normalize_readback(load(PRODUCTION / 'preflight-readback.json'))), 'Actual fingerprint expectations must be recomputed from exact accepted private packet')
    require(contract['schemaVersion']=='haiedu-armenian7-prepared-fingerprint-contract-v1'and set(proof)=={'schemaVersion','kind','manifestSha256','registrationSha256','privatePacketSha256','contractSha256','capturedAt','current'}and set(proof['current'])=={'items','guides','typedCanonicalKeys','sqlImplementationHashes'},'Actual frozen fingerprint producer shape required')
    require(proof['schemaVersion']=='haiedu-armenian7-production-fingerprint-proof-v1','Actual explicit production fingerprint schema required')
    require(contract['manifestSha256'] == proof['manifestSha256'] == MANIFEST and contract['registrationSha256'] == proof['registrationSha256'] == d['registrationSha256'], 'Actual production fingerprint proof must bind accepted packet')
    require(proof['kind'] == payload['kind'] == KIND and proof['contractSha256'] == sha(contract), 'Expected current fingerprint contract required')
    require(proof['privatePacketSha256'] == contract['privatePacketSha256'] == m['privatePacketSha256'], 'Fingerprint proof private packet differs')
    c.fresh(proof['capturedAt'], 'Actual production fingerprint proof')
    c.fresh(binding['executedAt'], 'Actual readonly fingerprint execution binding')
    require(binding['connector'] == 'supabase.execute_sql' and binding['readOnlyExecuted'] is True and binding['projectRef'] == 'xzyjvwiiibuarpotppid', 'Actual same-project readonly execution required')
    require(binding['querySha256'] in reviewed_fingerprint_queries(c, d) and binding['resultFileSha256'] == file_sha(args.fingerprint_proof), 'Fingerprint receipt must bind exact reviewed original/indexed query and actual result bytes')
    actual = proof['current']
    require(len(actual['items']) == 34 and {x['itemId'] for x in actual['items']} == {x['itemId'] for x in contract['expectedItems']}, 'All34 actual item/family fingerprints required')
    for row in actual['items']:
        wanted = next(x for x in contract['expectedItems'] if x['itemId'] == row['itemId'])
        require(row['bundleFingerprint'] == wanted['bundleFingerprint'] and row['familyStateFingerprint'] == wanted['familyStateFingerprint'] and row['matchesExpectedBundle'] is True and row['matchesExpectedFamily'] is True and row['samePromptDuplicateCount'] == 0, 'Current item/family packet mismatch')
    require(len(actual['guides']) == 6 and {x['id'] for x in actual['guides']} == {x['id'] for x in contract['expectedGuides']}, 'All six actual SQL guide checks required')
    for row in actual['guides']:
        wanted = next(x for x in contract['expectedGuides'] if x['id'] == row['id'])
        require(row['rowFingerprint'] == wanted['rowFingerprint'] and row['fingerprint'] == wanted['fingerprint'] and row['matchesExpectedGuide'] is True and row['issues'] == [], 'Actual current guide fingerprint/SQL QA mismatch')
    typed_ids={x['id']for x in d['tables']['items']if x['item_type']=='typed_fields'}
    require(len(actual['typedCanonicalKeys'])==3 and {x['itemId']for x in actual['typedCanonicalKeys']}==typed_ids and all(x['canonicalKeyScoresOne']is True for x in actual['typedCanonicalKeys']),'All three actual current canonical typed keys must score1')
    require(actual['sqlImplementationHashes'] == contract['expectedSqlImplementationHashes'], 'Current grading/snapshot/material/approval SQL implementations changed')
    require(payload['manifestSha256'] == MANIFEST and payload['registrationSha256'] == d['registrationSha256'] and payload['fingerprintProof'] == proof and payload['executionBinding'] == binding and payload['fingerprintProofFileSha256'] == file_sha(args.fingerprint_proof), 'QA input must contain exact actual fingerprint receipt/binding')
    require(payload['rows'] == packet['rows'] and payload['rowsSha256'] == sha(packet['rows']) == contract['privateRowsSha256'], 'QA may evaluate only exact known-private fingerprint-matched rows')
    require(len(payload['materialQa']) == 6 and all(x['passed'] is True and x['issues'] == [] for x in payload['materialQa']), 'Actual six-guide SQL QA must be retained in evaluator input')
    expected_materials = [{'key': next(x['material_key'] for x in packet['rows']['unit_material_versions'] if x['id'] == g['id']), 'passed': True, 'issues': g['issues'], 'fingerprint': g['fingerprint']} for g in actual['guides']]
    require(payload['materialQa'] == qa['materialQa'] == expected_materials, 'Evaluator material QA must be the six actual fingerprint-bound guide rows')
    require(payload['productionContentExported'] is False and payload['privatePacketFingerprintMatched'] is True, 'QA input must state its actual data-minimized fingerprint-matched origin')
    require(qa['passed'] is True and qa['eligiblePassed'] == 34 and qa['choiceCases'] == 93 and qa['typedItems'] == 3 and qa['inputKind'] == KIND, 'Actual current34/93choice/3typed QA result required')
    require(qa['manifestSha256'] == MANIFEST and qa['registrationSha256'] == d['registrationSha256'] and qa['qaInputSha256'] == file_sha(args.qa_input) and qa['rowsSha256'] == payload['rowsSha256'], 'Actual evaluator result must bind exact QA input')
    require(qa['productionContentExported'] is False and qa['privatePacketFingerprintMatched'] is True and qa['fingerprintProofFileSha256'] == file_sha(args.fingerprint_proof), 'No production content export or unbound QA adaptation')
    require(qa['productionBinding'] == binding, 'Evaluator must retain exact actual production execution binding')
    source_files = {name: file_sha(ROOT / name) for name in c.QA_SOURCES}
    require(qa['sourceFiles'] == payload['sourceFiles'] == source_files, 'Current unchanged evaluator/grader/helper source set required')
    require(len(qa['items']) == 34 and {x['id'] for x in qa['items']} == {x['id'] for x in d['tables']['items']}, 'Exact34 eligible QA items required')
    for row in qa['items']:
        expected = next(x for x in contract['expectedItems'] if x['itemId'] == row['id'])
        require(row['code'] == next(x['code'] for x in d['tables']['items'] if x['id'] == row['id']), 'QA item code/version identity mismatch')
        require(row['eligible'] is True and row['passed'] is True and row['errors'] == [] and row['details']['evidenceBlueprintVerification']['familyStateFingerprint'] == expected['familyStateFingerprint'], 'Current passing exact-family item QA required')
    controls = load(args.typed_controls)
    require(controls['passed'] is True and controls['readOnlyExecuted'] is True and controls['projectRef'] == binding['projectRef'] and controls['manifestSha256'] == MANIFEST and controls['registrationSha256'] == d['registrationSha256'] and controls['fingerprintProofFileSha256'] == file_sha(args.fingerprint_proof), 'Actual same-key current production typed controls required')
    c.fresh(controls['capturedAt'], 'Actual current typed controls');c.fresh(controls['executedAt'],'Actual typed execution')
    require(controls['schemaVersion']=='haiedu-armenian7-unit3-current-typed-controls-v1'and controls['caseCount']==24 and controls['connector']=='supabase.execute_sql'and controls['querySha256']==file_sha(PRODUCTION/'typed-sql-controls.sql') and qa['typedControlsReceiptSha256']==file_sha(args.typed_controls),'Actual exact typed execution/query binding required')
    require(len(controls['cases']) == payload['actualSqlTypedControls'] == qa['actualSqlTypedControls'] == 24 and all(x['passed'] is True and x['actualScore'] == x['expectedScore'] for x in controls['cases']) and {x['expectedScore'] for x in controls['cases']} >= {0, 1}, 'Actual 24 accepted/wrong typed controls must pass')
    frozen=load(Path('/workspace/armenian-7-unit-03-private-20261203/typed-controls.json'))
    require(frozen['unit']=='ARM7-U03' and len(frozen['cases'])==24,'Exact frozen24 typed controls required')
    bycode={x['code']:x['id'] for x in d['tables']['items']}
    for n,(wanted,actual_case) in enumerate(zip(frozen['cases'],controls['cases'])):
        require(actual_case['label']=='typed-case-'+str(n) and actual_case['itemCode']==wanted['itemCode'] and actual_case['itemId']==bycode[wanted['itemCode']] and actual_case['expectedScore']==(1 if wanted['expectedCorrect'] else 0),'Actual typed controls must retain exact frozen ordering/item/expected outcome')
    return contract, proof, payload, qa, controls

def unit3_contract(d,p):
    require(d['diagnosticItems']==3 and d['practiceItems']==31 and len(d['tables']['items'])==34 and len(d['tables']['unit_material_versions'])==6,'Exact34/D3/P31/six-guide contract required')
    require(set(d['ids']['skills'])==set(MANDATORY_COMPONENTS+ADDITIONAL_COMPONENTS),'Exactly six accepted editorial skills required')
    canonical=sorted(d['tables']['learning_outcomes'],key=lambda x:x['sequence_order'])
    snapshots=sorted(d['tables']['curriculum_release_outcomes'],key=lambda x:x['sequence_order_snapshot'])
    require([x['official_code'] for x in canonical]==[None,None,'1․','2․'] and [x['official_code_snapshot'] for x in snapshots]==[None,None,'1․','2․'],'Actual null mandatory identifiers and separately printed additional codes required')
    scopes={x['skill_code_snapshot']:x['disposition_snapshot'] for x in d['tables']['curriculum_release_skills']}
    require(all(scopes[c]=='additional_only' for c in ADDITIONAL_COMPONENTS) and all(scopes[c]=='partial_mandatory_scope' for c in MANDATORY_COMPONENTS),'Additional scope cannot be promoted into mandatory attainment')
    require(set(p['policies'])=={'diagnostic','practice'},'Only Diagnostic/Practice policies allowed')
    diagnostic,practice=p['policies']['diagnostic'],p['policies']['practice']
    require(diagnostic['plannedQuestionCount']==3 and diagnostic['deliveredSkillIds']==[d['ids']['skills'][c] for c in MANDATORY_COMPONENTS] and diagnostic['baselineRequired'] is False,'Only mandatory partial components may gate initial completion')
    require(practice['plannedQuestionCount']==8 and set(practice['deliveredSkillIds'])==set(d['ids']['skills'].values()) and practice['baselineRequired'] is True,'Unchanged maximum8 finite familiar Practice must include all six skills')
    form=d['ids']['forms']['DA'];links=p['tables']['assessment_form_items']
    items={x['id']:x for x in d['tables']['items']}
    require(len(links)==3 and {items[x['item_id']]['code'] for x in links if x['form_id']==form}=={c+'-P01' for c in MANDATORY_COMPONENTS},'Exact S01/S05/S06 P01 familiar starting form required')
    require(p['tables']['runtime_builds']==[] and len(d['teacherTaskDefinitions'] if isinstance(d['teacherTaskDefinitions'],list) else [None]*d['teacherTaskDefinitions'])==2,'No runtime creation; exactly two private unassigned teacher templates')

def execution_binding(c,path,result_path,allowed,*,readonly):
    binding=load(path)
    require(binding['projectRef']=='xzyjvwiiibuarpotppid' and binding['connector']=='supabase.execute_sql' and binding['readOnlyExecuted'] is readonly,'Actual exact-project connector execution binding required')
    c.fresh(binding['executedAt'],'Actual connector execution binding')
    require(binding['querySha256'] in allowed and binding['resultFileSha256']==file_sha(result_path),'Actual execution must bind reviewed query and retained result bytes')
    return binding

def inactive_proof(c,d):
    path=PRODUCTION/'inactive-readback.json';state=load(path)
    require(state['schemaVersion']=='haiedu-armenian7-unit3-inactive-readback-v1' and state['manifestSha256']==MANIFEST,'Actual explicit inactive producer required')
    c.fresh(state['capturedAt'],'Actual inactive imported production state')
    expected={'draftItems':34,'draftGuides':6,'itemsPerForm':3,'releaseStatus':'draft','startingForms':1,'applicationTables':152,'newLearnerSessions':0,'activePolicyBindings':0,'runtimeBindingStatus':'inactive'}
    require(all(state[k]==v for k,v in expected.items()),'Actual exact approved-first/inactive publication import required')
    original=BASE/'executable-imports/sql/040-inactive-readback.sql'
    binding=execution_binding(c,PRODUCTION/'inactive-execution-binding.json',path,reviewed_queries('040-inactive-readback',BASE/'executable-imports/sql-index.json',original),readonly=True)
    return state,binding

def preservation(c, d, p):
    predicates = c.preservation_predicates(d, p)
    item_ids = c.values(x['id'] for x in d['tables']['items'])
    for table in ['item_qa_runs', 'item_reviews']:
        predicates['public.' + table] = 'item_id not in (' + item_ids + ')'
    for table in ['public.curriculum_release_gate_checks', 'public.assessment_policy_bindings', 'private.active_curriculum_release_units']:
        predicates[table] = 'curriculum_release_id<>' + c.lit(d['ids']['release'])
    return predicates

def guarded(c, d, p, preflight, readback, body, stage, commit=True):
    predicates = preservation(c, d, p)
    aggregate = "select jsonb_build_object('rows',count(*),'md5',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),''))) from %I.%I r where %s"
    capture = "for inventory_table in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop pred:=coalesce(" + c.jsql(predicates) + "->>(inventory_table.schemaname||'.'||inventory_table.tablename),'true');execute format(" + c.lit(aggregate) + ",inventory_table.schemaname,inventory_table.tablename,pred) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',inventory_table.schemaname,'table',inventory_table.tablename,'state',state));end loop;"
    sql = "begin;set local timezone='UTC';set local lock_timeout='5s';set local statement_timeout='90s';do $activation$ declare inventory_table record;pred text;state jsonb;inventory jsonb:='[]';before_rows jsonb;begin "
    sql += c.fail_if('not true', 'actual_exact_owner_publication_approval_required') + c.production_guard(d, p, preflight, readback) + capture + 'before_rows:=inventory;' + body + "inventory:='[]';" + capture + c.fail_if('inventory is distinct from before_rows', 'preexisting_public_private_rows_changed')
    sql += "perform set_config('haiedu.armenian_publication_receipt',jsonb_build_object('manifestSha256'," + c.lit(MANIFEST) + ",'stage'," + c.lit(stage) + ",'preservedTables',jsonb_array_length(before_rows),'humanSmeApproved',false,'learnerSessions'," + str(preflight['learnerSessions']) + ",'learnerAnswers'," + str(preflight['learnerAnswers']) + ")::text,true);end $activation$;select current_setting('haiedu.armenian_publication_receipt')::jsonb as publication_receipt;" + ('commit;' if commit else 'rollback;') + '\n'
    return sql

def exact_drafts(c, d, config):
    body = ''.join(c.exact_rows(t, rows, ('fingerprint',) if t == 'unit_material_versions' else ()) for t, rows in d['tables'].items())
    body += ''.join(c.exact_rows(t, rows) for t, rows in config.items() if rows)
    item_ids = c.values(x['id'] for x in d['tables']['items'])
    body += c.fail_if('(select count(*) from public.items where skill_id in (' + c.values(d['ids']['skills'].values()) + '))<>34 or (select count(*) from public.item_versions where item_id in (' + item_ids + '))<>34', 'exact34_draft_items_and_versions_required')
    body += c.fail_if('exists(select 1 from public.item_reviews where item_id in (' + item_ids + '))', 'draft_items_must_have_no_prior_approval')
    body += c.fail_if('exists(select 1 from public.assessment_policy_bindings where curriculum_release_id=' + c.lit(d['ids']['release']) + ')', 'no_preexisting_new_release_policy_binding')
    for a in d['versionAttachments']:
        body += c.fail_if('not exists(select 1 from public.item_versions where id=' + c.lit(a['versionId']) + ' and item_id=' + c.lit(a['itemId']) + " and version_no=1 and snapshot->'authoringReview'=" + c.jsql(a['context']) + " and snapshot-'authoringReview'=private.current_item_version_snapshot(item_id))", 'exact_immutable_current_draft_version_required')
    return body

def release_notes():
    return 'Exact owner-approved Armenian7 Unit3 learning-only pilot '+MANIFEST+'; independent human SME review deferred, not passed. Existing programme/source/book and Units1+2 unchanged; no school marks, Mastery/Review, recordings, new assignments or learner reset.'

def final_guards(c, d, p, config, preflight, readback):
    ids = d['ids']
    lit, fail = c.lit, c.fail_if
    body = c.production_guard(d, p, preflight, readback)
    for key in ['existingUnit1Release','existingUnit2Release']:
        body += fail('not exists(select 1 from public.curriculum_releases where id='+lit(ids[key])+" and subject_program_id="+lit(ids['programme'])+" and status in('pilot','production'))",'both_existing_Armenian_units_must_remain_active')
    body += fail("md5(pg_get_functiondef(to_regprocedure('public.version_template_remediation_guide()'))) is distinct from "+lit(preflight['remediationVersionTriggerHash']),'verified_template_help_lifecycle_function_changed')
    for table in ['units', 'topics', 'learning_outcomes', 'skills']:
        rows = copy.deepcopy(d['tables'][table])
        for row in rows:
            row['status'] = 'published'
        body += c.exact_rows(table, rows)
    for table, rows in d['tables'].items():
        if table not in {'subjects', 'subject_programs', 'textbooks', 'units', 'topics', 'learning_outcomes', 'skills', 'curriculum_releases', 'items', 'item_templates', 'unit_material_versions', 'item_template_remediation_guides'}:
            body += c.exact_rows(table, rows)
    release=copy.deepcopy(d['tables']['curriculum_releases'][0]);release.update(status='pilot',activated_by=preflight['actor']['id'],notes=release_notes())
    body += c.exact_rows('curriculum_releases',[release],('activated_at',))
    body += fail('not exists(select 1 from public.curriculum_releases where id=' + lit(ids['release']) + " and status='pilot' and activated_at is not null and activated_by=" + lit(preflight['actor']['id']) + ')', 'exact_new_armenian_pilot_required')
    item_ids = c.values(x['id'] for x in d['tables']['items'])
    body += fail('(select count(*) from public.items where id in (' + item_ids + ") and status='published' and review_status='approved' and version_no=1)<>34 or (select count(*) from public.item_versions where item_id in (" + item_ids + '))<>34', 'exact34_approved_immutable_versions_required')
    body += fail('(select count(*) from public.item_reviews where item_id in (' + item_ids + ") and version_no=1 and decision='approved' and review_type='content' and reviewer_id=" + lit(preflight['actor']['id']) + ')<>34', 'normal34_version_specific_approval_records_required')
    body += 'perform private.assert_item_version_snapshot(id,1) from public.items where id in (' + item_ids + ');'
    for table, wanted_status in [('item_templates', 'active'), ('item_template_remediation_guides', 'published')]:
        rows = copy.deepcopy(d['tables'][table])
        for row in rows:
            if table == 'item_template_remediation_guides' and row['status'] != wanted_status:
                # Existing BEFORE UPDATE lifecycle trigger includes status in
                # its comparison; publication increments this help counter only.
                row['guide_version'] += 1
            row['status'] = wanted_status
        body += c.exact_rows(table, rows)
        if table == 'item_template_remediation_guides':
            for original, published in zip(d['tables'][table], rows):
                require(original['status'] == 'draft' and original['guide_version'] == 1 and published['guide_version'] == 2, 'Exact accepted draft-v1 to published-v2 template-help lifecycle required')
                for version in (original, published):
                    snapshot = {'itemTemplateId': version['item_template_id'], 'triggerErrorCode': version['trigger_error_code'], 'titleHy': version['title_hy'],
                                'strategyHy': version['strategy_hy'], 'hint1Hy': version['hint_1_hy'], 'hint2Hy': version['hint_2_hy'], 'workedExampleHy': version['worked_example_hy'],
                                'allowedParameterKeys': version['allowed_parameter_keys'], 'metadata': version['metadata'], 'status': version['status']}
                    body += fail("not exists(select 1 from public.remediation_guide_versions v where v.guide_scope='template' and v.guide_source_id=" + lit(version['id']) + ' and v.guide_version=' + str(version['guide_version']) + ' and v.content_snapshot=' + c.jsql(snapshot) + ' and v.content_fingerprint=md5(' + c.jsql(snapshot) + '::text))', 'exact_template_help_lifecycle_snapshot_required')
                body += fail("(select count(*) from public.remediation_guide_versions v where v.guide_scope='template' and v.guide_source_id=" + lit(original['id']) + ')<>2', 'exact_two_normal_template_help_lifecycle_snapshots_required')
    body += fail('(select count(*) from public.unit_material_versions where id in (' + c.values(ids['materials'].values()) + ") and kind='guide' and status='approved' and reviewed_at is not null and qa->'passed'='true'::jsonb and qa->>'fingerprint'=fingerprint)<>6", 'six_guarded_approved_guides_required')
    body += c.exact_rows('unit_material_versions', d['tables']['unit_material_versions'], ('fingerprint', 'qa', 'status', 'reviewed_by', 'reviewed_at'))
    for table, original in config.items():
        if not original:
            continue
        rows = copy.deepcopy(original)
        if table == 'learning_model_runtime_bindings':
            for row in rows:
                row['status'] = 'active'
        elif table == 'assessment_pools':
            for row in rows:
                if row['purpose'] in ('diagnostic', 'practice'):
                    row['status'] = 'active'
        elif table == 'assessment_blueprints':
            for row in rows:
                row['status'] = 'pilot'
        elif table == 'assessment_forms':
            for row in rows:
                row['status'] = 'active'
        body += c.exact_rows(table, rows)
    body += fail('(select count(*) from public.assessment_policy_bindings where curriculum_release_id=' + lit(ids['release']) + ')<>2', 'exactly_Diagnostic_Practice_bindings_required')
    for policy in p['policies'].values():
        body += fail('not exists(select 1 from public.assessment_policy_bindings where curriculum_release_id=' + lit(ids['release']) + ' and policy_snapshot=' + c.jsql(policy) + ')', 'exact_accepted_Diagnostic_Practice_policy_required')
    mastery = ids['unconfiguredMastery']
    body += fail('exists(select 1 from public.assessment_policy_bindings where assessment_blueprint_id=' + lit(mastery['blueprint']) + ') or exists(select 1 from public.assessment_blueprint_items where assessment_blueprint_id=' + lit(mastery['blueprint']) + ') or exists(select 1 from public.assessment_pool_items where pool_id=' + lit(mastery['pool']) + ') or exists(select 1 from public.assessment_forms where pool_id=' + lit(mastery['pool']) + ')', 'structural_Masterymust_remain_empty_and_unbound')
    form = ids['forms']['DA']
    body += fail('(select count(*) from public.assessment_form_items where form_id=' + lit(form) + ')<>3', 'one_familiar_three_question_form_required')
    for code in MANDATORY_COMPONENTS:
        skill=ids['skills'][code]
        body += fail('(select count(*) from public.assessment_form_items f join public.items i on i.id=f.item_id where f.form_id=' + lit(form) + ' and i.skill_id=' + lit(skill) + ')<>1', 'one_form_item_per_mandatory_partial_component_required')
    for code in ADDITIONAL_COMPONENTS:
        body += fail('exists(select 1 from public.assessment_form_items f join public.items i on i.id=f.item_id where f.form_id=' + lit(form) + ' and i.skill_id=' + lit(ids['skills'][code]) + ')', 'additional_components_must_not_gate_initial_completion')
    body += fail("not exists(select 1 from public.curriculum_release_gate_checks where curriculum_release_id=" + lit(ids['release']) + " and gate_code='external_sme_approved' and status='pending' and checked_by is null)", 'human_specialist_gate_must_remain_pending')
    body += fail('exists(select 1 from public.written_task_versions where curriculum_release_id=' + lit(ids['release']) + ')', 'private_teacher_templates_must_not_become_published_writing_tasks')
    body += fail('(select count(*) from public.assessment_pool_items where pool_id='+lit(ids['pools']['practice'])+' and enabled)<>31','exact31_familiar_practice_items_required')
    return body

def live_publication_receipt():
    receipt=load(LIVE_AUTHORITY)
    require(receipt['acceptanceSha256']==sha({k:v for k,v in receipt.items() if k!='acceptanceSha256'}),'Actual live owner receipt self-hash differs')
    require(receipt['schemaVersion']=='haiedu-armenian7-unit3-exact-owner-publication-acceptance-v1' and receipt['approved'] is True and receipt['manifestSha256']==MANIFEST and receipt['registrationSha256']==LOCAL_REGISTRATION and receipt['configurationProposalSha256']==LOCAL_PROPOSAL and isinstance(receipt['ownerDecision'],str) and receipt['ownerDecision'].strip(),'Actual literal exact Unit3 live owner authority required')
    for field in ['specificProductionContentChangesApproved','specificLiveSaveAndActivateApproved','normalVersionSpecificApprovalsApproved','materialsAndLearningContractAccepted','modelConfigurationAccepted','individualManualReviewWaived','humanSpecialistReviewDeferred','sourcePublicationApproved','sourceMergeAfterRequiredCiApproved','recordingsDeferred','privateTeacherTemplatesNotAssigned','additionalSkillsNotInitialGate']:
        require(receipt[field] is True,'Actual accepted live scope missing:'+field)
    for field in ['independentSmeApproved','existingLearnerResetApproved','newRuntimeSchemaBrowserChangeIncluded']:
        require(receipt[field] is False,'Live authority may not invent SME/reset/runtime scope:'+field)
    return receipt

def compile_all(c, m, d, p, preflight, readback, owner, browser, args):
    live=live_publication_receipt()
    inactive,inactive_binding=inactive_proof(c,d)
    delivery, delivery_sha = source_delivery(c, p, browser)
    contract, proof, payload, qa, controls = current_qa(c, m, d, args)
    configured_path = BASE / 'executable-imports/publication-configuration.json'
    configured = load(configured_path)
    require(configured['reviewManifestSha256']==MANIFEST and configured['approvedModelFirstInsertOnly']is True and configured['runtimeRowsInserted']==0,'Exact approved-first-insert inactive imports required')
    config=configured['tables'];require(config==p['tables'],'Exact imported approved configuration required')
    require(config['learning_model_configurations'][0]['configuration_kind'] == 'approved' and config['learning_model_configurations'][0]['configuration'] == p['tables']['learning_model_configurations'][0]['configuration'] and config['learning_model_runtime_bindings'][0]['status'] == 'inactive', 'Approved immutable model body and inactive existing binding required')
    actor, ids = preflight['actor']['id'], d['ids']
    lit, fail = c.lit, c.fail_if
    fresh_guard = fail(c.fingerprint_projection(d, contract) + ' is distinct from ' + c.jsql(proof['current']), 'actual_current_fingerprint_proof_changed')
    drafts = exact_drafts(c, d, config)
    provenance = {'specificLivePublicationApproval':live,'specificLivePublicationApprovalSha256':file_sha(LIVE_AUTHORITY),'kind': KIND, 'manifestSha256': MANIFEST, 'privatePacketSha256': m['privatePacketSha256'], 'currentProductionFingerprintProofSha256': file_sha(args.fingerprint_proof), 'productionBinding': payload['executionBinding'], 'sourceDeliveryProofSha256': delivery_sha, 'deliveredSourceCommit': delivery['sourceCommit'], 'currentSqlImplementationHashes': proof['current']['sqlImplementationHashes'], 'evaluatorAndHelperSourceFiles': qa['sourceFiles'], 'typedControlsSha256': file_sha(args.typed_controls), 'productionContentExported': False, 'actualProductionRowExportClaimed': False}
    qrows = [{'id': str(uuid.uuid5(uuid.NAMESPACE_URL, d['namespace'] + 'production-publication:qa-v1:' + row['code'])), 'item_id': row['id'], 'version_no': 1, 'run_by': actor, 'passed': True, 'errors': row['errors'], 'warnings': row['warnings'], 'details': {**row['details'], 'verificationProvenance': provenance}} for row in qa['items']]
    scripts = []
    def emit(name, sql):
        # Both activation variants are built once from the same body. The
        # commit remains withheld until real rollback/restoration proof.
        path=('withheld/' if name=='071-activate-commit' else 'sql/')+name+('.sql.pending' if name=='071-activate-commit' else '.sql')
        save(path,sql)
        scripts.append({'name':name,'sha256':sha(sql.encode()),'bytes':len(sql.encode()),'path':path,'executable':name!='071-activate-commit'})
    for start in range(0, 34, 10):
        batch = qrows[start:start + 10]
        body = drafts + fresh_guard + fail('exists(select 1 from public.item_qa_runs where id in (' + c.values(x['id'] for x in batch) + '))', 'exact_current_QA_receipts_already_recorded') + c.insert('item_qa_runs', batch)
        emit('060-current-production-qa-' + str(start // 10 + 1).zfill(2), guarded(c, d, p, preflight, readback, body, 'current-production-qa-' + str(start // 10 + 1).zfill(2)))
    activation = drafts + fresh_guard + ''.join(c.exact_rows('item_qa_runs', [row]) for row in qrows)
    note = js({'ownerAcceptance': owner, 'manifestSha256': MANIFEST, 'qaInputSha256': file_sha(args.qa_input), 'qaResultSha256': file_sha(args.qa_results), 'verificationProvenance': provenance, 'method': 'Exact owner-authorized bounded MVP administrative content acceptance through normal current-family-QA service; individual manual review waived; independent human specialist/exposure review deferred, not passed. No signed-in human/MFA claim.'})
    activation += "declare iid uuid;result jsonb;begin for iid in select id from public.items where id in (" + c.values(x['id'] for x in d['tables']['items']) + ") order by id loop result:=public.approve_item_if_family_qa_current(iid," + lit(actor) + ",'content'," + lit(note) + ");if result->'approved' is distinct from 'true'::jsonb then raise exception 'normal_content_approval_service_refused:%',iid;end if;end loop;end;"
    activation += "declare material public.unit_material_versions%rowtype;issues jsonb;begin for material in select * from public.unit_material_versions where id in (" + c.values(ids['materials'].values()) + ") order by id for update loop issues:=private.unit_material_issues(material);if issues<>'[]'::jsonb then raise exception 'actual_guide_SQL_QA_refused:%',material.material_key;end if;update public.unit_material_versions set qa=jsonb_build_object('passed',true,'issues',issues,'fingerprint',fingerprint,'administrativeAcceptance'," + c.jsql(owner) + "),status='approved',reviewed_by=" + lit(actor) + ",reviewed_at=clock_timestamp() where id=material.id;insert into public.unit_material_events(material_version_id,event,actor_id,aal,detail) values(material.id,'qa'," + lit(actor) + ",null,jsonb_build_object('issues',issues,'fingerprint',material.fingerprint,'method','Actual SQL QA under exact owner-authorized administrative publication; no auth-session/MFA claim'));insert into public.unit_material_events(material_version_id,event,actor_id,aal,detail) values(material.id,'approved'," + lit(actor) + ",null," + c.jsql(owner) + ");end loop;end;"
    for table, key, values, status in [('item_templates', 'id', [x['id'] for x in d['tables']['item_templates']], 'active'), ('learning_model_runtime_bindings', 'id', [ids['runtimeBinding']], 'active'), ('assessment_pools', 'id', [x['assessment_pool_id'] for x in p['tables']['assessment_blueprints'] if 'assessmentPolicy' in x['configuration_snapshot']], 'active'), ('assessment_forms', 'id', list(ids['forms'].values()), 'active')]:
        activation += 'update public.' + table + ' set status=' + lit(status) + ' where ' + key + ' in (' + c.values(values) + ');'
    activation += "update public.item_template_remediation_guides set status='published',guide_version=guide_version+1 where id in("+c.values(x['id']for x in d['tables']['item_template_remediation_guides'])+")and status='draft'and guide_version=1;"
    activation += "update public.assessment_blueprints set status='pilot',published_at=clock_timestamp() where curriculum_release_id=" + lit(ids['release']) + " and status='draft';"
    for gate in ['official_programme_identified', 'normative_sources_registered', 'outcomes_reconciled', 'skills_mapped', 'assessment_scope_bound', 'content_qa_passed', 'external_sme_approved']:
        passed = gate != 'external_sme_approved'
        activation += c.insert('curriculum_release_gate_checks', [{'curriculum_release_id': ids['release'], 'gate_code': gate, 'status': 'passed' if passed else 'pending', 'evidence': {'manifestSha256': MANIFEST, 'ownerAcceptance': owner, 'independentSmeApproved': False, 'specialistExposureReviewPassed': False, 'verificationProvenance': provenance}, 'notes': 'Technical/source/current QA supports this exact provisional learning-only pilot' if passed else 'Owner explicitly deferred independent human specialist/exposure review; not passed by technical QA', 'checked_at': datetime.now(timezone.utc).isoformat() if passed else None, 'checked_by': actor if passed else None}])
    for table in ['units', 'topics', 'learning_outcomes', 'skills']:
        activation += 'update public.' + table + " set status='published' where id in (" + c.values(x['id'] for x in d['tables'][table]) + ") and status='draft';"
    activation += "update public.curriculum_releases set status='pilot',activated_by="+lit(actor)+',notes='+lit(release_notes())+' where id='+lit(ids['release'])+"and status='draft';"

    for blueprint in p['tables']['assessment_blueprints']:
        if 'assessmentPolicy' in blueprint['configuration_snapshot']:
            activation += 'perform public.service_bind_assessment_policy(' + lit(blueprint['id']) + ');'
    final = final_guards(c, d, p, config, preflight, readback)
    activation += final
    emit('070-activate-rollback', guarded(c, d, p, preflight, readback, activation, 'activation-rollback', False))
    emit('071-activate-commit', guarded(c, d, p, preflight, readback, activation, 'activation-commit', True))
    item_scope = c.values(x['id'] for x in d['tables']['items'])
    help_scope = c.values(x['id'] for x in d['tables']['item_template_remediation_guides'])
    result_fields = [
        "'manifestSha256'," + lit(MANIFEST), "'capturedAt',clock_timestamp()", "'subject',(select code from public.subjects where id=" + lit(ids['subject']) + ')',
        "'releaseStatus',(select status from public.curriculum_releases where id=" + lit(ids['release']) + ')',
        "'approvedVersions',(select count(*) from public.items i join public.item_versions v on v.item_id=i.id and v.version_no=i.version_no where i.id in (" + item_scope + ") and i.status='published' and i.review_status='approved' and v.version_no=1)",
        "'currentQaVersions',(select count(distinct(item_id,version_no)) from public.item_qa_runs where item_id in (" + item_scope + ') and version_no=1 and passed)',
        "'contentReviews',(select count(*) from public.item_reviews where item_id in (" + item_scope + ") and version_no=1 and review_type='content' and decision='approved')",
        "'guides',(select count(*) from public.unit_material_versions where id in (" + c.values(ids['materials'].values()) + ") and kind='guide' and status='approved' and version_no=1)",
        "'startingForms',(select count(*) from public.assessment_forms where id in (" + c.values(ids['forms'].values()) + ") and status='active')",
        "'questionsPerForm',(select count(*) from public.assessment_form_items where form_id=" + lit(ids['forms']['DA']) + ')',
        "'practiceItems',(select count(*) from public.assessment_pool_items where pool_id=" + lit(ids['pools']['practice']) + ' and enabled)',
        "'templateHelpPublishedAtVersion2',(select count(*) from public.item_template_remediation_guides where id in (" + help_scope + ") and status='published' and guide_version=2)",
        "'derivedDraftSnapshots',(select count(*) from public.remediation_guide_versions where guide_scope='template' and guide_source_id in (" + help_scope + ") and guide_version=1 and content_snapshot->>'status'='draft')",
        "'derivedPublishedSnapshots',(select count(*) from public.remediation_guide_versions where guide_scope='template' and guide_source_id in (" + help_scope + ") and guide_version=2 and content_snapshot->>'status'='published')",
        "'configuredModes',(select jsonb_agg(policy_snapshot->>'mode' order by policy_snapshot->>'mode') from public.assessment_policy_bindings where curriculum_release_id=" + lit(ids['release']) + ')',
        "'MasteryReviewBindings',(select count(*) from public.assessment_policy_bindings where curriculum_release_id=" + lit(ids['release']) + " and policy_snapshot->>'mode' in ('mastery_check','chapter_review'))",
        "'newLearnerSessions',(select count(*) from public.learning_sessions where curriculum_release_id=" + lit(ids['release']) + ')',
        "'humanSpecialistReview',(select status from public.curriculum_release_gate_checks where curriculum_release_id=" + lit(ids['release']) + " and gate_code='external_sme_approved')",
        "'teacherTasksCreatedByPublication',0", "'applicationTables',(select count(*) from pg_tables where schemaname in ('public','private'))",
        "'learnerSessions',(select count(*) from public.learning_sessions)", "'learnerAnswers',(select count(*) from public.attempts)",
        "'oldRows',current_setting('haiedu.armenian_preserved_rows')::jsonb"]
    result = 'jsonb_build_object(' + ','.join(result_fields) + ')'
    aggregate = "select jsonb_build_object('rows',count(*),'md5',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),''))) from %I.%I r where %s"
    capture = "for inventory_table in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop pred:=coalesce(" + c.jsql(preservation(c, d, p)) + "->>(inventory_table.schemaname||'.'||inventory_table.tablename),'true');execute format(" + lit(aggregate) + ",inventory_table.schemaname,inventory_table.tablename,pred) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',inventory_table.schemaname,'table',inventory_table.tablename,'state',state));end loop;perform set_config('haiedu.armenian_preserved_rows',inventory::text,true);"
    emit('080-bounded-readback', "begin read only;set local timezone='UTC';set local statement_timeout='90s';do $readback$ declare inventory_table record;pred text;state jsonb;inventory jsonb:='[]';begin " + final + capture + 'end $readback$;select ' + result + ' as publication_readback;commit;\n')
    save('sql-index.json', scripts)
    save('compile-provenance.json', {'manifestSha256': MANIFEST, 'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'], 'sourceDeliveryProofSha256': delivery_sha, 'ownerReceiptSha256': file_sha(BASE / 'owner-publication-acceptance.json'), 'specificLivePublicationApprovalSha256':file_sha(LIVE_AUTHORITY),'qaInputSha256': file_sha(args.qa_input), 'qaResultsSha256': file_sha(args.qa_results), 'fingerprintProofSha256': file_sha(args.fingerprint_proof), 'fingerprintExecutionBindingSha256': file_sha(args.fingerprint_binding), 'typedControlsSha256': file_sha(args.typed_controls), 'inactiveReadbackSha256':file_sha(PRODUCTION/'inactive-readback.json'),'inactiveExecutionBindingSha256':file_sha(PRODUCTION/'inactive-execution-binding.json'),'helperSourceSha256': HELPER_SHA, 'builderSourceSha256': file_sha(Path(__file__)), 'sqlFiles': len(scripts), 'commitSqlWithheld':True,'sqlExecutedByBuilder': False, 'actualSourceAndCurrentQaReceiptsValidated': True, 'productionPublicationExecuted': False, 'humanSmeApproved': False, 'independentFinalSqlReviewAndParsingRequired': True})
    return {'compiledOnly': True, 'sqlFiles': len(scripts), 'manifestSha256': MANIFEST, 'productionExecuted': False}

def pending_plan():
    inputs=['owner-publication-acceptance.json','publication-plan.json','curriculum/registration.json','configuration-proposal.json','fingerprint-private-packet.json','executable-imports/publication-configuration.json','executable-imports/fingerprint-contract.json','production/inactive-readback.json','production/inactive-execution-binding.json','production/current-fingerprint-proof.json','production/fingerprint-execution-binding.json','production/production-qa-input.json','production/production-qa-results.json','production/typed-sql-controls.json','production/typed-sql-controls.sql','production/source-delivery-proof.json']
    save('dependency-contract.json',{'schemaVersion':'haiedu-armenian7-unit3-activation-dependencies-v1','manifestSha256':MANIFEST,'localRegistrationSha256':LOCAL_REGISTRATION,'localProposalSha256':LOCAL_PROPOSAL,'requiredInputPaths':inputs,'requiredCiJobs':sorted(CI_JOBS),'requiredUniqueDomains':sorted(DOMAINS),'expectedQa':{'items':34,'choiceCases':93,'typedItems':3,'actualSqlGuideChecks':6,'actualSqlTypedControls':24},'fingerprintProducerSchema':'haiedu-armenian7-production-fingerprint-proof-v1','inactiveProducerSchema':'haiedu-armenian7-unit3-inactive-readback-v1','actualCurrentQaSourceDeliveryOrInactiveStateClaimed':False,'commitReleaseRequires':['production/rollback-rehearsal-result.json','production/rollback-execution-binding.json','production/rollback-independent-readback.json','production/before-import-old-rows.json'],'rollbackRestorationShape':'Retain Unit2 passed/all152OldRowsExactlyRestored/pendingLocalInventoryComparison=false/actualState/inventory structure; bind independent040+old-row read executions and actual result files.','qualifiedPriorBuilderSha256':PRIOR_BUILDER_SHA,'transport':{'literalHelperSha256':TRANSPORT_SHA,'exactDoEnvelopeHelperSha256':ENVELOPE_SHA,'exactImportEnvelopeHelperSha256':IMPORT_TRANSPORT_SHA,'fullOriginalBytesMustReconstruct':True,'oneTransactionNoNewObjects':True},'productionExecuted':False})
    save('activation-plan.json',{'manifestSha256':MANIFEST,'status':'Offline pending plan only; compile requires actual fresh inactive/fingerprint/currentQA/sourceCI/public-domain/live-owner receipts','normalVersionApprovals':34,'guides':6,'D3Forms':1,'practiceItems':31,'policyBindings':['diagnostic','practice'],'MasteryReviewBindings':0,'additionalComponentsNotInitiallyGated':ADDITIONAL_COMPONENTS,'mandatoryPartialInitialComponents':MANDATORY_COMPONENTS,'nullMandatoryOutcomeCodesPreserved':True,'all152OldRowsIncludingUnits1And2Preserved':True,'teacherTasksCreated':0,'recordings':'deferred','learnerResetIncluded':False,'runtimeSchemaChangeIncluded':False,'qaOrSourceDeliveryClaimed':False,'productionExecuted':False,'commitSqlWithheldUntilActualRollbackAndIndependentRestoration':True,'intendedSqlFiles':['060-current-production-qa-01..04','070-activate-rollback','071-activate-commit (withheld)','080-bounded-readback'],'independentSqlPlpgsqlParsingAndTransportReviewRequired':True})
    return {'planOnly':True,'manifestSha256':MANIFEST,'sqlGenerated':False,'productionExecuted':False}

def release_commit(c,m,d,p,preflight,readback,owner,browser,args):
    provenance=load(OUT/'compile-provenance.json');index=load(OUT/'sql-index.json');rows={x['name']:x for x in index}
    require(provenance['manifestSha256']==MANIFEST and provenance['registrationSha256']==d['registrationSha256'] and provenance['builderSourceSha256']==file_sha(Path(__file__)) and provenance['helperSourceSha256']==HELPER_SHA,'Original compiled exact activation provenance required')
    live_publication_receipt();source_delivery(c,p,browser);current_qa(c,m,d,args)
    for key,path in [('sourceDeliveryProofSha256',PRODUCTION/'source-delivery-proof.json'),('ownerReceiptSha256',BASE/'owner-publication-acceptance.json'),('specificLivePublicationApprovalSha256',LIVE_AUTHORITY),('qaInputSha256',args.qa_input),('qaResultsSha256',args.qa_results),('fingerprintProofSha256',args.fingerprint_proof),('fingerprintExecutionBindingSha256',args.fingerprint_binding),('typedControlsSha256',args.typed_controls)]:
        require(provenance[key]==file_sha(path),'Compiled activation input changed:'+key)
    rollback_path=OUT/'sql/070-activate-rollback.sql';pending=OUT/rows['071-activate-commit']['path']
    require(file_sha(rollback_path)==rows['070-activate-rollback']['sha256'] and file_sha(pending)==rows['071-activate-commit']['sha256'],'Original paired activation SQL changed')
    rehearsal_path=PRODUCTION/'rollback-rehearsal-result.json';rehearsal=load(rehearsal_path)
    require(rehearsal['stage']=='activation-rollback' and rehearsal['manifestSha256']==MANIFEST and rehearsal['preservedTables']==152 and rehearsal['humanSmeApproved'] is False and rehearsal['learnerSessions']==preflight['learnerSessions'] and rehearsal['learnerAnswers']==preflight['learnerAnswers'],'Actual rollback SQL receipt required')
    rollback_binding=execution_binding(c,PRODUCTION/'rollback-execution-binding.json',rehearsal_path,reviewed_queries('070-activate-rollback',OUT/'sql-index.json',rollback_path),readonly=False)
    restored=load(PRODUCTION/'rollback-independent-readback.json');before=load(PRODUCTION/'before-import-old-rows.json')
    require(restored['passed'] is True and restored['all152OldRowsExactlyRestored'] is True and restored['pendingLocalInventoryComparison'] is False,'Actual independent completed restoration proof required')
    state=restored['actualState'];inventory=restored['inventory']
    c.fresh(state['capturedAt'],'Actual post-rollback inactive state');c.fresh(inventory['capturedAt'],'Actual post-rollback inventory')
    moment=lambda value:datetime.fromisoformat(value.replace('Z','+00:00'))
    require(all(moment(x['capturedAt'])>=moment(rollback_binding['executedAt']) for x in [state,inventory]),'Independent restoration reads must occur after actual rollback execution')
    require(state['manifestSha256']==MANIFEST and all(state[k]==v for k,v in {'draftItems':34,'draftGuides':6,'itemsPerForm':3,'releaseStatus':'draft','startingForms':1,'applicationTables':152,'newLearnerSessions':0,'activePolicyBindings':0,'runtimeBindingStatus':'inactive'}.items()),'Actual inactive state must be restored before commit release')
    require(len(before['oldRows'])==len(inventory['oldRows'])==152 and inventory['oldRows']==before['oldRows'],'All152 actual old inventories must exactly equal before-first-import origin')
    require(before['learnerSessions']==inventory['learnerSessions']==preflight['learnerSessions'] and before['learnerAnswers']==inventory['learnerAnswers']==preflight['learnerAnswers'],'Actual old learner counts must remain exact')
    bindings=restored['executionBindings'];require(set(bindings)=={'inactiveState','oldInventory'},'Both independent actual read executions required')
    for label,result in [('inactiveState',state),('oldInventory',inventory)]:
        bound=bindings[label];require(bound['projectRef']=='xzyjvwiiibuarpotppid' and bound['connector']=='supabase.execute_sql' and bound['readOnlyExecuted'] is True,'Actual same-project read-only restoration binding required')
        c.fresh(bound['executedAt'],'Actual restoration read execution')
        require(moment(bound['executedAt'])>=moment(rollback_binding['executedAt']),'Restoration execution must follow rollback execution')
        result_path=(BASE/bound['resultFile']).resolve();query_path=(BASE/bound['queryFile']).resolve()
        require(result_path.is_relative_to(BASE) and query_path.is_relative_to(BASE) and load(result_path)==result and file_sha(result_path)==bound['resultFileSha256'] and file_sha(query_path)==bound['querySha256'],'Restoration read query/result bytes must be retained exactly')
        if label=='inactiveState':require(bound['querySha256'] in reviewed_queries('040-inactive-readback',BASE/'executable-imports/sql-index.json',BASE/'executable-imports/sql/040-inactive-readback.sql'),'Reviewed040 restoration query required')
    # Release exactly the original pending commit bytes; never regenerate gate
    # timestamps or split the activation transaction after its rehearsal.
    commit=pending.read_text();rollback=rollback_path.read_text()
    require(commit.replace("'activation-commit'","'activation-rollback'").removesuffix('commit;\n')+'rollback;\n'==rollback,'Rehearsed and committed bodies must differ only in stage/end marker')
    save('sql/071-activate-commit.sql',commit)
    save('commit-release-proof.json',{'passed':True,'manifestSha256':MANIFEST,'originalSqlSha256':sha(commit.encode()),'rollbackOriginalSqlSha256':file_sha(rollback_path),'actualRollbackReceiptSha256':file_sha(rehearsal_path),'actualRollbackBindingSha256':file_sha(PRODUCTION/'rollback-execution-binding.json'),'actualIndependentRestorationSha256':file_sha(PRODUCTION/'rollback-independent-readback.json'),'originalBeforeImportInventorySha256':file_sha(PRODUCTION/'before-import-old-rows.json'),'all152OldRowsExactlyRestored':True,'originalCommitBytesReleasedUnchanged':True,'productionExecuted':False})
    return {'commitSqlReleasedOnly':True,'manifestSha256':MANIFEST,'productionExecuted':False}

def main():
    global HELPER_SHA
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage',nargs='?',choices=['plan','compile','release-commit'],default='plan')
    parser.add_argument('--reviewed-publication-helper-sha256',default=HELPER_SHA)
    parser.add_argument('--qa-input',type=Path,default=PRODUCTION/'production-qa-input.json')
    parser.add_argument('--qa-results',type=Path,default=PRODUCTION/'production-qa-results.json')
    parser.add_argument('--fingerprint-proof',type=Path,default=PRODUCTION/'current-fingerprint-proof.json')
    parser.add_argument('--fingerprint-binding',type=Path,default=PRODUCTION/'fingerprint-execution-binding.json')
    parser.add_argument('--typed-controls',type=Path,default=PRODUCTION/'typed-sql-controls.json')
    args=parser.parse_args()
    require(not OUT.is_symlink() and not OUT.resolve().is_relative_to(ROOT),'Protected output must remain outside repository')
    OUT.mkdir(parents=True,exist_ok=True,mode=0o700);OUT.chmod(0o700)
    if args.stage=='plan':result=pending_plan()
    else:
        HELPER_SHA=args.reviewed_publication_helper_sha256
        c,m,d,p,preflight,readback,owner,browser=load_inputs()
        result=compile_all(c,m,d,p,preflight,readback,owner,browser,args) if args.stage=='compile' else release_commit(c,m,d,p,preflight,readback,owner,browser,args)
    print(js(result))

if __name__=='__main__':main()
