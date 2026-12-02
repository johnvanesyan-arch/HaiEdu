"""Prepare an inactive, reviewable learning-only Algebra Chapter5 configuration.

No database, credentials or network. PRIVATE_DIRECTORY must contain the curriculum
identity plan, frozen model-source metadata and private question packets.
"""
import argparse
import copy
import hashlib
import json
import re
import subprocess
import uuid
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]

def digest(value):
    return hashlib.sha256(json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()

def prepare(private,source):
    assert not private.is_relative_to(ROOT),'Restricted output must stay outside Git'
    assert re.fullmatch('[a-f0-9]{40}',source),'Explicit full runtime source commit required'
    load=lambda n:json.loads((private/n).read_text())
    ids=load('curriculum/identity-plan.json')
    # Existing release governance requires one row per assessment mode. An
    # explicit empty placeholder satisfies catalogue shape, never delivery:
    # no policy, items, forms, binding, threshold or attempt contract.
    ids['unconfiguredMastery']={key:str(uuid.uuid5(uuid.NAMESPACE_URL,ids['namespace']+'unconfigured-mastery:'+key)) for key in ['pool','blueprint']}
    metadata=load('model-source-metadata.json')
    registration=load('curriculum/registration.json')
    delivered=[ids['skills'][f'ALG7-U05-S{i:02d}'] for i in range(1,9)]
    representations=delivered[:3]
    functions=delivered[3:4]
    linear=delivered[4:7]
    inverse=delivered[7:]
    all_skills=delivered
    academic=metadata['academic'];assert academic['status']=='active'
    scope={'subjectProgramId':ids['programme'],'curriculumReleaseId':ids['release'],'unitId':ids['unit']}
    common={'schemaVersion':'haiedu-assessment-policy-v5','version':1,**scope,
            'learningModelConfigurationId':ids['model'],'academicMasteryPolicyId':academic['id'],
            'responseTypes':['single_choice','exact_number'],'responseCapabilities':{'exact_number':'haiedu-exact-number-v1'},
            'scoringStrategy':'normalized-item-score-v1','itemWeight':1}
    policies={
      'diagnostic':{**copy.deepcopy(common),'policyKey':'alg7-u05-learning-only-diagnostic-v1','mode':'diagnostic','plannedQuestionCount':8,
                    'hintsAllowed':False,'baselineRequired':False,'maximumCompletedBaselines':1,'questionCountBySkill':{s:1 for s in delivered},
                    'deliveredSkillIds':delivered,'reportingGroups':[{'key':'representations','label':'Սկզբնական ստուգում · գրաֆիկներ և կոորդինատներ','skillIds':representations},{'key':'function_idea','label':'Սկզբնական ստուգում · ֆունկցիա','skillIds':functions},{'key':'linear','label':'Սկզբնական ստուգում · գծային ֆունկցիա','skillIds':linear},{'key':'inverse_supplement','label':'Հակադարձ համեմատականության ծրագրային լրացում','skillIds':inverse}]},
      'practice':{**copy.deepcopy(common),'policyKey':'alg7-u05-learning-only-practice-v1','mode':'practice','plannedQuestionCount':8,
                  'hintsAllowed':True,'baselineRequired':True,'deliveredSkillIds':all_skills,
                  'reportingGroups':[{'key':'representations','label':'Գրաֆիկներ և կոորդինատներ','skillIds':representations},{'key':'function_idea','label':'Ֆունկցիայի գաղափարը','skillIds':functions},{'key':'linear','label':'Գծային ֆունկցիա','skillIds':linear},{'key':'inverse_supplement','label':'Հակադարձ համեմատականության ծրագրային լրացում','skillIds':inverse}]},
    }
    # Reuse a named, pinned neutral baseline explicitly; omit its legacy fixed
    # Diagnostic/Mastery settings rather than importing an 80%/attempt contract.
    baseline=metadata['baseline'];old=baseline['configuration']
    configuration={k:copy.deepcopy(old[k]) for k in ['hinting','mastery','practice','recentRecovery']}
    configuration['recommendation']={'corePolicy':copy.deepcopy(old['recommendation']['corePolicy'])}
    configuration['assessmentPolicyContracts']=list(policies.values())
    files=['supabase/functions/_shared/assessment-policy.mjs','supabase/functions/_shared/governed-learning-runtime.mjs',
           'supabase/functions/_shared/exact-number.mjs','supabase/functions/_shared/analytics-evidence.mjs',
           'supabase/updates/sql/20261128130813_exact_number.sql',
           'supabase/updates/sql/20261201180239_practice_skill_selection.sql']
    files += [f'supabase/functions/{name}/index.ts' for name in [
        'start-learning-session','get-session-item','submit-answer','submit-mastery-answer','get-remediation-help',
        'get-mastery-check-status','get-chapter-mastery-lifecycle','get-student-classes','record-recommendation-event',
        'get-student-dashboard','get-learning-context','manage-content-quality']]
    source_files={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in files}
    for name,expected in source_files.items():
        committed=subprocess.check_output(['git','show',source+':'+name],cwd=ROOT)
        assert hashlib.sha256(committed).hexdigest()==expected,'Runtime source commit does not match working source: '+name
    runtime=metadata['runtimeReference'];assert runtime['id']==ids['runtime']
    assert runtime['sourceFiles']==source_files,'Existing deployed runtime source drift'
    authority={'scope':'Algebra7 Chapter5 inactive content-only draft preparation','ownerDirection':'Prepare draft and focused owned-local integration; no production changes',
               'recordedDate':'2026-12-02','specificPublicationAcceptance':'pending','bankAndMaterialAcceptance':'pending',
               'independentSmeApproved':False,'unseenOrEmpiricalEquivalenceClaim':False,'productionTouched':False}
    tables={
      'runtime_builds':[], # Reuse the existing deployed exact-number-v1 / policy-v5 runtime unchanged.
      'learning_model_configurations':[{'id':ids['model'],'model_key':'algebra7_u05_learning_only_pilot','version_label':'Algebra7 Chapter5 learning-only proposal v1',
        'configuration_kind':'candidate','reference_curriculum_release_id':ids['release'],'source_commit':source,'configuration':configuration,
        'deployment_manifest':{'scope':scope,'baselineReference':{'id':baseline['id'],'label':baseline['version_label'],'fingerprint':baseline['snapshot_fingerprint']},
                              'assessmentModes':['diagnostic','practice'],'masteryAndChapterReview':'not configured','authority':authority},
        'notes':'Explicit proposed technical evidence settings; not Algebra calibration or a full-chapter pass policy. Approved model rows must be inserted only after bounded acceptance; append-only models are never promoted in place.'}],
      'learning_model_runtime_bindings':[{'id':ids['runtimeBinding'],'binding_key':'algebra7_u05_learning_only_pilot','curriculum_release_id':ids['release'],
         'unit_code':'ALG7-U05','learning_model_configuration_id':ids['model'],'runtime_build_id':ids['runtime'],'status':'inactive',
         'notes':'Inactive Chapter5 binding to the existing deployed runtime; no SQL/Edge/browser capability change included.'}],
      'assessment_pools':[], 'assessment_blueprints':[], 'assessment_pool_items':[], 'assessment_blueprint_items':[],
      'assessment_forms':[], 'assessment_form_items':[], 'assessment_pool_curriculum_reconciliations':[],
    }
    items=registration['tables']['items']
    purpose=lambda i:registration['ids']['items'][i['code']]['purpose']
    for mode,p in policies.items():
        pool=ids['pools'][mode];blueprint=ids['blueprints'][mode];members=[i for i in items if purpose(i)==mode]
        tables['assessment_pools'].append({'id':pool,'code':'alg7_u05_learning_only_'+mode,'unit_code':'ALG7-U05','purpose':mode,
            'name':'Հանրահաշիվ 7 · Գլուխ 5 · '+('Սկզբնական ստուգում' if mode=='diagnostic' else 'Վարժություններ'),
            'is_protected':mode=='diagnostic','status':'draft','metadata':{'authority':authority,'baselineScope':'8 questions, one per teaching skill; completion only, no pass mark or full-outcome mastery claim','programmeSupplement':'Five textbook sections decomposed into seven skills plus programme inverse-table supplement; partial evidence only, no new pass/readiness gates'}})
        tables['assessment_blueprints'].append({'id':blueprint,'blueprint_key':'alg7_u05_learning_only_'+mode,'curriculum_release_id':ids['release'],'unit_id':ids['unit'],
            'assessment_pool_id':pool,'purpose':mode,'version_number':1,'status':'draft','selection_policy_version':'explicit-algebra7-learning-only-v1',
            'configuration_snapshot':{'assessmentPolicy':p,'deliveryScope':{'authority':authority,'assessmentModes':['diagnostic','practice'],'masteryAndReview':'unconfigured'}},
            'item_set_fingerprint':digest([{'id':i['id'],'code':i['code'],'version':i['version_no']} for i in members])})
        for i in members:
            tables['assessment_pool_items'].append({'pool_id':pool,'item_id':i['id'],'enabled':True})
            tables['assessment_blueprint_items'].append({'assessment_blueprint_id':blueprint,'item_id':i['id'],'item_code_snapshot':i['code'],
                'item_version_snapshot':i['version_no'],'item_template_id':i['item_template_id'],'template_version_snapshot':1,
                'item_family_id':registration['ids']['items'][i['code']]['family'],'variant_key_snapshot':i['variant_key'],'variant_fingerprint_snapshot':i['variant_fingerprint']})
        families={registration['ids']['items'][i['code']]['family'] for i in members}
        primary_outcomes={r['primary_learning_outcome_id'] for r in registration['tables']['item_family_curriculum_reconciliations'] if r['item_family_id'] in families}
        tables['assessment_pool_curriculum_reconciliations'].append({'reconciliation_id':ids['reconciliation'],'assessment_pool_id':pool,'disposition':'mapping_updated',
              'enabled_item_count':len(members),'covered_skill_count':len({i['skill_id'] for i in members}),
              'covered_item_family_count':len(families),'covered_learning_outcome_count':len(primary_outcomes),
              'rationale':'Bounded learning-only Chapter5 scope. Diagnostic samples all8teaching skills once; Practice covers all8. Representations,function idea,linear functions and the inverse-table supplement report separately; no extension is a new official outcome or pass criterion. No whole-theme completion or protected qualification implied.'})
    for form in ['DA','DB']:
        members=[i for i in items if registration['ids']['items'][i['code']]['form']==form]
        members.sort(key=lambda i:(delivered.index(i['skill_id']),i['code']))
        tables['assessment_forms'].append({'id':ids['forms'][form],'pool_id':ids['pools']['diagnostic'],'code':'alg7_u05_'+form.lower(),'name':'Հանրահաշիվ 7 · սկզբնական ստուգում '+form,
          'form_version':1,'status':'draft','metadata':{'expectedQuestionCount':8,'actualQuestionCount':len(members),'scope':'8teaching skills;1question each; completion only','ownerAcceptance':'pending','protectedQualification':False,'unseenQualification':False,'familiarLowStakesCompletionOnly':True}})
        for slot,i in enumerate(members,1):tables['assessment_form_items'].append({'form_id':ids['forms'][form],'item_id':i['id'],'slot_order':slot,'metadata':{'scope':'ALG7-U05','version':1}})
    held=ids['unconfiguredMastery']
    tables['assessment_pools'].append({'id':held['pool'],'code':'alg7_u05_mastery_unconfigured','unit_code':'ALG7-U05','purpose':'mastery_check',
        'name':'Հանրահաշիվ 7 · յուրացման ստուգումը կազմաձևված չէ','is_protected':True,'status':'draft',
        'metadata':{'available':False,'scope':'Empty structural release-governance placeholder; no deliverable content or policy'}})
    tables['assessment_blueprints'].append({'id':held['blueprint'],'blueprint_key':'alg7_u05_mastery_unconfigured','curriculum_release_id':ids['release'],'unit_id':ids['unit'],
        'assessment_pool_id':held['pool'],'purpose':'mastery_check','version_number':1,'status':'draft','selection_policy_version':'unconfigured-learning-only-v1',
        'configuration_snapshot':{'wholeUnitMasteryAvailable':False,'reason':'Learning-only launch; no Mastery contract or item allocation'},
        'item_set_fingerprint':digest([])})
    counts={name:len(rows) for name,rows in tables.items()}
    complete=registration['diagnosticItems']==16 and counts['assessment_form_items']==16
    if registration['diagnosticItems']:
        assert len([i for i in items if purpose(i)=='diagnostic'])==16,'diagnostic_shortfall_requires_explicit_disposition'
        for form in ['DA','DB']:
            got={s:0 for s in delivered}
            for i in items:
                if registration['ids']['items'][i['code']]['form']==form:
                    assert i['skill_id'] in delivered,'unknown_skill_in_starting_check'
                    got[i['skill_id']]+=1
            assert set(got.values())=={1},'diagnostic_skill_distribution_shortfall'
    proposal={'schemaVersion':'haiedu-algebra7-learning-launch-configuration-v1','date':'2026-12-02','status':'local proposal; no production approval',
      'scope':scope,'ids':ids,'policies':policies,'tables':tables,'counts':counts,'completeCandidateFormsPresent':complete,
      'baselineReference':{'id':baseline['id'],'version':baseline['version_label'],'fingerprint':baseline['snapshot_fingerprint'],'copiedFields':list(configuration.keys())[:-1],
                           'legacyDiagnosticAndMasterySettingsCopied':False,'newAlgebraCalibrationClaimed':False},
      'academicReference':{'id':academic['id'],'role':'Required active lifecycle reference for loading policies only. No Mastery/Review policy or attempt budget is configured; Mastery has an empty structural blueprint solely for existing release governance.'},
      'releaseGovernance':registration['releaseGovernance'],
      'runtimeReference':{'id':ids['runtime'],'newBuildInserted':False,'capabilityDeploymentsIncluded':False,'deployedSourceCommit':runtime['source_commit'],'sourceFilesVerifiedAt':source,'sourceFiles':source_files},
      'publicationInstructions':{'modelRow':'Insert the specifically accepted model as approved only at final publication; do not insert candidate now and mutate immutable rows later.',
                                 'capabilityOrder':['Reuse existing exact-number-v1 / policy-v5 runtime without any capability deployment','Preserve Chapters1/2/3/4 through existing disjoint-unit release governance; verify old sessions/history and all five unit contexts','Obtain exact bank/material and bounded production acceptance before publication'],
                                 'teacherTasks':'8 optional import-ready task definitions; teachers create assignments through the existing route; no tasks precreated for real accounts.',
                                 'structuralMasteryPlaceholder':'Existing release governance requires three mode rows in pilot status. Keep its pool empty, add no assessmentPolicy or policy binding, and verify Mastery starts remain refused; only Diagnostic/Practice are configured.'},
      'authority':authority,'productionTouched':False}
    proposal['proposalSha256']=digest(proposal)
    target=private/'configuration-proposal.json';target.write_text(json.dumps(proposal,ensure_ascii=False,indent=2)+'\n');target.chmod(0o600)
    print(json.dumps({'counts':counts,'completeCandidateFormsPresent':complete,'productionTouched':False}))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('private_directory',type=Path);p.add_argument('--source-commit',required=True);a=p.parse_args();prepare(a.private_directory.resolve(),a.source_commit)
