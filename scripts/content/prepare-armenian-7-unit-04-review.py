#!/usr/bin/env python3
"""Prepare only a hash-bound, sanitized Unit4 REVIEW packet offline.

Actual owned-local SQL/Auth/Edge/page/cleanup receipts must pass first. No live
target, credentials, source publication, approval or activation mode exists.
"""
import argparse
from collections import Counter
import hashlib,json,re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
BASE=Path('/workspace/armenian-7-unit-04-private-20261204')
OUT=BASE/'review-preparation'
EVIDENCE=[
 'compiler-notes/root-preparation-review.json','compiler-notes/independent-emission-review.json',
 'integration/start-authorization.json','integration/owned-run-start.json',
 'integration/reference-learning-fixture.json','integration/unit3-fresh-fixture-setup.json',
 'integration/reference-baseline-api.json','integration/qa-input.json','integration/qa-results.json',
 'integration/sql-typed-controls.json','integration/journey-result.json',
 'integration/actual-browser-result.json','integration/sql-verification.json',
 'integration/sql-independent-readback.json','integration/local-guard-refusal.json',
 'integration/preservation-runtime-fence-exceptions.json','integration/source-reuse-proof.json',
 'integration/cleanup.json','integration/run-exit.json','integration/owned-cleanup-independent.json',
 'integration/fixture.json','integration/answered-private.json',
 'integration/practice-result.json','integration/first-pending-save-resume.json',
 'integration/owned-resource-identity.json']

def require(value,message):
 if not value:raise ValueError(message)
def canonical(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def sha(v):return hashlib.sha256(v if isinstance(v,bytes) else canonical(v)).hexdigest()
def bounded(name):
 p=(BASE/name).resolve();require(p.is_relative_to(BASE) and p.is_file(),'Missing bounded input:'+name);return p
def load(name):return json.loads(bounded(name).read_text())
def file_hash(name):return sha(bounded(name).read_bytes())
def self_hash(value,key):require(value[key]==sha({k:v for k,v in value.items() if k!=key}),'Invalid self hash:'+key)
def save(name,value):
 require(OUT.resolve().is_relative_to(BASE) and not OUT.is_symlink(),'Bounded private output directory required')
 OUT.mkdir(mode=0o700,parents=True,exist_ok=True);p=OUT/name
 require(not p.is_symlink(),'No symlink output');p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n');p.chmod(0o600)

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--prepare-review',action='store_true',required=True);parser.parse_args()
 require(not BASE.resolve().is_relative_to(ROOT),'Private input must stay outside Git')
 frozen=load('local-compilation-inputs.json');require(frozen['unit']=='ARM7-U04' and len(frozen['files'])==24,'Wrong freeze')
 for name,digest in frozen['files'].items():require(file_hash(name)==digest,'Frozen input changed:'+name)
 source=Path(frozen['sourceMap']['path']).resolve()
 require(source.is_relative_to(BASE) and sha(source.read_bytes())==frozen['sourceMap']['sha256'],'Source map changed')
 for name in ['previousRegistration','previousUnit2Registration','previousUnit2Publication','previousUnit3Registration','previousUnit3Publication']:
  old=frozen[name];require(sha(Path(old['path']).read_bytes())==old['sha256'],'Prior publication changed:'+name)
 d=load('compiler-notes/registration.json');p=load('compiler-notes/configuration-proposal.json')
 self_hash(d,'registrationSha256');self_hash(p,'proposalSha256')
 require(d['localOnly'] and p['localOnly'] and not d['productionAuthorized'] and not p['productionAuthorized'],'Local-only candidate required')
 require(all(d['authority'][k] is False for k in ['ownerBankAcceptance','publicationApproved','productionWritesApproved','humanSmeApproved']),'Release approval cannot be inferred')
 require(p['tables']['learning_model_configurations'][0]['configuration_kind']=='candidate' and p['tables']['learning_model_runtime_bindings'][0]['status']=='inactive','Prepared candidate changed')
 require(set(p['policies'])=={'diagnostic','practice'} and len(p['policies']['diagnostic']['deliveredSkillIds'])==6,'D/P only, six starting components')
 outcomes=d['tables']['learning_outcomes'];snapshots=d['tables']['curriculum_release_outcomes']
 require([x['official_code'] for x in outcomes]==[None]*4+['1․','2․'] and [x['official_code_snapshot'] for x in snapshots]==[None]*4+['1․','2․'],'Literal six outcomes/null identifiers required')
 require(outcomes[4]['statement_hy']=='1․ Ստեղծի տեքստ, պատմություն՝ ' and outcomes[2]['statement_hy'].endswith(chr(160)),'Exact source transcription required')
 s07=next(x for x in d['tables']['curriculum_release_skills'] if x['skill_code_snapshot']=='ARM7-U04-S07')
 require(s07['disposition_snapshot']=='additional_only' and s07['skill_id'] not in p['policies']['diagnostic']['deliveredSkillIds'],'Additional content cannot gate starting unlock')
 comparison=load('author-comparison.json')
 require(not comparison['historyFreshnessPending'] and not comparison['blockingContentDefects'] and comparison['scope']['candidateSha256']==file_hash('question-candidates.json') and comparison['scope']['materialsSha256']==file_hash('authored-materials.json'),'Exact current whole-bank review required')
 evidence={n:load(n) for n in EVIDENCE};f=load('integration/fixture.json');run=f['runId'];commit=f['sourceCommit']
 require(f['fixtureVersion']=='armenian7-unit4-learning-owned-local-v1' and not f['productionTouched'] and re.fullmatch('[a-f0-9]{24}',run),'Owned fictional fixture required')
 reports=['compiler-notes/root-preparation-review.json','compiler-notes/independent-emission-review.json','integration/reference-learning-fixture.json','integration/unit3-fresh-fixture-setup.json','integration/reference-baseline-api.json','integration/qa-results.json','integration/sql-typed-controls.json','integration/journey-result.json','integration/actual-browser-result.json','integration/sql-verification.json','integration/local-guard-refusal.json','integration/preservation-runtime-fence-exceptions.json','integration/source-reuse-proof.json','integration/cleanup.json','integration/owned-cleanup-independent.json']
 for name in reports:require(evidence[name].get('passed') is True,'Actual check has not passed:'+name)
 for name,value in evidence.items():
  if not isinstance(value,dict):continue
  require(not value.get('productionTouched',False),'Production outside scope:'+name)
  if 'runId' in value:require(value['runId']==run,'Different local run:'+name)
  if 'sourceCommit' in value:require(value['sourceCommit']==commit,'Different source:'+name)
 auth=evidence['integration/start-authorization.json'];require(auth['rootApprovedExactFrozenRun'] is True and auth['scope']=='one-owned-local-focused-unit4-run' and auth['frozenInputsSha256']==file_hash('local-compilation-inputs.json') and auth['registrationSha256']==d['registrationSha256'] and auth['proposalSha256']==p['proposalSha256'],'Root start scope changed')
 require(auth['rootPreparationReviewSha256']==file_hash('compiler-notes/root-preparation-review.json') and auth['independentEmissionReviewSha256']==file_hash('compiler-notes/independent-emission-review.json'),'Root start review hashes changed')
 require(all(auth[k] is False for k in ['productionApproval','ownerBankAcceptance','humanSmeApproved','productionTouched']),'Local authority cannot confer publication acceptance')
 require(evidence['integration/owned-run-start.json']['rootAuthorizationSha256']==file_hash('integration/start-authorization.json'),'Actual run did not consume exact authorization')
 current_auth=auth
 if (BASE/'integration/rootcontinuation-authorization.json').exists():
  amendment=load('integration/rootcontinuation-authorization.json')
  require(amendment['rootApprovedSameRunContinuation'] is True and amendment['scope']=='same-owned-unit4-run-fixture-and-evidence-correction' and amendment['initialAuthorizationSha256']==file_hash('integration/start-authorization.json') and amendment['ownedRunStartSha256']==file_hash('integration/owned-run-start.json') and amendment['runId']==run and amendment['fixtureRunId']==evidence['integration/owned-resource-identity.json']['fixtureRunId'],'Explicit same-stack continuation chain required')
  for key in ['sourceCommit','frozenInputsSha256','registrationSha256','proposalSha256']:require(amendment[key]==auth[key],'Continuation changed content scope:'+key)
  for name,digest in amendment['preservedFailureEvidenceSha256'].items():require(file_hash('integration/'+name)==digest,'Original failure evidence changed:'+name)
  require(set(amendment['harnessSourcesSha256'])==set(auth['harnessSourcesSha256']) and {n for n,v in amendment['harnessSourcesSha256'].items() if auth['harnessSourcesSha256'][n]!=v}=={'local_seed.py'},'Only explicit fixture/evidence helper amendment is allowed')
  require(all(amendment[k] is False for k in ['productionApproval','ownerBankAcceptance','humanSmeApproved','productionTouched']),'Continuation cannot grant publication authority')
  evidence['integration/rootcontinuation-authorization.json']=amendment;current_auth=amendment
  diagnosis=load('integration/restore-reference-diagnosis.json')
  require(diagnosis['diagnosisPassed'] and diagnosis['runId']==run and diagnosis['sourceCommit']==commit and diagnosis['restoredLearningSessionCount']==0 and len(diagnosis['findings'])==4 and all(len(x['sameContractFields'])==9 and all(x['sameContractFields'].values()) for x in diagnosis['findings']),'Read-only fixture identity diagnosis required')
  require(diagnosis['parentStartAuthorizationSha256']==file_hash('integration/start-authorization.json') and diagnosis['fixtureRunId']==evidence['integration/owned-resource-identity.json']['fixtureRunId'] and all(diagnosis[k]==auth[k] for k in ['frozenInputsSha256','registrationSha256','proposalSha256']),'Fixture diagnosis authority/source identity differs')
  require(amendment['readOnlyDiagnosisSha256']==file_hash('integration/restore-reference-diagnosis.json') and amendment['reviewedAmendmentSha256']==file_hash('integration/continuation-amendment-review.json') and amendment['originalFailureRolledBackBeforeUnit4Import'] is True,'Actual fixture amendment/diagnosis hashes required')
  evidence['integration/restore-reference-diagnosis.json']=diagnosis
  evidence['integration/continuation-amendment-review.json']=load('integration/continuation-amendment-review.json')
 if (BASE/'integration/rootcontinuation-typed-controls.json').exists():
  amendment=load('integration/rootcontinuation-typed-controls.json')
  require(current_auth is not auth and amendment['rootApprovedTypedControlHarnessCorrection'] is True and amendment['scope']=='same-owned-unit4-run-typed-validation-evidence-correction' and amendment['parentContinuationSha256']==file_hash('integration/rootcontinuation-authorization.json') and amendment['initialAuthorizationSha256']==file_hash('integration/start-authorization.json') and amendment['ownedRunStartSha256']==file_hash('integration/owned-run-start.json') and amendment['runId']==run and amendment['fixtureRunId']==evidence['integration/owned-resource-identity.json']['fixtureRunId'],'Exact same-stack typed-control correction chain required')
  for key in ['sourceCommit','frozenInputsSha256','registrationSha256','proposalSha256']:require(amendment[key]==auth[key],'Typed correction changed content scope:'+key)
  require(set(amendment['harnessSourcesSha256'])==set(current_auth['harnessSourcesSha256']) and {n for n,v in amendment['harnessSourcesSha256'].items() if current_auth['harnessSourcesSha256'][n]!=v}=={'local_seed.py'},'Only exact typed-control harness evidence correction allowed')
  require(all(amendment[k] is False for k in ['productionApproval','ownerBankAcceptance','humanSmeApproved','productionTouched']),'Typed correction cannot confer publication authority')
  for name,digest in amendment['preservedFailureEvidenceSha256'].items():require(file_hash('integration/'+name)==digest,'Original typed failure evidence changed:'+name)
  diagnosis=load('integration/typed-control-diagnosis.json');require(diagnosis['diagnosisPassed'] and diagnosis['runId']==run and diagnosis['sourceCommit']==commit and diagnosis['sourceControlsSha256']==file_hash('typed-controls.json') and diagnosis['wellFormedResponseCases']==55 and len(diagnosis['validationRefusalCases'])==1,'Exact unchanged response validation diagnosis required')
  require(amendment['readOnlyDiagnosisSha256']==file_hash('integration/typed-control-diagnosis.json') and amendment['reviewedAmendmentSha256']==file_hash('integration/typed-continuation-amendment-review.json'),'Typed diagnosis/amendment receipt changed')
  evidence['integration/rootcontinuation-typed-controls.json']=amendment;evidence['integration/typed-control-diagnosis.json']=diagnosis;current_auth=amendment
  evidence['integration/typed-continuation-amendment-review.json']=load('integration/typed-continuation-amendment-review.json')
 for name,digest in current_auth['harnessSourcesSha256'].items():require(file_hash('integration/'+name)==digest,'Reviewed harness changed:'+name)
 q=evidence['integration/qa-input.json'];qa=evidence['integration/qa-results.json'];rows=q['rows']
 require(q['kind']==qa['inputKind']=='actual-owned-local-sql-rows' and q['rowsSha256']==qa['rowsSha256']==sha(rows),'Actual imported SQL QA rows required')
 require(q['registrationSha256']==qa['registrationSha256']==d['registrationSha256'],'QA registration binding changed')
 require(qa['eligiblePassed']==len(rows['items'])==40 and qa['choiceCases']==102 and qa['typedItems']==6,'40/102/6 actual QA required')
 require(Counter(x['item_type'] for x in rows['items'])=={'single_choice':34,'typed_fields':6},'Response types differ')
 require(len(qa['items'])==40 and {x['id'] for x in rows['items']}=={x['id'] for x in d['tables']['items']}=={x['id'] for x in qa['items']} and all(x['passed'] and not x['errors'] for x in qa['items']),'Exact current question QA required')
 require(len(rows['item_options'])==len(d['tables']['item_options'])==102 and {x['id'] for x in rows['item_options']}=={x['id'] for x in d['tables']['item_options']},'Exact current option identity/count required')
 actual_options={x['id']:x for x in rows['item_options']}
 for option in d['tables']['item_options']:require(all(actual_options[option['id']][k]==v for k,v in option.items()),'Actual current option differs from frozen content')
 require(len(rows['item_answer_keys'])==40 and {x['item_id'] for x in rows['item_answer_keys']}=={x['id'] for x in d['tables']['items']} and rows['item_misconception_mappings']==[],'Exact current key identities and empty misconception mapping required')
 actual_keys={x['item_id']:x for x in rows['item_answer_keys']}
 for key in d['tables']['item_answer_keys']:require(all(actual_keys[key['item_id']][k]==v for k,v in key.items()),'Actual current answer key differs from frozen content')
 guides=rows['unit_material_versions'];expected_guides={x['id']:x for x in d['tables']['unit_material_versions']}
 require(len(guides)==len(qa['materialQa'])==7 and {x['id'] for x in guides}==set(expected_guides) and {x['key'] for x in qa['materialQa']}=={x['material_key'] for x in guides} and all(x['passed'] and not x['issues'] for x in qa['materialQa']),'Seven exact imported guide QA passes required')
 for guide in guides:
  expected=expected_guides[guide['id']]
  require(all(guide[key]==expected[key] for key in ['material_key','version_no','definition','review_package','subject_program_id','curriculum_release_id','unit_id','kind','sequence_order']),'Imported guide content/version changed')
  require(next(x['fingerprint'] for x in qa['materialQa'] if x['key']==guide['material_key'])==guide['fingerprint'],'Guide QA fingerprint binding differs')
 require(d['teacherTaskDefinitions']==len(load('authored-materials.json')['teacherTasks'])==2 and d['diagnosticItems']==6 and d['practiceItems']==34,'Exact allocation/private definitions required')
 typed=evidence['integration/sql-typed-controls.json']['cases']
 controls=load('typed-controls.json')['cases']
 require(evidence['integration/sql-typed-controls.json']['sourceControlsSha256']==file_hash('typed-controls.json') and len(typed)==len(controls)==56,'56 actual saved-key SQL controls required')
 refused=0
 for index,(actual,control) in enumerate(zip(typed,controls)):
  require(actual['caseIndex']==index and actual['inputSha256']==sha(control) and actual['itemCode']==control['itemCode'] and actual['expectedCorrect'] is control['expectedCorrect'],'Frozen SQL control response/expectation binding differs')
  if actual.get('validationRefused'):
   require(index==47 and sha(control)=='9c9893526d706ca91b190c9437b476908c086b38691ef250291993b7973fdd46' and control['expectedCorrect'] is False and actual['actualCorrect'] is None and actual['score'] is None and actual['errorCode']=='typed_fields_response_invalid','Only the exact oversized response may count as a validation refusal')
   require('integration/typed-control-diagnosis.json' in evidence,'Validation refusal needs the reviewed same-run correction');refused+=1
  else:require(actual['actualCorrect'] is control['expectedCorrect'],'Actual graded SQL control result differs')
 require(refused==1 and evidence['integration/sql-typed-controls.json']['sqlCalls']==56 and evidence['integration/sql-typed-controls.json']['gradedCases']==55 and evidence['integration/sql-typed-controls.json']['validationRefusals']==1,'55 graded controls and one distinct validation refusal required')
 j=evidence['integration/journey-result.json'];browser=evidence['integration/actual-browser-result.json'];sql=evidence['integration/sql-verification.json'];raw=evidence['integration/sql-independent-readback.json']
 require(j['diagnosticAnswers']==6 and j['baselineCorrect']==0 and j['guideCount']==7 and j['typedPracticeAnswers']>=1 and j['practiceStillActive'],'Actual starting/practice/save journey required')
 require(j['earlierSelectedProgressExact']==j['earlierTeacherDetailsExact']==j['earlierPendingItemsExact']==3,'Earlier three selected units must be exact')
 practice=evidence['integration/practice-result.json'];pending=evidence['integration/first-pending-save-resume.json']
 require(pending['passed'] and pending['sameSessionAndItem'] and practice['explicitSavedSessionResumed'] and practice['stillActive'] and practice['totalUnitPracticeAnswers']==j['practiceAnswers'],'Actual explicit save/resume receipts required')
 fixture_restore=evidence['integration/reference-learning-fixture.json'];unit3_fixture=evidence['integration/unit3-fresh-fixture-setup.json']
 require(fixture_restore['actualRetainedUnit1Unit2Sessions']==4 and fixture_restore['actualRetainedUnit1Unit2Attempts']==21 and fixture_restore['actualRetainedSessionItems']==23 and fixture_restore['identitiesMappedToFreshFictionalAccounts'] and unit3_fixture['diagnosticAnswers']==3 and unit3_fixture['practiceAnswers']==1,'Actual restored/fresh reference fixture scope differs')
 require(browser['actualBackendResponses'] and browser['syntheticResponseData'] is False and not browser['scriptErrors'] and not browser['unexpectedServiceErrors'],'Actual native pages required')
 require(sql['preservedExistingTables']==raw['preservedExistingTables']==152 and sql['masteryReviewBindings']==sql['actualTeacherTasksCreated']==0 and sql['allFourArmenianUnitsActiveLocally'],'Actual local coexistence required')
 require(sql['actualAttempts']==len(raw['attempts'])==6+j['practiceAnswers'] and sql['actualSessions']==len(raw['sessions']),'Actual persisted counts differ')
 require({x['attemptId'] for x in load('integration/answered-private.json')}=={x['id'] for x in raw['attempts']},'Actual submitted answer IDs differ')
 cleanup=evidence['integration/owned-cleanup-independent.json'];require(cleanup['ownedFixtureContainersRemaining']==cleanup['ownedGatewayContainersRemaining']==0 and cleanup['ownedNetworkRemoved'] and cleanup['noOtherResourcesChangedByThisCheck'],'Owned cleanup required')
 require(evidence['integration/run-exit.json']['exitCode']==0 and evidence['integration/run-exit.json']['ownedContextsExited'],'Successful owned runner exit required')
 versions={x['item_id']:x for x in rows['item_versions']};require(len(rows['item_versions'])==len(versions)==40 and {x['item_id'] for x in rows['item_versions']}=={x['id'] for x in rows['items']},'40 exact immutable actual versions required')
 expected_items={x['id']:x for x in d['tables']['items']};contexts={x['itemId']:x['context'] for x in d['versionAttachments']}
 for item in rows['items']:
  version=versions[item['id']];snapshot=version['snapshot'];expected=expected_items[item['id']]
  require(version['id']==d['ids']['items'][item['code']]['version'] and version['version_no']==1 and snapshot['authoringReview']==contexts[item['id']],'Immutable version identity/context differs')
  require(all(item[k]==v and snapshot['item'][k]==v for k,v in expected.items()),'Imported item/version content differs from frozen registration')
  options=[x for x in d['tables']['item_options'] if x['item_id']==item['id']]
  require(len(snapshot['options'])==len(options),'Immutable option count differs')
  for option in options:require(any(all(actual[k]==v for k,v in option.items()) for actual in snapshot['options']),'Immutable option content differs')
  key=next(x for x in d['tables']['item_answer_keys'] if x['item_id']==item['id'])
  require(all(snapshot['answerKey'][k]==v for k,v in key.items()),'Immutable answer-key content differs')
 runtime=load('runtime-currentness.json');reuse=evidence['integration/source-reuse-proof.json']
 require(runtime['passed'] and runtime['sourceCommit']==commit and len(runtime['functions'])==15 and runtime['uniqueSourceFiles']==44 and reuse['services']==39,'Qualified unchanged runtime required')
 for name,digest in {**runtime['sourceFiles'],**reuse['extraSourceFilesSha256'],**reuse['unchangedWebAndBrowserHelperFilesSha256']}.items():require(sha((ROOT/name).read_bytes())==digest,'Current qualified source changed:'+name)
 fence=evidence['integration/preservation-runtime-fence-exceptions.json']['changes']
 for change in fence:
  a,b=change['before'],change['after'];require(a['fence_kind']=='learner' and a['entity_id'] in [x['id'] for x in f['accounts'] if x['role']=='student' and x['school']=='A'] and b['generation']>a['generation'] and {k:v for k,v in a.items() if k!='generation'}=={k:v for k,v in b.items() if k!='generation'},'Unexpected old fixture row edit')
 counts={'questions':40,'startingSnapshot':6,'practice':34,'singleChoice':34,'typedFields':6,'guides':7,'privateFeedbackTeacherTemplates':2,'editorialComponents':7,'literalMandatoryOutcomes':4,'literalAdditionalOutcomes':2}
 manifest={'schemaVersion':'haiedu-armenian7-unit4-bounded-publication-review-v1','unit':'ARM7-U04','titleHy':'Թվական անուն','status':'review only; not published; candidate model and inactive binding','sourceCommit':commit,'counts':counts,
  'curriculum':{k:d['ids'][k] for k in ['subject','programme','unit','release','existingUnit1Release','existingUnit2Release','existingUnit3Release','model','runtime']},
  'registrationSha256':d['registrationSha256'],'configurationProposalSha256':p['proposalSha256'],'frozenInputsSha256':file_hash('local-compilation-inputs.json'),'sourceMapSha256':frozen['sourceMap']['sha256'],
  'localCompilerSha256':sha((ROOT/'scripts/content/prepare-armenian-7-unit-04-local.py').read_bytes()),'reviewHelperSha256':sha(Path(__file__).read_bytes()),'candidateFilesSha256':frozen['files'],'focusedLocalEvidenceSha256':{n:file_hash(n) for n in sorted(evidence)},
  'itemVersions':[{'itemId':x['id'],'versionId':versions[x['id']]['id'],'versionNo':1,'snapshotSha256':sha(versions[x['id']]['snapshot'])} for x in sorted(rows['items'],key=lambda x:x['code'])],
  'guideVersions':[{'id':x['id'],'versionNo':x['version_no'],'fingerprint':x['fingerprint']} for x in sorted(rows['unit_material_versions'],key=lambda x:x['material_key'])],
  'learningContract':{'startingComponents':['S01','S02','S03','S04','S05','S06'],'startingCompletionAtAnyScoreOpensAllGuidesAndPractice':True,'additionalOnlyComponents':['S07'],'additionalDoesNotGateUnlock':True,'practicePool':34,'practicePerComponent':p['practiceItemsPerComponent'],'practiceMaximum':8,'helpScoringRecoveryRecommendation':'Unchanged named technical reference; no new calibration','masteryConfigured':False,'chapterReviewConfigured':False,'officialSchoolMarks':False,'recordings':'deferred','privateTeacherTemplatesUnassigned':True},
  'observedLocalJourney':{'diagnosticAnswers':6,'diagnosticCorrect':0,'practiceAnswers':j['practiceAnswers'],'typedPracticeAnswers':j['typedPracticeAnswers'],'actualSubmissions':sql['actualAttempts'],'actualSessions':sql['actualSessions'],'explicitPendingResume':True,'savedKeySqlControls':56,'gradedTypedControls':55,'explicitValidationRefusals':1,'productionQA':False},
  'preservation':{'existingLocalApplicationTables':152,'earlierSelectedUnitsExactlyPreserved':3,'unit1Unit2Fixture':'21 retained synthetic answers identity-mapped to fresh fictional accounts; actual APIs compared','unit3Fixture':'NEW local D3+one Practice answer; historical nine-answer evidence separately reused by hash','oldRowsPreservedExceptSyntheticCoordinationGeneration':True,'ownedCoordinationChanges':[{'beforeGeneration':x['before']['generation'],'afterGeneration':x['after']['generation']} for x in fence],'resetOrSupersession':False},
  'approvals':{k:False for k in ['ownerExactBankAcceptance','individualManualReviewWaived','materialsAccepted','modelAccepted','publicationApproved','sourcePushApproved','humanSmeApproved','specificLivePublicationApproved','productionWritesApproved']},
  'production':{'published':False,'writesPerformed':False,'qa':'not run (paused by owner)','affectedQA':'none','activationSqlIncluded':False},
  'futurePublicationSequence':['Obtain exact bank/material/model acceptance and bounded MVP review waiver/SME deferral, plus explicit source publication and live saving/normal approvals/rehearsal/Diagnostic-Practice activation authority.','Refresh source/runtime/bank and production preservation evidence; retain all earlier units and learner activity.','Prepare separately reviewed production-safe inactive imports; owned-local SQL cannot be used for production.','Run current exact-version QA, normal approvals, bounded rollback/restoration and approved activation; independently read back preservation.','Finish reviewed source/CI/domain and documentation/Notion records; production browser QA stays paused.'],
  'limits':['Seven editorial components are not seven official outcomes. Four mandatory paragraphs are unnumbered; two additional literal paragraphs remain unchanged, including one incomplete printed sentence.','S07 nominal-use recognition is optional additional content; derived partial recognition support does not convert it into an official mandatory outcome.','Familiar finite practice does not establish independent/unseen/equivalent assessment, full productive/oral attainment, human SME review or empirical calibration.','Fresh focused owned-local PostgreSQL/Auth/Edge/Chromium with fictional accounts; unchanged prior browser/writing evidence reused by exact source hashes. No signed-in production, Safari or screen-reader claim.']}
 manifest['manifestSha256']=sha(manifest)
 save('publication-manifest.json',manifest)
 save('bounded-review-manifest.json',{'schemaVersion':'haiedu-armenian7-unit4-private-bounded-review-v1','publicManifest':manifest,'candidateFilesSha256':frozen['files'],'privateEvidenceFiles':{str(BASE/n):file_hash(n) for n in sorted(evidence)},'localRunId':run,'approvalIncluded':False})
 print(json.dumps({'preparedReviewOnly':True,'manifestSha256':manifest['manifestSha256'],'questions':40,'productionWrites':False}))

if __name__=='__main__':main()
