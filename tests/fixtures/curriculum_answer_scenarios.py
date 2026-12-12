"""Fictional native answer scenarios for an already owned provider.

No provider, database connection or request is created at import time. Curriculum
rows are transformed only at their original fixture INSERT, before publication;
all real constraints/triggers and learner endpoint logic remain enabled. Existing
fixture modules/files are not edited. This is fixture data, never product type
routing or a claim that every format/mode combination was exercised.
"""
from contextlib import contextmanager
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import re
import subprocess
import urllib.error
import urllib.request

from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[2]
SUPPORTED_NATIVE_FORMATS=('single_choice','true_false','typed_fields','matching','ordering','exact_number')
MODES=('diagnostic','practice','mastery_check','chapter_review')
FORMAT_PROFILE={
 'diagnostic':('single_choice','single_choice'),
 'practice':('typed_fields','matching'),
 'mastery_check':('single_choice','true_false'),
 'chapter_review':('ordering','exact_number'),
}
TYPED_DEFINITION={'schemaVersion':'haiedu-typed-fields-v1','layout':'gap_fill','locale':'en','fields':[
 {'id':'colour','label':'The sky is ____.','maxLength':30},
 {'id':'manner','label':'Please move ____.','maxLength':60}]}
TYPED_KEY={'schemaVersion':'haiedu-typed-fields-v1','fields':{
 'colour':{'accepted':['blue'],'normalization':{'trim':True,'collapseWhitespace':False,'apostrophes':False,'caseMode':'ascii-insensitive'}},
 'manner':{'accepted':['more slowly'],'normalization':{'trim':True,'collapseWhitespace':True,'apostrophes':True,'caseMode':'sensitive'}}}}
MATCHING_DEFINITION={'schemaVersion':'haiedu-matching-v1','locale':'en','cardinality':'one_to_one',
 'sources':[{'id':'red','label':'Red'},{'id':'blue','label':'Blue'}],
 'targets':[{'id':'warm','label':'A warm colour'},{'id':'cool','label':'A cool colour'},{'id':'neutral','label':'A neutral colour'}]}
MATCHING_KEY={'schemaVersion':'haiedu-matching-v1','pairs':{'red':'warm','blue':'cool'}}
ORDERING_DEFINITION={'schemaVersion':'haiedu-ordering-v1','locale':'en','segments':[
 {'id':'a','label':'She'},{'id':'b','label':'is'},{'id':'c','label':'reading.'}]}
ORDERING_KEY={'schemaVersion':'haiedu-ordering-v1','acceptedSequences':[['a','b','c']]}
EXACT_DEFINITION={'schemaVersion':'haiedu-exact-number-v1','locale':'hy','label':'Պատասխան','maxLength':160}
EXACT_KEY={'schemaVersion':'haiedu-exact-number-v1','value':'1/2'}
DEFINITIONS={'typed_fields':TYPED_DEFINITION,'matching':MATCHING_DEFINITION,'ordering':ORDERING_DEFINITION,'exact_number':EXACT_DEFINITION}
KEYS={'typed_fields':TYPED_KEY,'matching':MATCHING_KEY,'ordering':ORDERING_KEY,'exact_number':EXACT_KEY,'true_false':{'value':True}}
SOURCE_CONTRACT_FIXTURES=('tests/fixtures/typed-fields-db.mjs','tests/fixtures/arrangement-db.mjs','tests/fixtures/exact-number-db.mjs')
ENDPOINTS={'start-learning-session','get-session-item','submit-answer','submit-mastery-answer','get-chapter-mastery-lifecycle','get-mastery-check-status','get-remediation-help'}


def require(value,code):
 if not value:raise RuntimeError(code)


def _json(value):return deepcopy(value.obj if isinstance(value,Jsonb) else value)


def _policy(original):
 value=deepcopy(original);types=list(dict.fromkeys(FORMAT_PROFILE[value['mode']]))
 value['responseTypes']=types
 capabilities={name:DEFINITIONS[name]['schemaVersion'] for name in types if name in DEFINITIONS}
 if capabilities:
  value.update(schemaVersion='haiedu-assessment-policy-v5' if 'exact_number' in types else 'haiedu-assessment-policy-v3',
   scoringStrategy='normalized-item-score-v1',responseCapabilities=capabilities,itemWeight=1,
   deliveredSkillIds=list(value.get('questionCountBySkill') or []))
  # Practice/review do not have questionCountBySkill; the caller fills scope.
 return value


def _complete_policy(original,skill):
 value=_policy(original)
 if value['schemaVersion'] not in ('haiedu-assessment-policy-v1',):
  value['deliveredSkillIds']=[skill]
  value['reportingGroups']=[{'key':'synthetic','label':'Synthetic scoped answer fixture','skillIds':[skill]}]
  if value['mode']=='mastery_check':value.update(scoredSkillIds=[skill],readinessSkillIds=[skill])
 return value


def _validate_policies(policies):
 source="import {readAssessmentPolicy} from './supabase/functions/_shared/assessment-policy.mjs';let text='';for await(const c of process.stdin)text+=c;for(const p of JSON.parse(text))readAssessmentPolicy({assessmentPolicy:p},p);"
 subprocess.run(['node','--input-type=module','-e',source],input=json.dumps(policies),text=True,cwd=ROOT,check=True,capture_output=True)


@contextmanager
def seed_native_formats(*,school_label='B'):
 """Temporarily adapt only new B fixture INSERTs before they are published.

 Use around ``core.seed_roles(database, assessment_files=True, mastery=True)``.
 A and its successor remain the original single-choice fixtures. B receives all
 four modes and six real native formats. Plain legacy numeric/audio/task-sets
 are not introduced by this helper. The yielded dictionary contains counts and
 hashes, no actor credentials, source text or learner answers.
 """
 import staging_assessments
 original=staging_assessments.seed_assessments
 proof={'schoolLabel':school_label,'profile':deepcopy(FORMAT_PROFILE),'transformedItemCounts':{},'validatedPolicyModes':[],
  'allOriginalConstraintsAndTriggersEnabled':True,'contentChangedBeforePublicationOnly':True,
  'fixtureContracts':{p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in SOURCE_CONTRACT_FIXTURES}}
 def adapted(connection,school,ids,insert,now,**options):
  if school['label']!=school_label:return original(connection,school,ids,insert,now,**options)
  require(options.get('mastery') is True and not options.get('pilot') and not options.get('learning_only'),'answer_fixture_four_mode_seed_required')
  item_types={}
  def transformed(table,**row):
   if table=='learning_model_configurations':
    model=_json(row['configuration']);contracts=[_complete_policy(v,ids['skill']) for v in model['assessmentPolicyContracts']]
    _validate_policies(contracts);model['assessmentPolicyContracts']=contracts;row['configuration']=Jsonb(model)
    proof['validatedPolicyModes']=sorted(v['mode'] for v in contracts)
   elif table=='assessment_blueprints':
    configuration=_json(row['configuration_snapshot']);configuration['assessmentPolicy']=_complete_policy(configuration['assessmentPolicy'],ids['skill']);row['configuration_snapshot']=Jsonb(configuration)
   elif table=='items':
    match=re.search(r'_(diagnostic|practice|mastery_check|chapter_review)_([0-9]+)$',row['code'])
    require(match is not None,'answer_fixture_item_code_unrecognised')
    mode,ordinal=match.group(1),int(match.group(2));kind=FORMAT_PROFILE[mode][(ordinal-1)%2]
    item_types[str(row['id'])]=kind;row['item_type']=kind
    if kind!='single_choice':row['prompt_hy']={'true_false':'Synthetic statement: this statement is true.','typed_fields':'Synthetic text gaps.','matching':'Synthetic colour matching.','ordering':'Synthetic sentence ordering.','exact_number':'Synthetic exact number: enter one half.'}[kind]
    if kind in DEFINITIONS:row['config']=Jsonb({**_json(row['config']),'responseDefinition':deepcopy(DEFINITIONS[kind])})
    proof['transformedItemCounts'][kind]=proof['transformedItemCounts'].get(kind,0)+1
   elif table=='item_options' and item_types.get(str(row['item_id']))!='single_choice':
    return None
   elif table=='item_answer_keys':
    kind=item_types.get(str(row['item_id']))
    if kind in KEYS:row['answer']=Jsonb(deepcopy(KEYS[kind]))
   return insert(table,**row)
  return original(connection,school,ids,transformed,now,**options)
 staging_assessments.seed_assessments=adapted
 try:yield proof
 finally:staging_assessments.seed_assessments=original


def call(base,stack,token,endpoint,body):
 """The actual signed-in local Edge endpoint; redirects/proxies are refused."""
 require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}',base),'answer_fixture_owned_loopback_required')
 require(endpoint in ENDPOINTS,'answer_fixture_endpoint_not_reviewed')
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*args):return None
 opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
 request=urllib.request.Request(base+'/functions/v1/'+endpoint,method='POST',
  headers={'apikey':stack['anonToken'],'Authorization':'Bearer '+token,'Content-Type':'application/json'},data=json.dumps(body).encode())
 try:response=opener.open(request,timeout=45)
 except urllib.error.HTTPError as failed:response=failed
 with response:return response.status,json.loads(response.read())


def positive(base,stack,token,endpoint,body):
 status,value=call(base,stack,token,endpoint,body)
 require(status==200,'native_'+endpoint+'_refused:'+str(status)+':'+str(value.get('error')))
 return value


def selection(context):
 return {name:context[key] for name,key in [('enrollmentId','enrollment'),('curriculumReleaseId','release'),('unitId','unit')]}


def launch(base,stack,token,context,mode):
 require(mode in MODES,'answer_fixture_mode_invalid')
 value=positive(base,stack,token,'start-learning-session',{**selection(context),'mode':mode})
 require(value.get('session',{}).get('mode')==mode,'answer_fixture_native_mode_not_started')
 return value


def serve(base,stack,token,session):return positive(base,stack,token,'get-session-item',{'sessionId':session})


def response_for(question,*,correct=True):
 """Synthetic expected answer, using presented IDs for stable arrangements.

 These are the fixture's own known answers, never a product grading shortcut or
 lookup of a private key at answer time. Incorrect responses are valid inputs.
 """
 item=question['item'];kind=item['type']
 if kind=='single_choice':
  prefix='Correct ' if correct else 'Other '
  chosen=next((o for o in item['options'] if o['content_hy'].startswith(prefix)),None)
  require(chosen is not None,'answer_fixture_presented_option_missing');return {'value':chosen['option_key']}
 if kind=='true_false':return {'value':bool(correct)}
 definition=item.get('responseDefinition') or {}
 if kind=='typed_fields':return {'schemaVersion':definition['schemaVersion'],'fields':{'colour':' blue ' if correct else 'green','manner':'more   slowly' if correct else 'fast'}}
 if kind=='matching':return {'schemaVersion':definition['schemaVersion'],'pairs':{'red':'warm' if correct else 'cool','blue':'cool' if correct else 'warm'}}
 if kind=='ordering':return {'schemaVersion':definition['schemaVersion'],'sequence':['a','b','c'] if correct else ['c','b','a']}
 if kind=='exact_number':return {'schemaVersion':definition['schemaVersion'],'value':'0,5' if correct else '0,75'}
 raise RuntimeError('answer_fixture_unexpected_public_type:'+str(kind))


def answer_payload(session,question,*,correct=True,draft_revision=None):
 body={'sessionId':session,'sessionItemId':question['sessionItemId'],'itemId':question['item']['id'],
  'response':response_for(question,correct=correct),'responseTimeMs':1200,'hintUsed':False}
 if draft_revision is not None:body['draftRevision']=draft_revision
 return body


def endpoint_for(mode):return 'submit-mastery-answer' if mode=='mastery_check' else 'submit-answer'


def answer(base,stack,token,session,question,*,correct=True,draft_revision=None):
 mode=question['session']['mode'];body=answer_payload(session,question,correct=correct,draft_revision=draft_revision)
 value=positive(base,stack,token,endpoint_for(mode),body);require(value.get('attemptId') is not None,'answer_fixture_attempt_not_created')
 return body,value


def save_draft(base,stack,token,session,question,*,correct=True,revision=0):
 require(question['item']['type'] in DEFINITIONS,'answer_fixture_format_has_no_response_draft')
 body={**answer_payload(session,question,correct=correct,draft_revision=revision),'saveDraft':True}
 value=positive(base,stack,token,endpoint_for(question['session']['mode']),body)
 require(value.get('draftRevision')==revision+1,'answer_fixture_draft_revision_not_advanced')
 return body,value


def sql_payload(body,mode):
 """Exact Edge native payload sent to service_governed_learning_operation.

 This deliberately retains sessionId, saveDraft and draftRevision when present;
 the actual route adds expectedMode even when its value is JSON null.
 """
 require(mode in MODES,'answer_fixture_mode_invalid')
 return {**deepcopy(body),'expectedMode':'mastery_check' if mode=='mastery_check' else None}


def sql_operation(connection,student_id,auth_session_id,session,action,body,mode):
 """Actual service-role RPC for a caller-owned rollback control transaction."""
 require(action in ('answer','draft'),'answer_fixture_sql_action_invalid')
 connection.execute('SET LOCAL ROLE service_role')
 return connection.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',
  [student_id,auth_session_id,session,action,Jsonb(sql_payload(body,mode))]).fetchone()[0]


def prepare_pending(base,stack,token,context,mode,*,answer_before=0,correct_before=True):
 """Start/serve before APPLY; optionally answer prior questions normally.

 Returns a currently exposed pending question. This never fabricates a learner
 session/item/exposure or calls launch/serve while another APPLY is held.
 """
 require(isinstance(answer_before,int) and 0<=answer_before<=8,'answer_fixture_preparation_bound')
 started=launch(base,stack,token,context,mode);session=started['session']['id'];history=[]
 for _ in range(answer_before):
  question=serve(base,stack,token,session);require(not question.get('complete'),'answer_fixture_completed_too_early')
  body,result=answer(base,stack,token,session,question,correct=correct_before)
  history.append({'request':body,'response':result})
 question=serve(base,stack,token,session);require(not question.get('complete'),'answer_fixture_no_pending_question')
 return {'mode':mode,'sessionId':session,'started':started,'question':question,'priorAnswers':history,
  'endpoint':endpoint_for(mode),'publicType':question['item']['type'],
  'answerPayload':answer_payload(session,question),'finalExposedItem':question['session']['position']==question['session']['total']}


def prepare_final(base,stack,token,context,mode,*,correct_before=True):
 """Prepare the actual final exposed question from the served public totals."""
 pending=prepare_pending(base,stack,token,context,mode);prior=[]
 for _ in range(8):
  question=pending['question']
  if question['session']['position']==question['session']['total']:
   pending['priorAnswers']=prior;pending['finalExposedItem']=True;return pending
  body,result=answer(base,stack,token,pending['sessionId'],question,correct=correct_before);prior.append({'request':body,'response':result})
  question=serve(base,stack,token,pending['sessionId']);require(not question.get('complete'),'answer_fixture_completion_before_final_exposure')
  pending.update(question=question,publicType=question['item']['type'],answerPayload=answer_payload(pending['sessionId'],question))
 raise RuntimeError('answer_fixture_final_preparation_bound_exceeded')


def complete_mode(base,stack,token,context,mode,*,correct=True):
 """Normal bounded native prerequisite progression, entirely outside APPLY."""
 started=launch(base,stack,token,context,mode);session=started['session']['id'];records=[]
 for ordinal in range(12):
  question=serve(base,stack,token,session)
  if question.get('complete'):
   return {'sessionId':session,'mode':mode,'answers':records,'completion':question}
  use_correct=correct[ordinal] if isinstance(correct,(tuple,list)) else correct
  body,result=answer(base,stack,token,session,question,correct=use_correct)
  records.append({'request':body,'response':result,'publicType':question['item']['type']})
 raise RuntimeError('answer_fixture_completion_bound_exceeded')


def lifecycle(base,stack,token,context):
 return positive(base,stack,token,'get-chapter-mastery-lifecycle',{**selection(context),'mode':'mastery_check'})


def snapshot(connection,student,session):
 """Read complete affected native rows; never strips fields or identities.

 The importing driver can compare before/after deltas and explicitly map only
 the known newly generated attempt/audit IDs and actual clock fields. Existing
 unrelated rows remain present, so replay equality is a full-state assertion.
 """
 from psycopg import sql
 filters={
  'public.learning_sessions':('id',session),
  'public.learning_session_items':('session_id',session),
  'public.attempts':('learning_session_id',session),
  'public.student_skill_mastery_by_release':('student_id',student),
  'public.student_skill_mastery':('student_id',student),
  'public.student_item_exposure_events':('student_id',student),
  'private.learning_answer_receipts':('session_id',session),
  'private.learning_session_item_option_orders':('session_id',session),
  'public.learning_response_drafts':('student_id',student),
  'public.recommendation_events':('student_id',student),
  'public.mastery_check_attempts':('learning_session_id',session),
  'public.chapter_mastery_states':('student_id',student),
  'public.chapter_review_sessions':('learning_session_id',session),
 }
 result={}
 for table,(field,value) in filters.items():
  q=sql.SQL('SELECT to_jsonb(r) FROM {} r WHERE {}=%s ORDER BY to_jsonb(r)::text COLLATE "C"').format(sql.Identifier(*table.split('.')),sql.Identifier(field))
  result[table]=[row[0] for row in connection.execute(q,[value])]
 result['private.mastery_form_serialization_fences']=[row[0] for row in connection.execute("SELECT to_jsonb(r) FROM private.mastery_form_serialization_fences r WHERE fence_kind='learner' AND entity_id::text=%s ORDER BY to_jsonb(r)::text COLLATE \"C\"",[student])]
 result['public.chapter_review_requirements']=[row[0] for row in connection.execute('''SELECT to_jsonb(r) FROM public.chapter_review_requirements r
  WHERE chapter_mastery_state_id IN(SELECT id FROM public.chapter_mastery_states WHERE student_id=%s)
  ORDER BY to_jsonb(r)::text COLLATE "C"''',[student])]
 return result


def counts(rows):return {table:len(values) for table,values in rows.items()}


def describe_coverage():
 return {'nativeModesPrepared':list(MODES),'nativeFormatProfile':deepcopy(FORMAT_PROFILE),
  'formatsIntroduced':list(SUPPORTED_NATIVE_FORMATS),'formatModeCrossProductClaimed':False,
  'exclusions':['legacy numeric/unbound sessions','assessed audio/playback evidence','shared task-set stimulus/media'],
  'scope':'Real pre-served native answers and drafts only; source curriculum INSERT transformation is setup before publication, not scoring or provenance bypass.'}
