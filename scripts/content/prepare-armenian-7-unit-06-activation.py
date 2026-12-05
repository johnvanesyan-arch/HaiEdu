#!/usr/bin/env python3
"""Private offline Unit6 activation preparation. Default plan only; never execute.
Compile refuses until actual current fingerprint/typed QA and delivered-source
receipts are present. Root alone executes reviewed SQL. All output stays in the
private activation-adapter-notes directory. Commit SQL is withheld until actual
rollback execution and independent full restoration are hash-bound and verified.
"""
import argparse
import copy
from collections import Counter
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import ast
import subprocess
import uuid
import sys
sys.dont_write_bytecode = True
ROOT=Path(__file__).resolve().parents[2]
BASE=Path('/workspace/armenian-7-unit-06-publication-private-20261205')
PRODUCTION=BASE/'production'
OUT=BASE/'activation-adapter-notes'
LIVE_AUTHORITY=BASE/'owner-publication-acceptance.json'
MANIFEST='e71936714995eefde69fc17d1c35b08e33bb5ec8152351e75ea6ce994fb33354'
PREPARED_PACKET_SHA='5e26041f8f7e6d62574e70a6773d56ed9128c2c5635130343ef720750e5ee428'
LOCAL=Path('/workspace/armenian-7-unit-06-private-20261205')
HELPER=ROOT/'scripts/content/prepare-armenian-7-unit-06-publication.py'
HELPER_SHA=None
TRANSPORT_SHA='839b34bb7b9103b12caa889f5ecfca26a7101b00a0066bdc4d689ef287c0e4b1'
KIND='production-fingerprint-matched-private-packet'
CI_JOBS={'test','role-layout-browser','phase3-postgres-17','institutional-concurrency','Platform release checks'}
DOMAINS={'https://www.haiedu.am','https://haiedu.am','https://armenian-mastery-platform.vercel.app'}
BROWSER_PATHS=['web/unit-guides.mjs','web/learning-stimulus.mjs','web/components.css','web/course-workspace.css','web/written-work.css']
INITIAL_COMPONENTS=['ARM7-U06-S'+str(n).zfill(2) for n in (1,2,4,5,6,7,8)]
NONINITIAL_COMPONENTS=['ARM7-U06-S03','ARM7-U06-S09','ARM7-U06-S10']
ALL_COMPONENTS=['ARM7-U06-S'+str(n).zfill(2) for n in range(1,11)]
LOCAL_REGISTRATION='86528a65b3d378fca672bc2ef19646943bf17ee4ed9383a8e02101b8c4b0745a'
LOCAL_PROPOSAL='b29bed4bc9345961dea997873af8d726e8362f26592fb073ecb2ddbc1ae7f645'
PRIOR=Path('/workspace/armenian-7-unit-02-publication-private-20261203')
ENVELOPE_SHA='27b6c4c4730cef16e84ead09330389880aa8359be34fc9bebc2892496ec8c65b'
IMPORT_TRANSPORT_SHA='67f419797d645868c3363dce0358b578a53b462bb1159d4d6926c74b0e97a582'
LOCAL_TYPED_SPEC_SHA='b77ff26eaf0c3717eb41ab1ddf170c0153731ddd4769bd221a723713edef3016'

QA_ADAPTER=r'''// Offline evaluator adapter. Python validates actual current SQL receipts first.
// This adapter uses the unchanged normal evaluator and core grader; no provider requests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
const [repo,inputPath,resultPath]=process.argv.slice(2);
const privateOut='/workspace/armenian-7-unit-06-publication-private-20261205/activation-adapter-notes';
assert.equal(path.resolve(inputPath),privateOut+'/production-qa-input.json');
assert.equal(path.resolve(resultPath),privateOut+'/production-qa-results.json');
const digest=v=>createHash('sha256').update(v).digest('hex');
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const inputBytes=await readFile(inputPath),input=JSON.parse(inputBytes);
assert.equal(input.kind,'production-fingerprint-matched-private-packet');
assert.equal(input.manifestSha256,'e71936714995eefde69fc17d1c35b08e33bb5ec8152351e75ea6ce994fb33354');
assert.equal(input.privatePacketFingerprintMatched,true);assert.equal(input.productionContentExported,false);assert.equal(input.adapterMadeProductionRequests,false);
assert.equal(input.rowsSha256,digest(canonical(input.rows)));assert.equal(input.actualSqlTypedControls,92);assert.equal(input.gradedTypedControls,92);assert.equal(input.validationRefusals,0);
for(const [name,wanted] of Object.entries(input.sourceFiles))assert.equal(digest(await readFile(path.join(repo,name))),wanted,'Current source drift: '+name);
const ts=(await import(pathToFileURL('/workspace/HaiEdu/node_modules/typescript/lib/typescript.js'))).default;
const {validateTypedKey}=await import(pathToFileURL(repo+'/supabase/functions/_shared/typed-fields.mjs'));
const {validateExactNumberKey}=await import(pathToFileURL(repo+'/supabase/functions/_shared/exact-number.mjs'));
const {validateArrangementKey}=await import(pathToFileURL(repo+'/supabase/functions/_shared/arrangement-responses.mjs'));
const qaSource=await readFile(repo+'/supabase/functions/manage-content-quality/index.ts','utf8');
const context={validateTypedKey,validateExactNumberKey,validateArrangementKey,Deno:{serve(){}},Response};vm.createContext(context);
vm.runInContext(ts.transpileModule(qaSource.replace(/^import[\s\S]*?;\n/gm,'')+'\nglobalThis.evaluateQa=evaluateQa;',{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText,context);
const gradingSource=await readFile(repo+'/backend/core/grading.ts','utf8');const grader={};vm.createContext(grader);
vm.runInContext(ts.transpileModule(gradingSource.replace(/^import type[^\n]*\n/gm,'').replace(/^export /gm,'')+'\nglobalThis.gradeAnswer=gradeAnswer;',{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText,grader);
function rowClient(data){return{from(table){
  assert.ok(Object.hasOwn(data,table),'Unexpected current-QA table '+table);const filters=[],orders=[];let single=false;
  const query={select(){return query;},eq(k,v){filters.push(r=>r[k]===v);return query;},neq(k,v){filters.push(r=>r[k]!==v);return query;},is(k,v){filters.push(r=>r[k]==v);return query;},in(k,v){filters.push(r=>v.includes(r[k]));return query;},order(k,{ascending=true}={}){orders.push([k,ascending]);return query;},maybeSingle(){single=true;return query;},then(resolve,reject){const selected=data[table].filter(r=>filters.every(f=>f(r))).sort((a,b)=>{for(const[k,asc]of orders)if(a[k]!==b[k])return(a[k]<b[k]?-1:1)*(asc?1:-1);return 0;});return Promise.resolve({data:single?(selected[0]??null):selected,error:null}).then(resolve,reject);}};return query;
}};}
const rows=input.rows,client=rowClient(rows),qa=[],choiceCaseResults=[];let choiceCases=0,typedCount=0;
assert.equal(rows.items.length,69);assert.equal(new Set(rows.items.map(x=>x.id)).size,69);
for(const item of rows.items){
  assert.ok(item.code.startsWith('ARM7-U06-'));assert.equal(item.version_no,1);
  const result=JSON.parse(JSON.stringify(await context.evaluateQa(client,item)));assert.deepEqual(result.errors,[],item.code+' normal QA refused');assert.equal(result.passed,true);
  const wanted=input.fingerprintProof.current.items.find(x=>x.itemId===item.id);assert.ok(wanted);assert.equal(result.details.evidenceBlueprintVerification.familyStateFingerprint,wanted.familyStateFingerprint);
  qa.push({id:item.id,code:item.code,eligible:true,...result});const key=rows.item_answer_keys.find(x=>x.item_id===item.id).answer;
  if(item.item_type==='single_choice'){
    const options=rows.item_options.filter(x=>x.item_id===item.id);assert.ok(options.length>=2);assert.equal(new Set(options.map(x=>x.option_key)).size,options.length);
    for(const option of options){const response={value:option.option_key},got=grader.gradeAnswer({type:'single_choice',answer:key},response);const expectedCorrect=option.option_key===key,expectedScore=expectedCorrect?1:0;assert.equal(got.correct,expectedCorrect);assert.equal(got.score,expectedScore);choiceCaseResults.push({questionId:item.id,code:item.code,versionNo:item.version_no,optionId:option.id,optionKey:option.option_key,executedResponse:response,expectedCorrect,expectedScore,actualCorrect:got.correct,actualScore:got.score,passed:got.correct===expectedCorrect&&got.score===expectedScore});choiceCases++;}
  }else{assert.equal(item.item_type,'typed_fields');validateTypedKey(item.config.responseDefinition,key);typedCount++;}
}
assert.equal(choiceCases,240);assert.equal(typedCount,9);assert.equal(choiceCaseResults.length,240);assert.equal(new Set(choiceCaseResults.map(row=>row.questionId+':'+row.versionNo+':'+row.optionId)).size,240);assert.equal(input.materialQa.length,10);assert.ok(input.materialQa.every(x=>x.passed&&x.issues.length===0));
const report={schemaVersion:'haiedu-armenian7-unit6-current-production-qa-v1',manifestSha256:input.manifestSha256,registrationSha256:input.registrationSha256,configurationProposalSha256:input.configurationProposalSha256,qaInputSha256:digest(inputBytes),sourceFiles:input.sourceFiles,fingerprintProofFileSha256:input.fingerprintProofFileSha256,productionBinding:input.executionBinding,privatePacketFingerprintMatched:true,productionContentExported:false,adapterMadeProductionRequests:false,actualSqlTypedControls:92,gradedTypedControls:92,validationRefusals:0,typedControlsReceiptSha256:input.typedControlsReceiptSha256,typedControlsRawSqlReceiptSha256:input.typedControlsRawSqlReceiptSha256,passed:true,eligiblePassed:69,choiceCases,choiceCaseResults,typedItems:typedCount,materialQa:input.materialQa,items:qa,inputKind:input.kind,runId:input.runId,rowsSha256:input.rowsSha256,sourceEvidence:{qaEvaluatorSha256:digest(qaSource),coreGraderSha256:digest(gradingSource)},evaluatedAt:new Date().toISOString(),productionWritesExecuted:false,humanSmeApproved:false,scope:'Normal unchanged QA/core selected-response grader over exact private packet after actual SQL fingerprint/family/guide matching and92 source-bound typed SQL controls; all92 graded without validator refusal. No browser, independent SME, full-outcome or empirical calibration claim.'};
await writeFile(resultPath+'.tmp',JSON.stringify(report,null,2)+'\n',{mode:0o600});await rename(resultPath+'.tmp',resultPath);
console.log(JSON.stringify({passed:true,eligiblePassed:69,choiceCases,typedItems:typedCount,adapterMadeProductionRequests:false,productionWritesExecuted:false}));
'''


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
    unresolved=OUT/name
    require(not any(part.is_symlink() for part in [OUT,unresolved,*unresolved.parents] if part.is_relative_to(OUT)), 'Private output symlink forbidden')
    target = unresolved.resolve()
    require(target.is_relative_to(OUT), 'Activation helper may write only its own private directory')
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    target.write_text(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    target.chmod(0o600)

def load_inputs():
    require(isinstance(HELPER_SHA,str) and re.fullmatch('[a-f0-9]{64}',HELPER_SHA),'Explicit reviewed publication-helper SHA256 required')
    require(file_sha(HELPER)==HELPER_SHA,'Frozen approved publication helper changed')
    spec=importlib.util.spec_from_file_location('unit6_publication',HELPER)
    c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
    for name in ['fingerprint_contract','fingerprint_projection','fresh','QA_SOURCES','values']:
        setattr(c,name,getattr(c.C,name))
    require(c.ROOT.resolve()==ROOT and c.BASE.resolve()==BASE,'Publisher root/private scope mismatch')
    m,ld,lp,preflight,readback,metadata,owner=c.validate_inputs(True)
    require(m['preparedPacketSha256']==PREPARED_PACKET_SHA and file_sha(LOCAL/'review/frozen-preparation-packet.json')==m['preparedPacketFileSha256'],'Exact original reviewed packet provenance required')
    require(ld['registrationSha256']==LOCAL_REGISTRATION and lp['proposalSha256']==LOCAL_PROPOSAL,'Exact approved local origin changed')
    require(m['manifestSha256']==MANIFEST and m['preparedPacketSha256']==PREPARED_PACKET_SHA,'Only exact derived view of the actually accepted Unit6 packet allowed')
    d,p=load(BASE/'curriculum/registration.json'),load(BASE/'configuration-proposal.json')
    c.C.self_hash(d,'registrationSha256');c.C.self_hash(p,'proposalSha256')
    expected_d,expected_p=c.production_counterpart(ld,lp,preflight,metadata,owner)
    require(d==expected_d and p==expected_p,'Exact qualified inactive production counterpart changed')
    compilation=load(BASE/'publication-plan.json');c.C.self_hash(compilation,'compilationSha256')
    require(compilation['helperSha256']==HELPER_SHA and compilation['registrationSha256']==d['registrationSha256'] and compilation['configurationProposalSha256']==p['proposalSha256'],'Frozen compilation differs')
    unit6_contract(d,p)
    # Derived private hash is not claimed as a field in the owner-reviewed JSON.
    m=copy.deepcopy(m);m['privatePacketSha256']=file_sha(BASE/'fingerprint-private-packet.json')
    browser={'baseSourceCommit':load(LOCAL/'local-compilation-inputs.json')['baseSourceCommit'],'buildId':load(ROOT/'web-build/current.json')['buildId'],'assetManifestSha256':file_sha(ROOT/'web-build/current.json'),'browserSourceFilesSha256':{x:file_sha(ROOT/x)for x in BROWSER_PATHS}}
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
    require(len(proof['domains']) == 3 and {x['host'] for x in proof['domains']} == DOMAINS and all(x['passed'] is True and x['httpStatus'] == 200 and x['sourceCommit'] == proof['sourceCommit'] for x in proof['domains']), 'Three actual public aliases must serve exact merged source')
    actual = proof['unchangedBrowser']
    require(actual['passed'] is True and actual['changedRuntimeOrBrowserPaths'] == [], 'Actual unchanged browser/runtime source proof required')
    for key in ['baseSourceCommit', 'buildId', 'assetManifestSha256', 'browserSourceFilesSha256']:
        require(actual[key] == browser[key], 'Delivered browser differs from accepted baseline: ' + key)
    require(actual['runtimeSourceFilesSha256'] == load(PRODUCTION/'edge-source-verification.json')['sourceFiles'], 'Full actual runtime dependency hash set required')
    equivalent = proof['sourceEquivalence']
    require(equivalent['passed'] is True and equivalent['reviewedHeadAncestorOfMergedMain'] is True and equivalent['reviewedHeadTreeEqualsMergedMain'] is True, 'Root actual reviewed/main ancestry and exact tree proof required')
    changed = equivalent['changedPathsSinceBase']
    require(isinstance(changed,list) and all(isinstance(name,str) for name in changed), 'Actual changed-source inventory required')
    protected = lambda name: name.startswith(('web/', 'web-build/', 'backend/core/', 'supabase/', 'scripts/build-', 'scripts/build_')) or re.fullmatch(r'package[^/]*\.json', name) is not None
    require(not [name for name in changed if protected(name)], 'Runtime/browser/schema/build paths changed outside accepted content-only scope')
    expected = {**actual['runtimeSourceFilesSha256'], **actual['browserSourceFilesSha256']}
    expected.update({source.relative_to(ROOT).as_posix():file_sha(source) for source in [HELPER,Path(__file__)]})
    for name,digest in expected.items():
        candidate=(ROOT/name).resolve()
        require(candidate.is_relative_to(ROOT) and file_sha(candidate)==digest, 'Current dependency/source drift:'+name)
        require(equivalent['deliveredSourceFilesSha256'].get(name)==digest, 'Root delivered-source readback mismatch:'+name)
    return proof, file_sha(path)

def pure_helper(path, digest, name):
    require(file_sha(path)==digest, 'Qualified pure transport helper changed')
    # Compile only pinned pure reconstruction functions, never module top level.
    excluded={'main','save','factor','factoring'}
    nodes=[n for n in ast.parse(path.read_text()).body if isinstance(n,ast.FunctionDef) and n.name not in excluded]
    found={n.name for n in nodes}
    require('reconstruct' in found, 'Pinned pure reconstruction function missing')
    namespace={'re':re,'json':json,'hashlib':hashlib,'sha':lambda v:hashlib.sha256(v.encode() if isinstance(v,str) else v).hexdigest(),'md5':lambda v:hashlib.md5(v.encode()).hexdigest(),'DO':re.compile(r'\bdo\s+\$(\w+)\$(.*?)\$\1\$;',re.S|re.I),'VARIABLE':'jt','REF':re.compile(r'jt\[(\d+)\]')}
    if digest!=TRANSPORT_SHA:
        literal=pure_helper(PRIOR/'transport/factor_json_literals.py',TRANSPORT_SHA,'qualified_literal_quote')
        namespace['quote']=literal.quote
    exec(compile(ast.Module(body=nodes,type_ignores=[]),str(path),'exec'),namespace)
    return type(name,(),{key:staticmethod(value) for key,value in namespace.items() if key in found})

def ascii_codec():
    require(file_sha(HELPER)==HELPER_SHA, 'Reviewed publisher codec source changed')
    tree=ast.parse(HELPER.read_text());nodes=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='ascii_sql_literal']
    require(len(nodes)==1,'Exact public ASCII codec missing')
    namespace={'require':require};exec(compile(ast.Module(body=nodes,type_ignores=[]),str(HELPER),'exec'),namespace)
    return namespace['ascii_sql_literal']


def envelope_helper():
    helper=pure_helper(PRIOR/'transport-activation-envelope/prepare_envelopes.py',ENVELOPE_SHA,'qualified_exact_do')
    helper.wrapper.__globals__['quote']=ascii_codec()
    return helper


def reviewed_queries(name,index_path,original):
    index={x['name']:x for x in load(index_path)}
    require(name in index and file_sha(original)==index[name]['sha256'], 'Frozen original query changed:'+name)
    allowed={file_sha(original)}
    activation=index_path.resolve().is_relative_to(OUT)
    root=OUT/'transport' if activation else BASE/'transport-imports'
    path=root/'sql'/(name+'.sql');meta=root/'dictionaries/sql'/(name+'.json')
    if not path.exists() and not meta.exists():return allowed
    require(path.is_file() and meta.is_file(), 'Incomplete reviewed exact-DO transport:'+name)
    proof=load(root/'transport-review.json')
    require(proof['passed'] is True and proof['manifestSha256']==MANIFEST and proof['qualifiedFactorSha256']==IMPORT_TRANSPORT_SHA and proof['qualifiedWrapperSha256']==ENVELOPE_SHA and proof['newObjectsOrExtensions'] is False and proof['transactionSplit'] is False, 'Qualified unchanged factor/wrapper transport required')
    require(proof['publisherSha256']==HELPER_SHA and proof['publicationPlanSha256']==file_sha(BASE/'publication-plan.json'), 'Exact transport reviewed-source/compiler binding required')
    if activation:
        require(proof['builderSha256']==file_sha(Path(__file__)) and proof['sourceIndexSha256']==file_sha(index_path), 'Activation transport source index/builder changed')
    rows=[x for x in proof['queries'] if x['name']==name and x['rollback'] is False]
    require(len(rows)==1, 'Exactly one reviewed transport row required')
    row=rows[0];metadata=load(meta);original_text=original.read_text();blocks=list(re.finditer(r'\bdo\s+\$(\w+)\$(.*?)\$\1\$;',original_text,re.S|re.I))
    require(len(blocks)==1, 'One original anonymous DO required')
    inner=blocks[0].group(0)
    require(row['sourceSha256']==file_sha(original) and row['sha256']==file_sha(path) and row['originalDoSha256']==metadata['originalDoSha256']==sha(inner.encode()) and row['originalDoMd5']==metadata['originalDoMd5']==hashlib.md5(inner.encode()).hexdigest(), 'Exact original/wrapper/inner DO hashes required')
    transport=envelope_helper();wrapped=path.read_text()
    require(wrapped.isascii() and transport.reconstruct(wrapped,metadata)==original_text, 'ASCII transport must recover every original SQL byte')
    payload=max(transport.payload_bytes(wrapped,ascii=mode) for mode in [True,False])
    require(row['asciiOnly'] is True and row['fullOriginalBytesReconstructed'] is True and row['originalAndWrapperSqlPlpgsqlParsed'] is True and row['serializedPayloadBytes']==payload and payload<1800000, 'Actual reviewed compact ASCII payload and parse qualification required')
    allowed.add(file_sha(path));return allowed

def reviewed_fingerprint_queries(c,d):
    return reviewed_queries('051-current-fingerprint-proof',BASE/'executable-imports/sql-index.json',BASE/'executable-imports/sql/051-current-fingerprint-proof.sql')


def current_inputs(c,m,d,args):
    packet=load(BASE/'fingerprint-private-packet.json')
    contract_path=BASE/'executable-imports/fingerprint-contract.json'
    contract,proof,binding=(load(path) for path in [contract_path,args.fingerprint_proof,args.fingerprint_binding])
    require(contract==c.fingerprint_contract(d,packet,m,c.C.normalize_readback(load(PRODUCTION/'preflight-readback.json'))), 'Current expectations must recompute from exact accepted private packet')
    require(contract['schemaVersion']=='haiedu-armenian7-prepared-fingerprint-contract-v1' and set(proof)=={'schemaVersion','kind','manifestSha256','registrationSha256','privatePacketSha256','contractSha256','capturedAt','current'} and set(proof['current'])=={'items','guides','typedCanonicalKeys','sqlImplementationHashes'}, 'Actual frozen fingerprint producer shape required')
    require(proof['schemaVersion']=='haiedu-armenian7-production-fingerprint-proof-v1' and proof['manifestSha256']==contract['manifestSha256']==MANIFEST and proof['registrationSha256']==contract['registrationSha256']==d['registrationSha256'], 'Actual fingerprint receipt must bind exact accepted packet')
    require(proof['kind']==KIND and proof['contractSha256']==sha(contract) and proof['privatePacketSha256']==contract['privatePacketSha256']==m['privatePacketSha256'], 'Actual exact private packet/contract binding required')
    c.fresh(proof['capturedAt'],'Actual production fingerprint proof')
    execution_binding(c,args.fingerprint_binding,args.fingerprint_proof,reviewed_fingerprint_queries(c,d),readonly=True)
    actual=proof['current']
    require(len(actual['items'])==69 and {x['itemId'] for x in actual['items']}=={x['itemId'] for x in contract['expectedItems']}, 'All69 actual item/family fingerprints required')
    for row in actual['items']:
        wanted=next(x for x in contract['expectedItems'] if x['itemId']==row['itemId'])
        require(row['bundleFingerprint']==wanted['bundleFingerprint'] and row['familyStateFingerprint']==wanted['familyStateFingerprint'] and row['matchesExpectedBundle'] is True and row['matchesExpectedFamily'] is True and row['samePromptDuplicateCount']==0, 'Actual current item/family mismatch')
    require(len(actual['guides'])==10 and {x['id'] for x in actual['guides']}=={x['id'] for x in contract['expectedGuides']}, 'All ten actual SQL guide checks required')
    for row in actual['guides']:
        wanted=next(x for x in contract['expectedGuides'] if x['id']==row['id'])
        require(row['rowFingerprint']==wanted['rowFingerprint'] and row['fingerprint']==wanted['fingerprint'] and row['matchesExpectedGuide'] is True and row['issues']==[], 'Current guide fingerprint/SQL QA mismatch')
    typed_ids={x['id'] for x in d['tables']['items'] if x['item_type']=='typed_fields'}
    require(len(actual['typedCanonicalKeys'])==9 and {x['itemId'] for x in actual['typedCanonicalKeys']}==typed_ids and all(x['canonicalKeyScoresOne'] is True for x in actual['typedCanonicalKeys']), 'All nine actual canonical typed keys must score1')
    require(actual['sqlImplementationHashes']==contract['expectedSqlImplementationHashes'], 'Current grading/snapshot/material/approval SQL implementations changed')
    require(packet['rowsSha256']==sha(packet['rows'])==contract['privateRowsSha256'], 'Private row hash mismatch')
    controls=typed_controls(c,d,args)
    return contract,proof,binding,packet,controls


def typed_controls(c,d,args):
    """Validate actual saved-key results; never adapt a frozen authored answer."""
    controls=load(args.typed_controls)
    raw_path=PRODUCTION/'typed-sql-controls-sql-receipt.json';raw=load(raw_path)
    raw_keys={'schemaVersion','capturedAt','projectRef','manifestSha256','preparedPacketSha256','registrationSha256','typedControlsSpecSha256','caseCount','gradedCaseCount','validationRefusalCount','passed','cases'}
    require(set(raw)==raw_keys, 'Exact actual92 typed SQL producer shape required')
    require(set(controls)==set(raw)|{'readOnlyExecuted','connector','querySha256','executedAt','fingerprintProofFileSha256'}, 'Only actual execution metadata may augment raw typed SQL result')
    require(all(controls.get(key)==value for key,value in raw.items()), 'Raw actual typed SQL evidence must remain unchanged')
    spec_path=LOCAL/'typed-controls.json';frozen=load(spec_path)
    require(file_sha(spec_path)==LOCAL_TYPED_SPEC_SHA and frozen['unit']=='ARM7-U06' and len(frozen['cases'])==92 and frozen['typedVersions']==9 and len(frozen['validationProbes'])==36, 'Exact accepted92 graded controls and separate36 local malformed probes required')
    require(controls['schemaVersion']=='haiedu-armenian7-unit6-current-typed-controls-v1' and controls['caseCount']==92 and controls['gradedCaseCount']==92 and controls['validationRefusalCount']==0 and controls['passed'] is True, 'Actual92 normally graded controls without refusal required')
    require(controls['readOnlyExecuted'] is True and controls['connector']=='supabase.execute_sql' and controls['projectRef']=='xzyjvwiiibuarpotppid' and controls['manifestSha256']==MANIFEST and controls['preparedPacketSha256']==PREPARED_PACKET_SHA and controls['registrationSha256']==d['registrationSha256'] and controls['typedControlsSpecSha256']==LOCAL_TYPED_SPEC_SHA, 'Exact same-project/source typed execution binding required')
    require(controls['querySha256']==file_sha(PRODUCTION/'typed-sql-controls.sql') and controls['fingerprintProofFileSha256']==file_sha(args.fingerprint_proof), 'Exact typed query/fingerprint bytes required')
    c.fresh(controls['capturedAt'],'Actual typed SQL result');c.fresh(controls['executedAt'],'Actual typed execution')
    binding=execution_binding(c,PRODUCTION/'typed-controls-execution-binding.json',args.typed_controls,{controls['querySha256']},readonly=True)
    require(binding['rawResultFileSha256']==file_sha(raw_path) and binding['executedAt']==controls['executedAt'] and binding['fingerprintProofFileSha256']==file_sha(args.fingerprint_proof), 'Actual raw typed receipt/binding required')
    require(len(controls['cases'])==92 and len({x['label'] for x in controls['cases']})==92, 'Exactly92 unique actual controls required')
    bycode={x['code']:x for x in d['tables']['items']};bykey={x['item_id']:x['answer'] for x in d['tables']['item_answer_keys']};versions={x['itemId']:x['versionId'] for x in d['versionAttachments']}
    original_candidates={x['code']:x for x in load(LOCAL/'question-candidates.json')['items']}
    for n,(wanted,got) in enumerate(zip(frozen['cases'],controls['cases'])):
        require(set(wanted['response'])=={'schemaVersion','fields'} and wanted['response']['schemaVersion']=='haiedu-typed-fields-v1' and wanted['expectedValidationRefusal'] is False, 'Frozen complete authored response shape changed')
        item=bycode[wanted['itemCode']];key=bykey[item['id']];definition=item['config']['responseDefinition'];candidate=original_candidates[wanted['itemCode']]
        require(wanted['candidateCanonicalSha256']==sha(candidate) and wanted['keyCanonicalSha256']==sha(key) and wanted['definitionCanonicalSha256']==sha(definition), 'Frozen vector no longer matches exact reviewed candidate/key/definition')
        require(got['label']=='typed-case-'+str(n) and got['caseIndex']==n and got['caseId']==wanted['caseId'] and got['caseSha256']==sha(wanted) and got['itemCode']==wanted['itemCode'] and got['itemId']==item['id'] and got['itemVersionId']==versions[item['id']] and got['versionNo']==1 and got['expectedCorrect'] is wanted['expectedCorrect'] and got['expectedScore']==wanted['expectedScore'] and got['passed'] is True, 'Actual controls must retain exact frozen source/order/saved version/expected outcome')
        require(got['sourceCandidateCanonicalSha256']==sha(candidate) and got['sourceKeyCanonicalSha256']==sha(key) and got['sourceDefinitionCanonicalSha256']==sha(definition), 'Actual target provenance must bind accepted full source rows')
        require(got['actualKeyMd5']==c.C.md5(key) and got['actualDefinitionMd5']==c.C.md5(definition), 'Actual SQL saved key/definition fingerprint differs')
        require(got['originalFields']==wanted['response']['fields'] and got['originalFieldsSha256']==sha(wanted['response']['fields']) and got['executedResponse']==wanted['response'] and got['executedResponseSha256']==sha(wanted['response']) and got['executedResponse']['fields']==got['originalFields'], 'Entire original fields must equal exact actual executed versioned envelope; no adapter')
        require(got['actualCorrect'] is wanted['expectedCorrect'] and got['actualScore']==wanted['expectedScore'] and got['validationRefused'] is False and got['sqlState'] is None and got['errorMessage'] is None, 'Every well-formed frozen control must grade normally; every exception is fatal')
    return controls


def current_qa(c,m,d,args):
    contract,proof,binding,packet,controls=current_inputs(c,m,d,args)
    payload,qa=load(args.qa_input),load(args.qa_results)
    require(payload['kind']==qa['inputKind']==KIND and payload['manifestSha256']==qa['manifestSha256']==MANIFEST and payload['registrationSha256']==qa['registrationSha256']==d['registrationSha256'], 'Exact current production QA scope required')
    require(payload['fingerprintProof']==proof and payload['executionBinding']==qa['productionBinding']==binding and payload['fingerprintProofFileSha256']==qa['fingerprintProofFileSha256']==file_sha(args.fingerprint_proof), 'QA must retain exact actual fingerprint receipt/binding')
    require(payload['rows']==packet['rows'] and payload['rowsSha256']==qa['rowsSha256']==sha(packet['rows'])==contract['privateRowsSha256'], 'QA may evaluate only exact known-private fingerprint-matched rows')
    materials=[{'key':next(x['material_key'] for x in packet['rows']['unit_material_versions'] if x['id']==g['id']),'passed':True,'issues':g['issues'],'fingerprint':g['fingerprint']} for g in proof['current']['guides']]
    require(payload['materialQa']==qa['materialQa']==materials and len(materials)==10, 'Ten actual fingerprint-bound material SQL checks required')
    require(qa['schemaVersion']=='haiedu-armenian7-unit6-current-production-qa-v1' and qa['passed'] is True and qa['eligiblePassed']==69 and qa['choiceCases']==240 and qa['typedItems']==9 and qa['qaInputSha256']==file_sha(args.qa_input), 'Actual unchanged QA69/240choice/9typed result required')
    choices=qa['choiceCaseResults'];expected_choices={(row['item_id'],1,row['id']):row for row in packet['rows']['item_options']}
    require(len(choices)==240 and {(row['questionId'],row['versionNo'],row['optionId'])for row in choices}==set(expected_choices), 'Every actual saved option/version must be evaluated exactly once')
    answerkeys={row['item_id']:row['answer']for row in packet['rows']['item_answer_keys']};codes={row['id']:row['code']for row in packet['rows']['items']}
    for row in choices:
        option=expected_choices[(row['questionId'],row['versionNo'],row['optionId'])];expected_correct=option['option_key']==answerkeys[row['questionId']]
        require(row['code']==codes[row['questionId']] and row['optionKey']==option['option_key'] and row['executedResponse']=={'value':option['option_key']} and row['expectedCorrect'] is expected_correct and row['actualCorrect'] is expected_correct and row['expectedScore']==row['actualScore']==int(expected_correct) and row['passed'] is True, 'Actual per-option identity/response/grade must agree with the exact saved packet')
    c.fresh(qa['evaluatedAt'],'Actual exact current evaluator result')
    source_files={name:file_sha(ROOT/name) for name in c.QA_SOURCES}
    require(qa['sourceFiles']==payload['sourceFiles']==source_files, 'Current unchanged evaluator/grader/helpers required')
    for row in [payload,qa]:
        require(row['productionContentExported'] is False and row['privatePacketFingerprintMatched'] is True and row['adapterMadeProductionRequests'] is False and row['actualSqlTypedControls']==92 and row['gradedTypedControls']==92 and row['validationRefusals']==0 and row['typedControlsReceiptSha256']==file_sha(args.typed_controls) and row['typedControlsRawSqlReceiptSha256']==file_sha(PRODUCTION/'typed-sql-controls-sql-receipt.json'), 'No unbound QA adaptation or production request claim')
    require(len(qa['items'])==69 and {x['id'] for x in qa['items']}=={x['id'] for x in d['tables']['items']}, 'Exactly69 eligible QA versions required')
    for row in qa['items']:
        expected=next(x for x in contract['expectedItems'] if x['itemId']==row['id'])
        require(row['code']==next(x['code'] for x in d['tables']['items'] if x['id']==row['id']) and row['eligible'] is True and row['passed'] is True and row['errors']==[] and row['details']['evidenceBlueprintVerification']['familyStateFingerprint']==expected['familyStateFingerprint'], 'Passing exact-version/family QA required')
    return contract,proof,payload,qa,controls

def unit6_contract(d,p):
    """Unit6 exact source-backed teaching contract, separate from runtime defaults."""
    require(d['diagnosticItems']==7 and d['practiceItems']==62 and len(d['tables']['items'])==69 and len(d['tables']['unit_material_versions'])==10, 'Exact69/D7/P62/ten-guide contract required')
    require(set(d['ids']['skills'])==set(ALL_COMPONENTS), 'Exactly ten accepted editorial components required')
    require(sum(x['item_type']=='single_choice' for x in d['tables']['items'])==60 and sum(x['item_type']=='typed_fields' for x in d['tables']['items'])==9 and len(d['tables']['item_options'])==240, 'Exact60SC/240choices/9typed response contracts required')
    canonical=sorted(d['tables']['learning_outcomes'],key=lambda x:x['sequence_order']);snapshots=sorted(d['tables']['curriculum_release_outcomes'],key=lambda x:x['sequence_order_snapshot'])
    literal_codes=[None,None,None,None,None,'1․','2․','3․']
    require([x['official_code'] for x in canonical]==literal_codes and [x['official_code_snapshot'] for x in snapshots]==literal_codes, 'Five actual NULL mandatory identifiers and three literal additional codes required')
    require([x['statement_hy'] for x in canonical]==[x['statement_hy_snapshot'] for x in snapshots], 'All eight literal statements including printed spacing must remain exact')
    mappings=d['tables']['learning_outcome_normative_mappings'];require(len(mappings)==8 and {x['learning_outcome_id'] for x in mappings}=={x['id'] for x in canonical}, 'All eight explicit partial normative links required')
    for mapping in mappings:
        note=load_json_text(mapping['mapping_notes']);alignment=note['editorialNormativeAlignment']
        require(mapping['framework_references'] and mapping['subject_standard_references'] and note['printedHReferences'] is None and note['completeProductionNotAutomaticallyCertified'] is True and alignment['relationship']=='editorial_semantic_partial' and alignment['fullAttainmentClaimed'] is False and alignment['notOfficialTopicCode'] is True and alignment['notPrintedInProgramme'] is True, 'Normative links must remain explicit editorial partial alignment')
    ccpath=LOCAL/'unit6-component-contract.json';freeze=load(LOCAL/'local-compilation-inputs.json');cc=load(ccpath)
    require(file_sha(ccpath)==freeze['files']['unit6-component-contract.json'] and cc['componentContractSha256']==sha({k:v for k,v in cc.items()if k!='componentContractSha256'}), 'Exact original adopted component contract required')
    require(cc['initialComponents']==INITIAL_COMPONENTS and cc['noninitialComponents']==NONINITIAL_COMPONENTS, 'Exact seven nonsequential initial components required')
    scopes={x['skill_code_snapshot']:x for x in d['tables']['curriculum_release_skills']};expected={x['componentCode']:x for x in cc['components']}
    for code in ALL_COMPONENTS:
        row=scopes[code];rationale=load_json_text(row['rationale_snapshot']);source=expected[code]
        disposition='editorial_supporting_only' if source['primaryOutcomeCoverageCredit'] is False else ('partial_mandatory_scope' if source['outcomeRequirementLevel']=='mandatory' else 'additional_only')
        require(row['disposition_snapshot']==disposition and rationale['kind']==disposition and rationale['automaticFullOutcomeAttainment'] is False and rationale['initiallyGated'] is (code in INITIAL_COMPONENTS), 'Exact source-partial component role/gate metadata required')
        for field in ['contentRequirementLevel','outcomeRequirementLevel','sourceOutcomeLevel','primaryOutcomeCoverageCredit','primaryOutcomeRelation']:
            require(rationale[field]==source[field], 'Mixed/additional/supporting-only source classification differs:'+code+':'+field)
    require(all(load_json_text(scopes[code]['rationale_snapshot'])['primaryOutcomeCoverageCredit'] is False for code in ['ARM7-U06-S03','ARM7-U06-S10']), 'Voice/compound supporting-only routing must not acquire mandatory attainment credit')
    require(set(p['policies'])=={'diagnostic','practice'}, 'Only Diagnostic/Practice policies allowed')
    diagnostic,practice=p['policies']['diagnostic'],p['policies']['practice']
    require(diagnostic['plannedQuestionCount']==7 and diagnostic['deliveredSkillIds']==[d['ids']['skills'][code] for code in INITIAL_COMPONENTS] and diagnostic['baselineRequired'] is False, 'Only seven mandatory-content partial components gate initial completion')
    require(practice['plannedQuestionCount']==8 and set(practice['deliveredSkillIds'])==set(d['ids']['skills'].values()) and practice['baselineRequired'] is True, 'Unchanged maximum8 Practice must include all ten components')
    require(all(not any(k in x for k in ['readinessSkillIds','minimumPercent','minimumCorrectBySkill']) for x in p['policies'].values()), 'Completion-only contract must not acquire an attainment threshold')
    form=d['ids']['forms']['DA'];links=p['tables']['assessment_form_items'];items={x['id']:x for x in d['tables']['items']}
    require(len(links)==7 and {items[x['item_id']]['code'] for x in links if x['form_id']==form}=={code+'-D01' for code in INITIAL_COMPONENTS}, 'Exact seven reviewed separate starting items required')
    require(p['tables']['runtime_builds']==[] and d['teacherTaskDefinitions']==1 and len(d['tables']['item_template_remediation_guides'])==62, 'No runtime creation; one private unassigned teacher template and62 practice help rows')


def load_json_text(value):
    return json.loads(value) if isinstance(value,str) else value

def execution_binding(c,path,result_path,allowed,*,readonly):
    binding=load(path)
    require(binding['projectRef']=='xzyjvwiiibuarpotppid' and binding['connector']=='supabase.execute_sql' and binding['readOnlyExecuted'] is readonly,'Actual exact-project connector execution binding required')
    c.fresh(binding['executedAt'],'Actual connector execution binding')
    require(binding['querySha256'] in allowed and binding['resultFileSha256']==file_sha(result_path),'Actual execution must bind reviewed query and retained result bytes')
    return binding


def inventory_counts(inventory):
    counts={}
    for key,table in [('learnerSessions','learning_sessions'),('learnerAnswers','attempts')]:
        rows=[x for x in inventory['oldRows'] if x['schema']=='public' and x['table']==table]
        require(len(rows)==1 and type(rows[0]['state']['rows']) is int, 'Actual old learner inventory count missing:'+table)
        counts[key]=rows[0]['state']['rows']
    return counts


def initial_inventory(c):
    path=PRODUCTION/'before-import-old-rows.json';before=load(path)
    allowed=reviewed_queries('000-preservation-baseline',BASE/'executable-imports/sql-index.json',BASE/'executable-imports/sql/000-preservation-baseline.sql')
    binding=execution_binding(c,PRODUCTION/'before-import-old-rows-execution-binding.json',path,allowed,readonly=True)
    require(before['schemaVersion']=='haiedu-production-old-row-inventory-v1' and before['manifestSha256']==MANIFEST and len(before['oldRows'])==152, 'Actual indexed000 before-first-import inventory required')
    journal_path=PRODUCTION/'execution-journal.json'
    if journal_path.exists():
        starts=[r['startedAt'] for r in load(journal_path) if r.get('readOnly') is False and r.get('startedAt')]
        if starts:
            moment=lambda value:datetime.fromisoformat(value.replace('Z','+00:00'))
            require(moment(binding['executedAt'])<=min(map(moment,starts)) and moment(before['capturedAt'])<=min(map(moment,starts)), 'Initial full inventory must predate every publication write')
    return before

def inactive_proof(c,d):
    path=PRODUCTION/'inactive-readback.json';state=load(path)
    require(state['schemaVersion']=='haiedu-armenian7-unit6-inactive-readback-v1' and state['manifestSha256']==MANIFEST,'Actual explicit inactive producer required')
    c.fresh(state['capturedAt'],'Actual inactive imported production state')
    expected={'draftItems':69,'draftGuides':10,'itemsPerForm':7,'releaseStatus':'draft','startingForms':1,'applicationTables':152,'newLearnerSessions':0,'activePolicyBindings':0,'runtimeBindingStatus':'inactive'}
    require(all(state[k]==v for k,v in expected.items()),'Actual exact approved-first/inactive publication import required')
    original=BASE/'executable-imports/sql/040-inactive-readback.sql'
    binding=execution_binding(c,PRODUCTION/'inactive-execution-binding.json',path,reviewed_queries('040-inactive-readback',BASE/'executable-imports/sql-index.json',original),readonly=True)
    return state,binding

def preservation(c, d, p):
    # Inactive imports, activation and independent restoration use one exact
    # subject-aware exclusion contract qualified by the reviewed publisher.
    return c.publication_preservation_predicates(d, p)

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
    body += c.fail_if('(select count(*) from public.items where skill_id in (' + c.values(d['ids']['skills'].values()) + '))<>69 or (select count(*) from public.item_versions where item_id in (' + item_ids + '))<>69', 'exact69_draft_items_and_versions_required')
    body += c.fail_if('exists(select 1 from public.item_reviews where item_id in (' + item_ids + '))', 'draft_items_must_have_no_prior_approval')
    body += c.fail_if('exists(select 1 from public.assessment_policy_bindings where curriculum_release_id=' + c.lit(d['ids']['release']) + ')', 'no_preexisting_new_release_policy_binding')
    for a in d['versionAttachments']:
        body += c.fail_if('not exists(select 1 from public.item_versions where id=' + c.lit(a['versionId']) + ' and item_id=' + c.lit(a['itemId']) + " and version_no=1 and snapshot->'authoringReview'=" + c.jsql(a['context']) + " and snapshot-'authoringReview'=private.current_item_version_snapshot(item_id))", 'exact_immutable_current_draft_version_required')
    return body

def release_notes():
    return 'Exact owner-approved Armenian7 Unit6 learning-only pilot '+MANIFEST+'; independent human SME review deferred, not passed. Existing programme/source/book and Units1+2+3+4+5 unchanged; no school marks, Mastery/Review, recordings, new assignments or learner reset.'

def final_guards(c, d, p, config, preflight, readback):
    ids = d['ids']
    lit, fail = c.lit, c.fail_if
    body = c.production_guard(d, p, preflight, readback)
    for key in ['existingUnit1Release','existingUnit2Release','existingUnit3Release','existingUnit4Release','existingUnit5Release']:
        body += fail('not exists(select 1 from public.curriculum_releases where id='+lit(ids[key])+" and subject_program_id="+lit(ids['programme'])+" and status in('pilot','production'))",'all_five_existing_Armenian_units_must_remain_active')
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
    body += fail('(select count(*) from public.items where id in (' + item_ids + ") and status='published' and review_status='approved' and version_no=1)<>69 or (select count(*) from public.item_versions where item_id in (" + item_ids + '))<>69', 'exact69_approved_immutable_versions_required')
    body += fail('(select count(*) from public.item_reviews where item_id in (' + item_ids + ") and version_no=1 and decision='approved' and review_type='content' and reviewer_id=" + lit(preflight['actor']['id']) + ')<>69', 'normal69_version_specific_approval_records_required')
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
    body += fail('(select count(*) from public.unit_material_versions where id in (' + c.values(ids['materials'].values()) + ") and kind='guide' and status='approved' and reviewed_at is not null and qa->'passed'='true'::jsonb and qa->>'fingerprint'=fingerprint)<>10", 'ten_guarded_approved_guides_required')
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
    body += fail('(select count(*) from public.assessment_form_items where form_id=' + lit(form) + ')<>7', 'one_familiar_seven_question_form_required')
    for code in INITIAL_COMPONENTS:
        skill=ids['skills'][code]
        body += fail('(select count(*) from public.assessment_form_items f join public.items i on i.id=f.item_id where f.form_id=' + lit(form) + ' and i.skill_id=' + lit(skill) + ')<>1', 'one_form_item_per_initial_partial_component_required')
    for code in NONINITIAL_COMPONENTS:
        body += fail('exists(select 1 from public.assessment_form_items f join public.items i on i.id=f.item_id where f.form_id=' + lit(form) + ' and i.skill_id=' + lit(ids['skills'][code]) + ')', 'noninitial_components_must_not_gate_initial_completion')
    body += fail("not exists(select 1 from public.curriculum_release_gate_checks where curriculum_release_id=" + lit(ids['release']) + " and gate_code='external_sme_approved' and status='pending' and checked_by is null)", 'human_specialist_gate_must_remain_pending')
    body += fail('exists(select 1 from public.written_task_versions where curriculum_release_id=' + lit(ids['release']) + ')', 'private_teacher_templates_must_not_become_published_writing_tasks')
    body += fail('(select count(*) from public.assessment_pool_items where pool_id='+lit(ids['pools']['practice'])+' and enabled)<>62','exact62_familiar_practice_items_required')
    return body

def live_publication_receipt():
    receipt=load(LIVE_AUTHORITY)
    require(receipt['acceptanceSha256']==sha({k:v for k,v in receipt.items() if k!='acceptanceSha256'}),'Actual live owner receipt self-hash differs')
    require(receipt['schemaVersion']=='haiedu-armenian7-unit6-exact-owner-publication-acceptance-v1' and receipt['approved'] is True and receipt['manifestSha256']==MANIFEST and receipt['preparedPacketSha256']==PREPARED_PACKET_SHA and receipt['registrationSha256']==LOCAL_REGISTRATION and receipt['configurationProposalSha256']==LOCAL_PROPOSAL and isinstance(receipt['ownerDecision'],str) and receipt['ownerDecision'].strip(),'Actual literal exact Unit6 live owner authority required')
    for field in ['specificProductionContentChangesApproved','specificLiveSaveAndActivateApproved','normalVersionSpecificApprovalsApproved','materialsAndLearningContractAccepted','modelConfigurationAccepted','individualManualReviewWaived','humanSpecialistReviewDeferred','sourcePublicationApproved','sourceMergeAfterRequiredCiApproved','recordingsDeferred','privateTeacherTemplatesNotAssigned','additionalSkillsNotInitialGate','boundedActivationRollbackRehearsalApproved']:
        require(receipt[field] is True,'Actual accepted live scope missing:'+field)
    for field in ['independentSmeApproved','existingLearnerResetApproved','newRuntimeSchemaBrowserChangeIncluded']:
        require(receipt[field] is False,'Live authority may not invent SME/reset/runtime scope:'+field)
    return receipt

def compile_all(c, m, d, p, preflight, readback, owner, browser, args):
    require(not (OUT/'sql/071-activate-commit.sql').exists(), 'Previously released071 must never be regenerated; reconcile its actual status')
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
    for stamp in [proof['capturedAt'],controls['capturedAt'],delivery['verifiedAt'],qa['evaluatedAt']]:
        fresh_guard += fail('clock_timestamp()>'+lit(stamp)+"::timestamptz+interval '24 hours'",'fresh_actual_fingerprint_QA_source_receipts_required_at_execution')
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
    for start in range(0, len(qrows), 10):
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
        "'schemaVersion','haiedu-armenian7-unit6-final-readback-v1'", "'manifestSha256'," + lit(MANIFEST), "'capturedAt',clock_timestamp()", "'subject',(select code from public.subjects where id=" + lit(ids['subject']) + ')',
        "'olderArmenianReleases',(select jsonb_agg(jsonb_build_object('id',id,'release_key',release_key,'subject_program_id',subject_program_id,'status',status) order by id) from public.curriculum_releases where id in ("+c.values(ids[key] for key in ['existingUnit1Release','existingUnit2Release','existingUnit3Release','existingUnit4Release','existingUnit5Release'])+'))',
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
    inputs=['owner-publication-acceptance.json','publication-plan.json','curriculum/registration.json','configuration-proposal.json','fingerprint-private-packet.json','executable-imports/publication-configuration.json','executable-imports/fingerprint-contract.json','production/inactive-readback.json','production/inactive-execution-binding.json','production/current-fingerprint-proof.json','production/fingerprint-execution-binding.json','activation-adapter-notes/production-qa-input.json','activation-adapter-notes/production-qa-results.json','production/typed-sql-controls.json','production/typed-sql-controls-sql-receipt.json','production/typed-controls-execution-binding.json','production/typed-sql-controls.sql','production/source-delivery-proof.json']
    save('dependency-contract.json',{'schemaVersion':'haiedu-armenian7-unit6-activation-dependencies-v1','manifestSha256':MANIFEST,'localRegistrationSha256':LOCAL_REGISTRATION,'localProposalSha256':LOCAL_PROPOSAL,'requiredInputPaths':inputs,'requiredCiJobs':sorted(CI_JOBS),'requiredUniqueDomains':sorted(DOMAINS),'expectedQa':{'items':69,'choiceCases':240,'typedItems':9,'actualSqlGuideChecks':10,'actualSqlTypedControls':92,'gradedTypedControls':92,'validationRefusals':0},'typedResponseEnvelope':{'schemaVersion':'haiedu-typed-fields-v1','frozenFieldsUnchanged':True,'separateOriginalCaseAndExecutedResponseHashes':True},'fingerprintProducerSchema':'haiedu-armenian7-production-fingerprint-proof-v1','inactiveProducerSchema':'haiedu-armenian7-unit6-inactive-readback-v1','actualCurrentQaSourceDeliveryOrInactiveStateClaimed':False,'commitReleaseRequires':['production/rollback-rehearsal-result.json','production/rollback-execution-binding.json','production/rollback-independent-readback.json','production/before-import-old-rows.json'],'rollbackRestorationShape':'passed/all152OldRowsExactlyRestored/pendingLocalInventoryComparison=false/actualState/inventory; two post-rollback independent read bindings retain exact reviewed query/result bytes.','sourceEquivalenceContract':{'passed':True,'reviewedHeadAncestorOfMergedMain':True,'reviewedHeadTreeEqualsMergedMain':True,'changedPathsSinceBase':'Actual root Git comparison list','deliveredSourceFilesSha256':'Actual merged source readback hash map containing both new helpers plus runtime/browser paths'},'journal':'Root owns production/execution-journal.json; preserve every started record and independently reconcile unknown outcome before any subsequent write; helper emits SQL only and never executes or repeats it.','transport':{'literalHelperSha256':TRANSPORT_SHA,'exactDoEnvelopeHelperSha256':ENVELOPE_SHA,'exactImportEnvelopeHelperSha256':IMPORT_TRANSPORT_SHA,'fullOriginalBytesMustReconstruct':True,'maximumSerializedPayloadBytes':1800000,'oneTransactionNoNewObjects':True},'productionExecuted':False})
    save('activation-plan.json',{'manifestSha256':MANIFEST,'status':'Offline plan only; compile requires actual fresh inactive/fingerprint/currentQA/sourceCI/public-domain/live-owner receipts','normalVersionApprovals':69,'guides':10,'D7Forms':1,'practiceItems':62,'policyBindings':['diagnostic','practice'],'MasteryReviewBindings':0,'noninitialComponentsNotInitiallyGated':NONINITIAL_COMPONENTS,'mandatoryContentPartialInitialComponents':INITIAL_COMPONENTS,'nullMandatoryOutcomeCodesPreserved':5,'literalAdditionalOutcomeCodes':['1․','2․','3․'],'explicitPartialNormativeMappings':8,'mixedMandatoryAdditionalAndSupportingOnlyScopesPreserved':True,'all152OldRowsIncludingUnits1And2And3And4And5Preserved':True,'teacherTasksCreated':0,'recordings':'deferred','learnerResetIncluded':False,'runtimeSchemaChangeIncluded':False,'qaOrSourceDeliveryClaimed':False,'productionExecuted':False,'commitSqlWithheldUntilActualRollbackAndIndependentRestoration':True,'intendedSqlFiles':['060-current-production-qa-01..07','070-activate-rollback','071-activate-commit (withheld)','080-bounded-readback'],'independentSqlPlpgsqlParsingAndTransportReviewRequired':True})
    save('evaluate-current-qa.mjs',QA_ADAPTER)
    return {'planOnly':True,'manifestSha256':MANIFEST,'sqlGenerated':False,'productionExecuted':False}


def journal_fence(stage):
    path=PRODUCTION/'execution-journal.json'
    if not path.exists():return
    journal=load(path)
    require(isinstance(journal,list), 'Retained actual execution journal must remain a list')
    for row in journal:
        require(isinstance(row,dict) and 'name' in row and 'readOnly' in row, 'Unknown journal structure must be reconciled by root')
        if row['readOnly'] is False and row.get('startedAt'):
            require(row.get('status')=='success' and row.get('success') is True, 'Started write has unknown/failure outcome; preserve journal and independently reconcile before proceeding')
        activation=any(marker in row['name'] for marker in ['060-current-production-qa','070-activate','071-activate','activation-rollback','activation-commit'])
        if activation and row.get('startedAt'):
            require(stage!='compile', 'Activation SQL already started; do not regenerate or blindly repeat its writes')
            require(stage!='release-commit' or not any(marker in row['name'] for marker in ['071-activate','activation-commit']), 'Commit already started; reconcile actual outcome instead of releasing it again')


def evaluate_current(c,m,d,p,preflight,readback,owner,browser,args):
    live_publication_receipt();inactive_proof(c,d)
    contract,proof,binding,packet,controls=current_inputs(c,m,d,args)
    source_files={name:file_sha(ROOT/name) for name in c.QA_SOURCES}
    edge=load(PRODUCTION/'edge-source-verification.json')
    require(edge['passed'] is True and edge['freshProviderMetadata'] is True, 'Actual current deployed source proof required')
    c.fresh(edge['capturedAt'],'Actual current deployed source proof')
    local_qa=load(Path('/workspace/armenian-7-unit-06-private-20261205/integration/qa-results.json'))
    require(source_files['backend/core/grading.ts']==local_qa['sourceEvidence']['coreGraderSha256'] and source_files['supabase/functions/manage-content-quality/index.ts']==local_qa['sourceEvidence']['qaEvaluatorSha256'], 'Normal evaluator/core grader differ from exact reviewed focused local evidence')
    require(all(edge['sourceFiles'].get(name)==digest for name,digest in source_files.items() if name!='backend/core/grading.ts'), 'Fresh deployed current evaluator/helper source mismatch')
    payload={'kind':KIND,'manifestSha256':MANIFEST,'registrationSha256':d['registrationSha256'],'configurationProposalSha256':p['proposalSha256'],'runId':file_sha(args.fingerprint_proof),'rows':packet['rows'],'rowsSha256':contract['privateRowsSha256'],'sourceFiles':source_files,'fingerprintProof':proof,'fingerprintProofFileSha256':file_sha(args.fingerprint_proof),'executionBinding':binding,'materialQa':[{'key':next(x['material_key'] for x in packet['rows']['unit_material_versions'] if x['id']==g['id']),'passed':True,'issues':g['issues'],'fingerprint':g['fingerprint']} for g in proof['current']['guides']],'actualSqlTypedControls':92,'gradedTypedControls':92,'validationRefusals':0,'typedControlsReceiptSha256':file_sha(args.typed_controls),'typedControlsRawSqlReceiptSha256':file_sha(PRODUCTION/'typed-sql-controls-sql-receipt.json'),'typedControlsExecutionBinding':load(PRODUCTION/'typed-controls-execution-binding.json'),'productionContentExported':False,'privatePacketFingerprintMatched':True,'adapterMadeProductionRequests':False}
    require(args.qa_input.resolve()==OUT/'production-qa-input.json' and args.qa_results.resolve()==OUT/'production-qa-results.json', 'Evaluate stage writes only fixed own private artifacts')
    save('evaluate-current-qa.mjs',QA_ADAPTER);save('production-qa-input.json',payload)
    subprocess.run(['node',str(OUT/'evaluate-current-qa.mjs'),str(ROOT),str(args.qa_input),str(args.qa_results)],check=True,cwd=ROOT)
    current_qa(c,m,d,args)
    return {'evaluatedOnly':True,'manifestSha256':MANIFEST,'eligiblePassed':69,'choiceCases':240,'typedItems':9,'productionExecuted':False}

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
    restored=load(PRODUCTION/'rollback-independent-readback.json');before=initial_inventory(c)
    require(restored['passed'] is True and restored['all152OldRowsExactlyRestored'] is True and restored['pendingLocalInventoryComparison'] is False,'Actual independent completed restoration proof required')
    state=restored['actualState'];inventory=restored['inventory']
    c.fresh(state['capturedAt'],'Actual post-rollback inactive state');c.fresh(inventory['capturedAt'],'Actual post-rollback inventory')
    moment=lambda value:datetime.fromisoformat(value.replace('Z','+00:00'))
    require(all(moment(x['capturedAt'])>=moment(rollback_binding['executedAt']) for x in [state,inventory]),'Independent restoration reads must occur after actual rollback execution')
    require(state['manifestSha256']==MANIFEST and all(state[k]==v for k,v in {'draftItems':69,'draftGuides':10,'itemsPerForm':7,'releaseStatus':'draft','startingForms':1,'applicationTables':152,'newLearnerSessions':0,'activePolicyBindings':0,'runtimeBindingStatus':'inactive'}.items()),'Actual inactive state must be restored before commit release')
    require(len(before['oldRows'])==len(inventory['oldRows'])==152 and inventory['oldRows']==before['oldRows'],'All152 actual old inventories must exactly equal before-first-import origin')
    require(inventory_counts(before)==inventory_counts(inventory)=={key:preflight[key] for key in ['learnerSessions','learnerAnswers']},'Actual old learner counts must remain exact')
    bindings=restored['executionBindings'];require(set(bindings)=={'inactiveState','oldInventory'},'Both independent actual read executions required')
    for label,result in [('inactiveState',state),('oldInventory',inventory)]:
        bound=bindings[label];require(bound['projectRef']=='xzyjvwiiibuarpotppid' and bound['connector']=='supabase.execute_sql' and bound['readOnlyExecuted'] is True,'Actual same-project read-only restoration binding required')
        c.fresh(bound['executedAt'],'Actual restoration read execution')
        require(moment(bound['executedAt'])>=moment(rollback_binding['executedAt']),'Restoration execution must follow rollback execution')
        result_path=(BASE/bound['resultFile']).resolve();query_path=(BASE/bound['queryFile']).resolve()
        require(result_path.is_relative_to(BASE) and query_path.is_relative_to(BASE) and load(result_path)==result and file_sha(result_path)==bound['resultFileSha256'] and file_sha(query_path)==bound['querySha256'],'Restoration read query/result bytes must be retained exactly')
        if label=='oldInventory':require(bound['querySha256']==file_sha(PRODUCTION/'old-rows-inventory.sql') and bound['querySha256'] in reviewed_queries('000-preservation-baseline',BASE/'executable-imports/sql-index.json',BASE/'executable-imports/sql/000-preservation-baseline.sql'), 'Same indexed000 query must verify full inventory restoration')
        if label=='inactiveState':require(bound['querySha256'] in reviewed_queries('040-inactive-readback',BASE/'executable-imports/sql-index.json',BASE/'executable-imports/sql/040-inactive-readback.sql'),'Reviewed040 restoration query required')
    # Release exactly the original pending commit bytes; never regenerate gate
    # timestamps or split the activation transaction after its rehearsal.
    commit=pending.read_text();rollback=rollback_path.read_text()
    require(commit.replace("'activation-commit'","'activation-rollback'").removesuffix('commit;\n')+'rollback;\n'==rollback,'Rehearsed and committed bodies must differ only in stage/end marker')
    save('sql/071-activate-commit.sql',commit)
    save('commit-release-proof.json',{'passed':True,'manifestSha256':MANIFEST,'originalSqlSha256':sha(commit.encode()),'rollbackOriginalSqlSha256':file_sha(rollback_path),'actualRollbackReceiptSha256':file_sha(rehearsal_path),'actualRollbackBindingSha256':file_sha(PRODUCTION/'rollback-execution-binding.json'),'actualIndependentRestorationSha256':file_sha(PRODUCTION/'rollback-independent-readback.json'),'originalBeforeImportInventorySha256':file_sha(PRODUCTION/'before-import-old-rows.json'),'all152OldRowsExactlyRestored':True,'originalCommitBytesReleasedUnchanged':True,'productionExecuted':False})
    return {'commitSqlReleasedOnly':True,'manifestSha256':MANIFEST,'productionExecuted':False}

def prepare_transport():
    from pglast import parse_sql,parse_plpgsql,__version__
    source=Path('/workspace/armenian-7-unit-03-publication-private-20261204/transport-imports/prepare_wrappers.py')
    require(file_sha(source)==IMPORT_TRANSPORT_SHA, 'Qualified exact import factor changed')
    literal=pure_helper(PRIOR/'transport/factor_json_literals.py',TRANSPORT_SHA,'qualified_literal')
    node=[n for n in ast.parse(source.read_text()).body if isinstance(n,ast.FunctionDef) and n.name=='factor']
    namespace={'t':literal,'quote':literal.quote,'Counter':Counter,'re':re,'json':json,'require':require}
    exec(compile(ast.Module(body=node,type_ignores=[]),str(source),'exec'),namespace)
    wrapper=envelope_helper();rows=[];index=load(OUT/'sql-index.json');provenance=load(OUT/'compile-provenance.json')
    require(provenance['builderSourceSha256']==file_sha(Path(__file__)) and provenance['helperSourceSha256']==HELPER_SHA, 'Exact activation compilation required before transport')
    for entry in index:
        name=entry['name']
        original_path=OUT/'sql'/(name+'.sql')
        if name=='071-activate-commit' and not original_path.exists():continue
        if name=='071-activate-commit':require(load(OUT/'commit-release-proof.json')['originalSqlSha256']==entry['sha256'], 'Actual post-rollback commit release required before executable071 transport')
        original=original_path.read_text();require(file_sha(original_path)==entry['sha256'], 'Reviewed activation SQL changed')
        blocks=list(re.finditer(r'\bdo\s+\$(\w+)\$(.*?)\$\1\$;',original,re.S|re.I));require(len(blocks)==1,'One actual original DO required')
        block=blocks[0];inner=block.group(0);dictionary,parts=namespace['factor'](inner)
        metadata={'schemaVersion':'haiedu-exact-do-envelope-dictionary-v1','originalSqlSha256':file_sha(original_path),'originalDoSha256':sha(inner.encode()),'originalDoMd5':hashlib.md5(inner.encode()).hexdigest(),'prefix':original[:block.start()],'suffix':original[block.end():],'dictionary':dictionary,'parts':parts}
        wrapped=wrapper.wrapper(metadata['prefix'],metadata['suffix'],dictionary,parts,metadata['originalDoMd5'])
        require(wrapped.isascii() and wrapper.reconstruct(wrapped,metadata)==original,'Every original activation byte must reconstruct exactly')
        parse_sql(original);parse_plpgsql(inner);parse_sql(wrapped);parse_plpgsql(wrapped[len(metadata['prefix']):len(wrapped)-len(metadata['suffix'])] if metadata['suffix'] else wrapped[len(metadata['prefix']):])
        payload=max(wrapper.payload_bytes(wrapped,ascii=mode) for mode in [True,False]);require(payload<1800000, 'Exact compact ASCII activation transport must stay below1.8MB; transaction splitting forbidden')
        for bad,detail in [(wrapped.replace('EXECUTE s;','EXECUTE s;PERFORM 1;',1),metadata),(wrapped,{**metadata,'dictionary':[metadata['dictionary'][0]+'tamper',*metadata['dictionary'][1:]]})]:
            try:wrapper.reconstruct(bad,detail)
            except ValueError:pass
            else:raise ValueError('Activation transport tamper accepted')
        for name_out,value in [('transport/sql/'+name+'.sql',wrapped),('transport/dictionaries/sql/'+name+'.json',metadata)]:
            target=OUT/name_out
            if target.exists():require((target.read_text()==value) if isinstance(value,str) else load(target)==value, 'Previously retained activation transport changed; never overwrite started-write bytes')
            save(name_out,value)
        rows.append({'name':name,'rollback':False,'sourceSha256':file_sha(original_path),'sha256':sha(wrapped.encode()),'originalDoSha256':metadata['originalDoSha256'],'originalDoMd5':metadata['originalDoMd5'],'asciiOnly':True,'fullOriginalBytesReconstructed':True,'serializedPayloadBytes':payload,'originalAndWrapperSqlPlpgsqlParsed':True,'productionExecuted':False})
    proof={'schemaVersion':'haiedu-armenian7-unit6-activation-transport-v1','passed':True,'manifestSha256':MANIFEST,'publisherSha256':HELPER_SHA,'builderSha256':file_sha(Path(__file__)),'publicationPlanSha256':file_sha(BASE/'publication-plan.json'),'sourceIndexSha256':file_sha(OUT/'sql-index.json'),'qualifiedFactorSha256':IMPORT_TRANSPORT_SHA,'qualifiedWrapperSha256':ENVELOPE_SHA,'parser':__version__,'queries':rows,'newObjectsOrExtensions':False,'transactionSplit':False,'productionExecuted':False}
    save('transport/transport-review.json',proof)
    return {'transportPreparedOnly':True,'queries':len(rows),'maximumSerializedPayloadBytes':max(x['serializedPayloadBytes'] for x in rows),'productionExecuted':False}


def verify_final(c,m,d,p,preflight,readback,owner,browser,args):
    result_path=PRODUCTION/'final-readback.json';result=load(result_path)
    binding=execution_binding(c,PRODUCTION/'final-readback-execution-binding.json',result_path,reviewed_queries('080-bounded-readback',OUT/'sql-index.json',OUT/'sql/080-bounded-readback.sql'),readonly=True)
    require(result['schemaVersion']=='haiedu-armenian7-unit6-final-readback-v1' and result['manifestSha256']==MANIFEST, 'Actual080 independent final result required')
    c.fresh(result['capturedAt'],'Actual080 independent final result')
    expected={'releaseStatus':'pilot','approvedVersions':69,'currentQaVersions':69,'contentReviews':69,'guides':10,'startingForms':1,'questionsPerForm':7,'practiceItems':62,'templateHelpPublishedAtVersion2':62,'derivedDraftSnapshots':62,'derivedPublishedSnapshots':62,'configuredModes':['diagnostic','practice'],'MasteryReviewBindings':0,'newLearnerSessions':0,'humanSpecialistReview':'pending','teacherTasksCreatedByPublication':0,'applicationTables':152,'learnerSessions':preflight['learnerSessions'],'learnerAnswers':preflight['learnerAnswers']}
    require(all(result[k]==value for k,value in expected.items()), 'Actual080 exact Unit6 counts/normal lifecycle/old learners mismatch')
    prior_ids={d['ids'][key] for key in ['existingUnit1Release','existingUnit2Release','existingUnit3Release','existingUnit4Release','existingUnit5Release']}
    expected_older=sorted([r for r in preflight['existingReleaseStatuses'] if r['id'] in prior_ids],key=lambda r:r['id'])
    require(result['olderArmenianReleases']==expected_older and len(expected_older)==5, 'All five older Armenian release projections must remain exact')
    before=initial_inventory(c)
    require(len(before['oldRows'])==len(result['oldRows'])==152 and before['oldRows']==result['oldRows'] and inventory_counts(before)=={key:result[key] for key in ['learnerSessions','learnerAnswers']}, 'All152 preexisting row hashes/counts must match before-first-import exactly')
    commit_path=PRODUCTION/'activation-commit-result.json';commit=load(commit_path)
    commit_binding=execution_binding(c,PRODUCTION/'activation-commit-execution-binding.json',commit_path,reviewed_queries('071-activate-commit',OUT/'sql-index.json',OUT/'sql/071-activate-commit.sql'),readonly=False)
    require(commit['manifestSha256']==MANIFEST and commit['stage']=='activation-commit' and commit['preservedTables']==152 and commit['humanSmeApproved'] is False and all(commit[key]==preflight[key] for key in ['learnerSessions','learnerAnswers']), 'Actual exact071 commit receipt required')
    release=load(OUT/'commit-release-proof.json')
    require(release['passed'] is True and release['all152OldRowsExactlyRestored'] is True and release['originalSqlSha256']==file_sha(OUT/'sql/071-activate-commit.sql'), 'Final verification requires actual rollback/restoration commit release proof')
    moment=lambda value:datetime.fromisoformat(value.replace('Z','+00:00'))
    require(moment(binding['executedAt'])>=moment(commit_binding['executedAt']) and moment(result['capturedAt'])>=moment(commit_binding['executedAt']), 'Independent080 read must follow actual071 commit')
    save('final-verification.json',{'passed':True,'manifestSha256':MANIFEST,'actualFinalResultSha256':file_sha(result_path),'actualFinalBindingSha256':file_sha(PRODUCTION/'final-readback-execution-binding.json'),'actualCommitReceiptSha256':file_sha(commit_path),'all152OldRowsExactlyPreserved':True,'olderArmenianUnitsPreserved':5,'actualLearnerSessions':result['learnerSessions'],'actualLearnerAnswers':result['learnerAnswers'],'normalApprovedVersions':69,'humanSmeApproved':False,'verificationOnly':True,'productionExecutedByHelper':False})
    return {'actualFinalReceiptVerified':True,'manifestSha256':MANIFEST,'productionExecutedByHelper':False}


def main():
    global HELPER_SHA
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage',nargs='?',choices=['plan','evaluate-current-qa','compile','prepare-transport','release-commit','verify-final'],default='plan')
    parser.add_argument('--reviewed-publication-helper-sha256',default=HELPER_SHA)
    parser.add_argument('--qa-input',type=Path,default=OUT/'production-qa-input.json')
    parser.add_argument('--qa-results',type=Path,default=OUT/'production-qa-results.json')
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
        journal_fence(args.stage)
        if args.stage=='evaluate-current-qa':result=evaluate_current(c,m,d,p,preflight,readback,owner,browser,args)
        elif args.stage=='compile':result=compile_all(c,m,d,p,preflight,readback,owner,browser,args)
        elif args.stage=='prepare-transport':result=prepare_transport()
        elif args.stage=='verify-final':result=verify_final(c,m,d,p,preflight,readback,owner,browser,args)
        else:result=release_commit(c,m,d,p,preflight,readback,owner,browser,args)
    print(js(result))

if __name__=='__main__':main()
