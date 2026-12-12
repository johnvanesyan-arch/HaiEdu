"""Small current Sprint18 state for the owned-local recovery orchestration.

No provider/network/SQL operation occurs at import. The parent owns both stacks,
raw snapshots/restore and offline machine-local metadata normalization. Returned
state contains fictional credentials/MFA material: keep it private in memory,
never serialize it into the public report. One revoked source access JWT is
carried only for the parent's fresh-key rejection control, never authorization.
"""
from contextlib import contextmanager
from copy import deepcopy
from datetime import datetime,timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import secrets
import urllib.error
import urllib.request
from uuid import uuid4

from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[2]
SELF='tests/fixtures/sprint18_recovery_state.py'
spec=importlib.util.spec_from_file_location('frozen_promotion_recovery_helpers',ROOT/'tests/curriculum-promotion-integration.py')
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
f,cap,core,require,g,compat,reversal=p.f,p.cap,p.core,p.require,p.g,p.compat,p.reversal
import staging_curriculum_revision as revision
FILES=tuple(dict.fromkeys((*p.FILES,SELF,'tests/fixtures/synthetic-task-documents.mjs')))
INSTALL_ORDER=(*core.preflight.CANDIDATES,core.TRANSITION_SQL,core.ERASURE_SQL,cap.e.PROPOSAL,p.cc.qc.PROPOSAL,f.PROPOSAL,p.PROPOSAL)


def _note(proof,message):
 proof.setdefault('currentStackFixture',{}).setdefault('phases',[]).append(message);print('RECOVERY '+message,flush=True)

def _typed_policy(value,skill):
 result=deepcopy(value)
 if result['mode']=='practice':
  result.update(schemaVersion='haiedu-assessment-policy-v3',responseTypes=['typed_fields'],scoringStrategy='normalized-item-score-v1',
   responseCapabilities={'typed_fields':'haiedu-typed-fields-v1'},itemWeight=1,deliveredSkillIds=[skill],
   reportingGroups=[{'key':'synthetic','label':'Synthetic recovery fixture','skillIds':[skill]}])
 return result

@contextmanager
def _typed_successor():
 """Only new original INSERT parameters change, before any publication."""
 original=revision.seed_assessments;changed={'items':0,'models':0,'blueprints':0,'existingRowsEdited':False};typed=set()
 def seed(connection,school,ids,insert,now,**options):
  require(school['label']=='revision_r2','recovery_unexpected_successor_seed_label')
  def adapt(table,**row):
   if table=='learning_model_configurations':
    model=deepcopy(row['configuration'].obj);model['assessmentPolicyContracts']=[_typed_policy(x,ids['skill']) for x in model['assessmentPolicyContracts']]
    cap.fixture._validate_policies(model['assessmentPolicyContracts']);row['configuration']=Jsonb(model);changed['models']+=1
   elif table=='assessment_blueprints' and row['purpose']=='practice':
    config=deepcopy(row['configuration_snapshot'].obj);config['assessmentPolicy']=_typed_policy(config['assessmentPolicy'],ids['skill']);row['configuration_snapshot']=Jsonb(config);changed['blueprints']+=1
   elif table=='items' and re.search(r'_practice_[0-9]+$',row['code']):
    typed.add(str(row['id']));row['item_type']='typed_fields';row['prompt_hy']='Synthetic recovery text gaps.'
    config=deepcopy(row['config'].obj);config['responseDefinition']=deepcopy(cap.fixture.TYPED_DEFINITION);row['config']=Jsonb(config);changed['items']+=1
   elif table=='item_options' and str(row['item_id']) in typed:return None
   elif table=='item_answer_keys' and str(row['item_id']) in typed:row['answer']=Jsonb(deepcopy(cap.fixture.TYPED_KEY))
   return insert(table,**row)
  return original(connection,school,ids,adapt,now,**options)
 revision.seed_assessments=seed
 try:yield changed
 finally:revision.seed_assessments=original
 require(changed['items']==2 and changed['models']==changed['blueprints']==1,'recovery_typed_successor_seed_scope_changed')

def _logout(stack,tokens):
 for token in tokens.values():
  status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'recovery_fixture_logout_failed')

def _mappings(database,release):
 with database.connect() as c:return p.rows(c,'private.baseline_compatibility_mappings','target_release_id=%s',[release])

def _baseline(database,contexts,baselines):
 with database.connect() as c:
  for context in contexts:
   value=c.execute('SELECT private.scoped_chapter_baseline(%s,%s,%s,%s)::text',[context['studentId'],context['release'],context['unit'],context['enrollment']]).fetchone()[0]
   require(value==baselines[context['studentId']],'recovery_original_native_baseline_not_resolved')

def _raw(base,stack,token,route,body,*,content_type='application/json'):
 require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}',base),'recovery_nonlocal_edge')
 require(route=='manage-teacher-task-student-files','recovery_unreviewed_binary_route')
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*args):return None
 opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
 data=body if isinstance(body,bytes) else json.dumps(body).encode();headers={'apikey':stack['anonToken'],'Content-Type':content_type}
 if token is not None:headers['Authorization']='Bearer '+token
 request=urllib.request.Request(base+'/functions/v1/'+route,method='POST',data=data,headers=headers)
 try:response=opener.open(request,timeout=45)
 except urllib.error.HTTPError as failed:response=failed
 with response:return response.status,response.read()

def _upload(database,base,stack,tokens,context):
 delivery=core.assign_custom_task(base,stack,tokens,context,document=True);content=p.work.erasure.control_pdf();boundary='haiedu-'+secrets.token_hex(16)
 request={'action':'upload','context':reversal.selection(context),'payload':{'id':delivery,'requestId':str(uuid4()),'format':'pdf'}}
 body=('--'+boundary+'\r\nContent-Disposition: form-data; name="request"\r\nContent-Type: application/json\r\n\r\n'+json.dumps(request)+'\r\n--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="synthetic.pdf"\r\nContent-Type: application/pdf\r\n\r\n').encode()+content+('\r\n--'+boundary+'--\r\n').encode()
 status,data=_raw(base,stack,tokens[context['studentId']],'manage-teacher-task-student-files',body,content_type='multipart/form-data; boundary='+boundary)
 require(status==200,'recovery_native_document_upload_failed:'+str(status));asset=json.loads(data)['file'];require(asset['sha256']==hashlib.sha256(content).hexdigest() and asset['bytes']==len(content),'recovery_uploaded_document_metadata_wrong')
 saved=core.custom_call(base,stack,tokens[context['studentId']],'student-work','save',reversal.selection(context),{'id':delivery,'expectedRevision':0,'content':{'kind':'document','fileId':asset['id']}})['work']
 require(saved['state']=='draft','recovery_document_was_submitted')
 with database.connect() as c:
  row=c.execute('SELECT object_path,student_id::text,enrollment_id::text,status FROM public.teacher_task_response_files WHERE id=%s',[asset['id']]).fetchone();require(row is not None and row[1:]==(context['studentId'],context['enrollment'],'ready'),'recovery_uploaded_file_owner_or_state_wrong')
 return {'delivery':delivery,'fileId':asset['id'],'path':'teacher-task-files/'+row[0],'bytes':content,'context':context,'revision':saved['revision']}

def _open_drafts(database,base,stack,record,tokens,contexts):
 workers=[]
 for index,context in enumerate(contexts):
  token=tokens[context['studentId']];started=cap.fixture.launch(base,stack,token,context,'practice');session=started['session']['id'];question=cap.fixture.serve(base,stack,token,session)
  require(question['item']['type']=='typed_fields','recovery_current_practice_not_native_typed')
  draft_body,saved=cap.fixture.save_draft(base,stack,token,session,question,revision=question['draftRevision'])
  delivery=core.assign_custom_task(base,stack,tokens,context);text='Synthetic unfinished recovery text '+str(index)
  written=core.custom_call(base,stack,token,'student-work','save',reversal.selection(context),{'id':delivery,'expectedRevision':0,'content':{'kind':'text','text':text}})['work']
  workers.append({'context':context,'session':session,'question':question,'draftRevision':saved['draftRevision'],'draftResponse':draft_body['response'],'delivery':delivery,'writingRevision':written['revision'],'text':text})
 return workers


def prepare(database,bundle,run,source,private,proof):
 """Install and seed source; return private state, with no open gateway/session."""
 private=Path(private);directory=private/'current-stack-source';directory.mkdir(parents=True,exist_ok=True)
 trace={'httpAttempts':[],'checks':[]};record=p.Record(directory,trace);record.database=database
 proof.setdefault('currentStackFixture',{})['installOrder']=[{'path':name,'sha256':hashlib.sha256((ROOT/name).read_bytes()).hexdigest()} for name in INSTALL_ORDER]
 _note(proof,'install preflight and prepare original two-school source and typed successor')
 with database.connect() as c,c.transaction():
  for name in core.preflight.CANDIDATES:c.execute((ROOT/name).read_text())
  c.execute("NOTIFY pgrst,'reload schema'")
 roles=core.seed_roles(database,assessment_files=True,mastery=True);setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts']
 with _typed_successor() as typed:successor=core.create_successor(database,first)
 target=compat.target_context(first,successor);contexts=[compat.target_context(x,successor) for x in(first,other)]
 admin=p.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
 with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
 # Pending item-version events commit before the guard DDL installer.
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/core.TRANSITION_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
 p.cc.install(database)
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/f.PROPOSAL).read_text());c.execute((ROOT/p.PROPOSAL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
 factory=f.fixture_module().create_first_activation_target(database,roles,first,label='recovery_factory')
 _note(proof,'complete native starting results and old Practice; commit explicit two-school forward mapping')
 tokens={};receipts=[]
 with core.service_runtime(database,bundle,run,source,directory) as base:
  try:
   tokens={account['id']:reversal.signin(database.stack,account) for account in roles['accounts']}
   elevated,factor=f.auth_fixture.elevate_full(database,admin,{'access_token':tokens[admin['id']]});admin_token=elevated['access_token'];tokens[admin['id']]=admin_token;source_admin_session=compat.claims(admin_token)['session_id']
   saved={x['studentId']:reversal.saved_work(base,database.stack,tokens[x['studentId']],x) for x in(first,other)}
   for x in(first,other):core.preflight.finish_practice(base,database.stack,tokens[x['studentId']],saved[x['studentId']]['practice'])
   baselines={student:values['baseline'] for student,values in saved.items()};closed_ids=[item for values in saved.values() for item in(values['baseline'],values['practice'])]
   closed=p.closed_results(database,closed_ids);version=cap.q.p.accepted_version(database,base,database.stack,admin_token,first,target);plans=[core.planned_grant(x,version,baselines[x['studentId']]) for x in(first,other)]
   common=core.scope(first,target,plans);observed=record.ready(base,database.stack,admin_token,common,label='recovery-forward-preview');request=core.commit_payload(common,observed);result=record.http(base,database.stack,admin_token,'commit',request,label='recovery-forward-commit')
   require(result['idempotent'] is False and result['receipt']['counts']['activeContexts']==2,'recovery_forward_not_two_real_contexts');receipts.append({'kind':'forward','payload':request,'result':result})
   _baseline(database,contexts,baselines);mapping_rows=_mappings(database,target['release']);require(len(mapping_rows)==2 and {x['source_session_id'] for x in mapping_rows}==set(baselines.values()) and all(x['status']=='active' and x['version_id']==version['id'] for x in mapping_rows),'recovery_two_active_mappings_wrong')
   _note(proof,'commit separate first-pilot and same-release promotion receipts with intact original gates')
   first_common=f.scope(factory);first_seen=record.ready(base,database.stack,admin_token,first_common,label='recovery-first-preview');first_request=f.payload(first_common,first_seen);first_result=record.http(base,database.stack,admin_token,'commit',first_request,label='recovery-first-commit');receipts.append({'kind':'first_activation','payload':first_request,'result':first_result})
   with database.connect() as c,c.transaction():
    core.insert_fixture_row(c,'curriculum_release_gate_checks',curriculum_release_id=factory['release'],gate_code='external_sme_approved',status='passed',evidence={'synthetic':True,'purpose':'owned local recovery fixture only; no real SME/human/content acceptance'},notes='Synthetic recovery fixture only; human review deferred.',checked_at=datetime.now(timezone.utc))
   promotion_common=p.scope(factory);promotion_seen=record.ready(base,database.stack,admin_token,promotion_common,label='recovery-promotion-preview');promotion_request=p.payload(promotion_common,promotion_seen);promotion_result=record.http(base,database.stack,admin_token,'commit',promotion_request,label='recovery-promotion-commit');receipts.append({'kind':'promotion','payload':promotion_request,'result':promotion_result})
   _note(proof,'save current-target typed Practice, teacher-task text drafts and two real private PDF drafts')
   workers=_open_drafts(database,base,database.stack,record,tokens,contexts);documents=[_upload(database,base,database.stack,tokens,context) for context in contexts]
   history_details={x['studentId']:core.history.history(base,database.stack,tokens[x['studentId']],'detail',{'kind':'session','id':baselines[x['studentId']]})['item'] for x in(first,other)}
   require(p.closed_results(database,closed_ids)==closed,'recovery_preparation_rewrote_original_results');stale_source_token=tokens[first['studentId']]
  finally:_logout(database.stack,tokens)
 with database.connect() as c:
  require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'recovery_source_auth_session_left')
  for table in('private.ct_footprint_permits','private.ct_footprint_mapping_links','private.ct_learner_row_attestations','private.curriculum_transition_scopes'):require(c.execute('SELECT count(*) FROM '+table).fetchone()==(0,),'recovery_source_inflight_residue:'+table)
 proof['currentStackFixture'].update(prepared=True,schools=2,originalBaselines=2,completedOldSessions=4,activeMappings=2,durableReceipts=[x['kind'] for x in receipts],typedSuccessorFixture=typed,unfinishedPractice=2,teacherTaskTextDrafts=2,actualUploadedPrivateDocumentDrafts=2,sourceAuthSessionsClosed=True,gatewayClosedBeforeQuiescence=True)
 return {'roles':roles,'staleSourceToken':stale_source_token,'admin':admin,'mfaFactor':factor,'sourceAdminSessionId':source_admin_session,'sourceContexts':[first,other],'contexts':contexts,'baselines':baselines,'closedIds':closed_ids,'closedRows':closed,'version':version,'mappingRows':mapping_rows,'receipts':receipts,'workers':workers,'documents':documents,'historyDetails':history_details,'objects':[(x['path'],x['bytes']) for x in documents]}


def verify(database,state,bundle,run,source,private,proof):
 """Verify restored state using only freshly signed target credentials."""
 private=Path(private);directory=private/'current-stack-target';directory.mkdir(parents=True,exist_ok=True)
 trace={'httpAttempts':[],'checks':[]};record=p.Record(directory,trace);record.database=database;stack=database.stack
 require(p.closed_results(database,state['closedIds'])==state['closedRows'],'recovery_original_closed_results_not_restored')
 require(_mappings(database,state['contexts'][0]['release'])==state['mappingRows'],'recovery_explicit_mapping_rows_not_restored');_baseline(database,state['contexts'],state['baselines'])
 _note(proof,'fresh restored Auth and actual MFA recover all original durable receipts')
 tokens={};summary={'realRestoredAuth':True,'receiptKinds':[],'originalBaselines':2,'mappingRowsExact':True,'oldPracticeContinuations':0,'teacherTaskTextContinuations':0,'privateDocumentReads':0}
 with core.service_runtime(database,bundle,run,source,directory) as base:
  try:
   tokens={account['id']:reversal.signin(stack,account) for account in state['roles']['accounts']}
   elevated,_=f.auth_fixture.elevate_full(database,state['admin'],{'access_token':tokens[state['admin']['id']]},state['mfaFactor']);admin=elevated['access_token'];tokens[state['admin']['id']]=admin
   require(compat.claims(admin)['session_id']!=state['sourceAdminSessionId'],'recovery_reused_source_auth_session')
   for saved in state['receipts']:
    before=p.protected(database);replayed=record.http(base,stack,admin,'commit',saved['payload'],label='restored-'+saved['kind']+'-receipt')
    require(replayed['idempotent'] and replayed['receipt']==saved['result']['receipt'] and p.protected(database)==before,'recovery_durable_receipt_replay_changed_rows_or_receipt');summary['receiptKinds'].append(saved['kind'])
   _note(proof,'read original histories and enforce reciprocal other-school denials')
   for index,context in enumerate(state['contexts']):
    token=tokens[context['studentId']];other=state['contexts'][1-index]
    detail=core.history.history(base,stack,token,'detail',{'kind':'session','id':state['baselines'][context['studentId']]})['item']
    require(detail==state['historyDetails'][context['studentId']],'recovery_saved_original_history_changed')
    listed=core.history.all_history(base,stack,token,{'enrollmentId':context['enrollment'],'unitId':context['unit']});require(('session',state['baselines'][context['studentId']]) in{(row['kind'],row['id']) for row in listed},'recovery_original_baseline_absent_from_history')
    core.history.history(base,stack,token,'detail',{'kind':'session','id':state['baselines'][other['studentId']]},status=404)
    foreign=core.history.history(base,stack,token,payload={'enrollmentId':other['enrollment'],'unitId':other['unit']});require(foreign['items']==[] and not foreign['hasMore'],'recovery_foreign_enrollment_history_exposed')
   _note(proof,'resume saved target Practice drafts and advance native answers and teacher-task text drafts')
   for index,worker in enumerate(state['workers']):
    context=worker['context'];token=tokens[context['studentId']]
    resumed=p.native(record,base,stack,token,'start-learning-session',{**cap.fixture.selection(context),'mode':'practice'},label='restored-practice-resume-'+str(index));require(resumed.get('resumed') is True and resumed['session']['id']==worker['session'],'recovery_practice_session_replaced')
    question=p.native(record,base,stack,token,'get-session-item',{'sessionId':worker['session']},label='restored-practice-item-'+str(index))
    require(question['sessionItemId']==worker['question']['sessionItemId'] and question['draftRevision']==worker['draftRevision'] and question['responseDraft']==worker['draftResponse'],'recovery_saved_practice_item_or_draft_changed')
    _,saved=cap.fixture.save_draft(base,stack,token,worker['session'],question,revision=worker['draftRevision']);require(saved['draftRevision']==worker['draftRevision']+1,'recovery_practice_draft_not_advanced')
    _,answered=cap.fixture.answer(base,stack,token,worker['session'],question,draft_revision=saved['draftRevision']);require(answered.get('attemptId'),'recovery_old_practice_cannot_answer');summary['oldPracticeContinuations']+=1
    text=worker['text']+' after restore';saved_text=p.custom(record,base,stack,token,context,worker['delivery'],worker['writingRevision'],text,label='restored-teacher-task-text-'+str(index))
    require(saved_text['revision']==worker['writingRevision']+1 and saved_text['state']=='draft' and saved_text['content']=={'kind':'text','text':text},'recovery_teacher_task_text_not_preserved_or_advanced')
    with database.connect() as c:
     row=c.execute('SELECT student_id::text,state,revision,content FROM public.teacher_task_student_work WHERE delivery_id=%s AND enrollment_id=%s',[worker['delivery'],context['enrollment']]).fetchone();require(row==(context['studentId'],'draft',worker['writingRevision']+1,{'kind':'text','text':text}),'recovery_teacher_task_draft_owner_wrong')
     require(c.execute('SELECT count(*) FROM public.teacher_task_submissions WHERE delivery_id=%s',[worker['delivery']]).fetchone()==(0,),'recovery_text_draft_was_submitted')
    summary['teacherTaskTextContinuations']+=1
   _note(proof,'read exact private document bytes through authorized restored learner contexts')
   for index,document in enumerate(state['documents']):
    context=document['context'];token=tokens[context['studentId']];body={'action':'open','context':reversal.selection(context),'payload':{'id':document['delivery'],'fileId':document['fileId']}}
    status,data=_raw(base,stack,token,'manage-teacher-task-student-files',body);require(status==200 and data==document['bytes'],'recovery_private_document_bytes_or_owner_changed')
    other=state['contexts'][1-index];status,_=_raw(base,stack,tokens[other['studentId']],'manage-teacher-task-student-files',{**body,'context':reversal.selection(other)});require(status in(403,404),'recovery_private_document_exposed_to_other_school')
    for endpoint,caller in[('/object/public/',None),('/object/authenticated/',stack['anonToken'])]:
     status,_=core.request(stack['storage'],'GET',endpoint+document['path'],token=caller);require(status in(400,401,403,404),'recovery_private_document_public_or_anonymous')
    summary['privateDocumentReads']+=1
   require(p.closed_results(database,state['closedIds'])==state['closedRows'],'recovery_continuation_rewrote_original_closed_results');require(_mappings(database,state['contexts'][0]['release'])==state['mappingRows'],'recovery_continuation_rewrote_original_mappings');_baseline(database,state['contexts'],state['baselines'])
  finally:_logout(stack,tokens)
 with database.connect() as c:require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'recovery_target_auth_session_left')
 summary.update(originalClosedRowsExact=True,originalNativeBaselinesResolveOnActiveTarget=True,reciprocalHistoryAndFileDenials=True,sourceJwtUsedForAuthorizedCalls=False,freshMfaSession=True,targetAuthSessionsClosed=True,gatewayClosed=True,
  scope='Two-school current-target typed Practice and teacher-task text continuation, two native private PDF drafts, original mapped starting results and three durable receipts. No general upload/media/mode/production recovery acceptance.')
 proof['currentStackFixture']['verified']=summary;_note(proof,'restored current-state functional verification complete; all helper Auth sessions and gateway closed')
 return summary
