"""Bounded learner-resource guard probes for an already owned local provider.

No provider, connection target or network action is created here. The driver
supplies normally created fictional learners, real skills and a full mastery
mirror row produced by a real B answer. Positive/fault transactions roll back;
all original guards remain enabled. Temporary trigger/sequence seams are named,
source-bound functional probes and are removed with exact catalogue readback.
"""
from copy import deepcopy
from datetime import date,datetime
from decimal import Decimal
import json
import secrets
from uuid import UUID,uuid4

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

MIRROR='public.student_skill_mastery'
FENCES='private.mastery_form_serialization_fences'
ATTEST='private.ct_learner_row_attestations'
FINAL_BEFORE='zzzzzy_ct_learner_final_before'


def _uuid(value):return str(UUID(str(value)))
def _json(value):
 if isinstance(value,(datetime,date)):return value.isoformat()
 if isinstance(value,Decimal):return str(value)
 raise TypeError('resource_fixture_non_json_value')
def _param(value):return Jsonb(value,dumps=lambda body:json.dumps(body,default=_json))
def _ident(value):return sql.Identifier(*value.split('.'))
def _begin(c):
 c.execute('BEGIN');c.execute("SET LOCAL statement_timeout='6s'");c.execute("SET LOCAL lock_timeout='500ms'")
def _catalogue(database,h):
 with database.connect() as c,c.transaction():return h.core.comparison.baseline.digest(h.core.capture(c))
def _protected(database,h):return h.protected(database)
def _registry(c):
 row=c.execute('SELECT shared_keys,exclusive_keys,transaction_id FROM private.ct_gate_registry WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current()').fetchone()
 return None if row is None else {'sharedKeys':list(row[0]),'exclusiveKeys':list(row[1]),'fullTransactionId':row[2]}
def _clean(c,h):
 count=c.execute('SELECT count(*) FROM private.ct_learner_row_attestations WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current()').fetchone()[0]
 h.require(count==0,'resource_statement_attestations_survived')
 return count

def _shared_only(c,h):
 row=_registry(c);global_key=c.execute("SELECT hashtextextended('haiedu-curriculum-transition-global-writer-v1',0)").fetchone()[0]
 h.require(row is not None and global_key in row['sharedKeys'] and not row['exclusiveKeys'],'resource_write_used_global_exclusive')
 return {'globalShared':True,'globalExclusive':False,'registry':row}

def _mirror(template,student,skill):
 value=deepcopy(template);value['student_id']=student;value['skill_id']=skill;return value

def _insert(c,table,rows,*,conflict=None):
 if not rows:return
 columns=list(rows[0]);assert all(set(row)==set(columns) for row in rows)
 names=sql.SQL(',').join(sql.Identifier(name) for name in columns)
 selected=sql.SQL(',').join(sql.SQL('r.{}').format(sql.Identifier(name)) for name in columns)
 suffix=sql.SQL('')
 if conflict=='nothing':
  keys=('student_id','skill_id') if table==MIRROR else ('fence_kind','entity_id')
  suffix=sql.SQL(' ON CONFLICT({}) DO NOTHING').format(sql.SQL(',').join(map(sql.Identifier,keys)))
 elif conflict=='update':
  if table==MIRROR:suffix=sql.SQL(' ON CONFLICT(student_id,skill_id) DO UPDATE SET mastery_score=EXCLUDED.mastery_score,evidence_count=EXCLUDED.evidence_count,updated_at=EXCLUDED.updated_at')
  else:suffix=sql.SQL(' ON CONFLICT(fence_kind,entity_id) DO UPDATE SET generation=private.mastery_form_serialization_fences.generation+1')
 else:assert conflict is None
 query=sql.SQL('INSERT INTO {}({}) SELECT {} FROM jsonb_populate_recordset(NULL::{},%s::jsonb) WITH ORDINALITY r ORDER BY r.ordinality{}').format(_ident(table),names,selected,_ident(table),suffix)
 c.execute(query,[_param(rows)])

def _positive(database,h,name,operation):
 before=_protected(database,h)
 with database.connect() as c:
  _begin(c)
  try:
   operation(c);_clean(c,h);c.execute('SET CONSTRAINTS ALL IMMEDIATE');_clean(c,h)
   admission=_shared_only(c,h)
  finally:c.execute('ROLLBACK')
 h.require(_protected(database,h)==before,'resource_positive_probe_not_rolled_back:'+name)
 return {'case':name,**admission,'attestationsAfterStatement':0,'attestationsAfterConstraintsImmediate':0,'transactionRolledBack':True}

def _busy(database,h,name,setup,operation):
 before=_protected(database,h);error=None
 with database.connect() as c:
  _begin(c)
  try:
   setup(c);_clean(c,h);operation(c)
  except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
  finally:c.execute('ROLLBACK')
 h.require(error is not None and error['message']=='curriculum_transition_busy','resource_global_refusal_wrong:'+name+':'+str(error))
 h.require(_protected(database,h)==before,'resource_global_refusal_left_mutation:'+name)
 return {'case':name,'error':error,'globalFallbackRefused':True,'applicationRowsUnchanged':True}


def _trigger(c,name,table,body,*,timing='BEFORE',args=()):
 fn='private.'+name
 c.execute(sql.SQL("CREATE FUNCTION {}() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS {}").format(_ident(fn),sql.Literal(body)))
 c.execute(sql.SQL('REVOKE ALL ON FUNCTION {}() FROM PUBLIC,anon,authenticated,service_role').format(_ident(fn)))
 params=sql.SQL(',').join(sql.Literal(str(value)) for value in args)
 c.execute(sql.SQL('CREATE TRIGGER {} {} INSERT OR UPDATE ON {} FOR EACH ROW EXECUTE FUNCTION {}({})').format(sql.Identifier(name),sql.SQL(timing),_ident(table),_ident(fn),params))
 c.execute(sql.SQL('ALTER TABLE {} ENABLE ALWAYS TRIGGER {}').format(_ident(table),sql.Identifier(name)))
 return fn


def _drop_trigger(c,name,table):
 c.execute(sql.SQL('DROP TRIGGER IF EXISTS {} ON {}').format(sql.Identifier(name),_ident(table)))
 c.execute(sql.SQL('DROP FUNCTION IF EXISTS {}()').format(_ident('private.'+name)))


def _late_owner(database,h,table,learners,skills,template):
 before_catalogue=_catalogue(database,h);before_rows=_protected(database,h)
 label=secrets.token_hex(5);name='zzzzzx_resource_stamp_'+label;sequence='private.resource_visits_'+label
 owner='student_id' if table==MIRROR else 'entity_id'
 body="BEGIN PERFORM pg_catalog.nextval("+"'"+sequence+"'::regclass); IF NEW."+owner+"=TG_ARGV[0]::uuid THEN NEW."+owner+"=TG_ARGV[1]::uuid; END IF; RETURN NEW; END;"
 try:
  with database.connect() as c,c.transaction():
   c.execute(sql.SQL('CREATE SEQUENCE {}').format(_ident(sequence)))
   _trigger(c,name,table,body,args=learners)
   names=[r[0] for r in c.execute('SELECT tgname FROM pg_trigger WHERE tgrelid=%s::regclass AND NOT tgisinternal AND tgenabled<>\'D\' AND(tgtype&3)=3 ORDER BY tgname COLLATE "C"',[table])]
   h.require(names.index('000000_ct_gate_before')<names.index(name)<names.index(FINAL_BEFORE)==len(names)-1,'resource_fault_seam_not_between_early_and_final_before')
  error=None
  with database.connect() as c:
   _begin(c)
   try:
    if table==MIRROR:rows=[_mirror(template,learners[0],skills[0]),_mirror(template,learners[1],skills[1])]
    else:rows=[{'fence_kind':'learner','entity_id':person,'generation':1} for person in learners]
    _insert(c,table,rows,conflict='nothing' if table==FENCES else None)
   except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
   finally:c.execute('ROLLBACK')
  with database.connect() as c:visits=c.execute(sql.SQL('SELECT last_value,is_called FROM {}').format(_ident(sequence))).fetchone()
  h.require(error=={'sqlstate':'40001','message':'curriculum_transition_scope_changed'},'late_owner_not_scope_changed:'+str(error))
  h.require(visits==(1,True),'late_owner_reached_later_legitimate_row')
  h.require(_protected(database,h)==before_rows,'late_owner_statement_did_not_fully_rollback')
  return {'relation':table,'twoProposedRows':True,'firstOwnerStampedL1ToL2':True,'laterRowLegitimateL2':True,
   'distinctSkillsAvoidMirrorPkCollision':table==MIRROR,'onConflictDoNothing':table==FENCES,
   'error':error,'fixtureBeforeRowVisits':1,'rejectedBeforeLaterProofCouldBeMinted':True,'applicationRowsRolledBack':True,
   'nontransactionalFixtureVisitCounter':'Owned sequence records first-row visitation only, then is dropped; no application counter or guard is changed.'}
 finally:
  with database.connect() as c,c.transaction():
   _drop_trigger(c,name,table);c.execute(sql.SQL('DROP SEQUENCE IF EXISTS {}').format(_ident(sequence)))
  h.require(_catalogue(database,h)==before_catalogue,'late_owner_fixture_catalogue_not_restored')


def _nested(database,h,learners,skills,template):
 catalogue=_catalogue(database,h);label=secrets.token_hex(5);name='zzzzzx_resource_nested_'+label
 # The inner fence statement is depth2; it must clear only its own proof and
 # leave the caller's depth1 mirror proof for the final AFTER row validation.
 body="""BEGIN
 INSERT INTO private.mastery_form_serialization_fences(fence_kind,entity_id) VALUES('learner',NEW.student_id)
 ON CONFLICT(fence_kind,entity_id) DO UPDATE SET generation=private.mastery_form_serialization_fences.generation+1;
 IF NOT EXISTS(SELECT 1 FROM private.ct_learner_row_attestations a WHERE a.backend_pid=pg_backend_pid()
  AND a.transaction_id=txid_current() AND a.trigger_depth=pg_trigger_depth()
  AND a.relation_name='public.student_skill_mastery'
  AND a.advisory_key=hashtextextended('governed-mastery-form:'||NEW.student_id::text,0))
 THEN RAISE EXCEPTION 'resource_fixture_outer_proof_was_erased'; END IF;
 RETURN NEW; END;"""
 try:
  with database.connect() as c,c.transaction():_trigger(c,name,MIRROR,body,timing='AFTER')
  def existing_counter(c):
   _insert(c,FENCES,[{'fence_kind':'learner','entity_id':learners[0]}]);_clean(c,h)
   _insert(c,MIRROR,[_mirror(template,learners[0],skills[0])])
  return [_positive(database,h,'nestedFenceInsertDepthPreservesOuterMirrorProof',lambda c:_insert(c,MIRROR,[_mirror(template,learners[0],skills[0])])),
   _positive(database,h,'nestedFenceConflictDepthPreservesOuterMirrorProof',existing_counter)]
 finally:
  with database.connect() as c,c.transaction():_drop_trigger(c,name,MIRROR)
  h.require(_catalogue(database,h)==catalogue,'nested_resource_fixture_catalogue_not_restored')


def _nested_same_resource(database,h,learners,skills,template):
 catalogue=_catalogue(database,h);label=secrets.token_hex(5);name='zzzzzx_resource_same_'+label
 columns=list(template);names=sql.SQL(',').join(sql.Identifier(k) for k in columns)
 selected=sql.SQL(',').join(sql.SQL('r.{}').format(sql.Identifier(k)) for k in columns)
 with database.connect() as c:
  insertion=sql.SQL('INSERT INTO public.student_skill_mastery({}) SELECT {} FROM jsonb_populate_record(NULL::public.student_skill_mastery,TG_ARGV[1]::jsonb) r;').format(names,selected).as_string(c)
 body="""BEGIN
 IF NEW.student_id=TG_ARGV[0]::uuid THEN
 """+insertion+"""
 IF NOT EXISTS(SELECT 1 FROM private.ct_learner_row_attestations a WHERE a.backend_pid=pg_backend_pid()
  AND a.transaction_id=txid_current() AND a.trigger_depth=pg_trigger_depth()
  AND a.relation_name='public.student_skill_mastery'
  AND a.advisory_key=hashtextextended('governed-mastery-form:'||NEW.student_id::text,0))
 THEN RAISE EXCEPTION 'resource_fixture_same_table_outer_proof_was_erased'; END IF;
 END IF;
 RETURN NEW; END;"""
 try:
  row=_mirror(template,learners[1],skills[1]);encoded=json.dumps(row,default=_json)
  with database.connect() as c,c.transaction():_trigger(c,name,MIRROR,body,timing='AFTER',args=(learners[0],encoded))
  return _positive(database,h,'nestedSameTableDepth2DoesNotClearDepth1',lambda c:_insert(c,MIRROR,[_mirror(template,learners[0],skills[0])]))
 finally:
  with database.connect() as c,c.transaction():_drop_trigger(c,name,MIRROR)
  h.require(_catalogue(database,h)==catalogue,'same_table_nested_fixture_catalogue_not_restored')


def _two_resource_cte(c,mirror,*,counter_first=False):
 columns=list(mirror);names=sql.SQL(',').join(sql.Identifier(k) for k in columns)
 selected=sql.SQL(',').join(sql.SQL('r.{}').format(sql.Identifier(k)) for k in columns)
 if not counter_first:
  query=sql.SQL("WITH m AS(INSERT INTO public.student_skill_mastery({}) SELECT {} FROM jsonb_populate_record(NULL::public.student_skill_mastery,%s::jsonb) r RETURNING student_id) INSERT INTO private.mastery_form_serialization_fences(fence_kind,entity_id) SELECT 'learner',student_id FROM m ON CONFLICT(fence_kind,entity_id) DO NOTHING").format(names,selected)
  c.execute(query,[_param(mirror)])
 else:
  query=sql.SQL("WITH f AS(INSERT INTO private.mastery_form_serialization_fences(fence_kind,entity_id) VALUES('learner',%s::uuid) RETURNING entity_id) INSERT INTO public.student_skill_mastery({}) SELECT {} FROM jsonb_populate_record(NULL::public.student_skill_mastery,%s::jsonb) r JOIN f ON f.entity_id=r.student_id").format(names,selected)
  c.execute(query,[mirror['student_id'],_param(mirror)])


def qualify_resources(database,*,operated_programme,learner_ids,skill_ids,mirror_template,helpers,shared_entities=None):
 """Run fresh, rolled-back resource probes using one existing owned fixture.

 ``helpers`` exposes ``core``, ``require`` and ``protected(database)``. The
 protected callback must exclude normal gate/attestation bookkeeping while
 retaining all application rows. ``learner_ids`` are two normally created,
 currently empty fictional student profiles distinct from the real answer
 template's owner. ``skill_ids`` are two distinct actual skills. The SQL owner
 performs controlled raw writes to prove mandatory guards, not client authority.
 Call between APPLY cycles: this helper owns a controlled A gate holder; its
 temporary trigger DDL must not run inside another open APPLY transaction.
 No source/helper/product function is replaced and no existing trigger disabled.
 """
 h=helpers;learners=tuple(map(_uuid,learner_ids));skills=tuple(map(_uuid,skill_ids));programme=_uuid(operated_programme)
 h.require(len(learners)==len(set(learners))==2 and len(skills)==len(set(skills))==2,'resource_fixture_two_distinct_people_and_skills_required')
 h.require(isinstance(mirror_template,dict) and {'student_id','skill_id','alpha_evidence','beta_evidence','mastery_score','evidence_count','status','last_attempt_at','updated_at'}<=set(mirror_template),'resource_fixture_real_mirror_template_required')
 template=deepcopy(mirror_template);initial=_protected(database,h);catalogue=_catalogue(database,h)
 with database.connect() as c:
  h.require(c.execute("SELECT count(*) FROM public.profiles WHERE id=ANY(%s::uuid[]) AND role='student' AND account_status='active'",[list(learners)]).fetchone()==(2,),'resource_fixture_people_not_normal_students')
  h.require(c.execute('SELECT count(*) FROM public.skills WHERE id=ANY(%s::uuid[])',[list(skills)]).fetchone()==(2,),'resource_fixture_real_skills_required')
  h.require(c.execute('SELECT count(*) FROM public.student_skill_mastery WHERE student_id=ANY(%s::uuid[])',[list(learners)]).fetchone()==(0,),'resource_fixture_mirror_people_not_fresh')
  h.require(c.execute("SELECT count(*) FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=ANY(%s::uuid[])",[list(learners)]).fetchone()==(0,),'resource_fixture_fence_people_not_fresh')
  if shared_entities is None:
   shared_entities={kind:str(c.execute(sql.SQL('SELECT id FROM {} ORDER BY id LIMIT 1').format(_ident(table))).fetchone()[0]) for kind,table in [('item','public.items'),('form','public.assessment_forms'),('pool','public.assessment_pools')]}
 shared_entities={kind:_uuid(value) for kind,value in shared_entities.items()}
 h.require(set(shared_entities)=={'item','form','pool'},'resource_fixture_shared_entities_required')
 row1=_mirror(template,learners[0],skills[0]);row2=_mirror(template,learners[1],skills[1]);fence1={'fence_kind':'learner','entity_id':learners[0]}
 positives=[];refusals=[]
 with database.connect() as holder:
  _begin(holder);holder.execute('SELECT private.ct_gate_programme(%s,true)',[programme])
  try:
   positives.append(_positive(database,h,'mirrorInsert',lambda c:_insert(c,MIRROR,[row1])))
   def mirror_conflict(c,mode):
    _insert(c,MIRROR,[row1]);_clean(c,h);_insert(c,MIRROR,[row1],conflict=mode)
   positives.append(_positive(database,h,'mirrorConflictUpdate',lambda c:mirror_conflict(c,'update')))
   positives.append(_positive(database,h,'mirrorConflictDoNothing',lambda c:mirror_conflict(c,'nothing')))
   positives.append(_positive(database,h,'multirowTwoLegitimateLearners',lambda c:_insert(c,MIRROR,[row1,row2])))
   def counter(c,mode=None):
    _insert(c,FENCES,[fence1]);_clean(c,h)
    if mode:_insert(c,FENCES,[fence1],conflict=mode)
    generation=c.execute("SELECT generation FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=%s",[learners[0]]).fetchone()[0]
    h.require(generation==(2 if mode=='update' else 1),'resource_guard_changed_original_counter_semantics')
   positives.append(_positive(database,h,'counterInsertDefaultOne',lambda c:counter(c)))
   positives.append(_positive(database,h,'counterConflictUpdateOneIncrement',lambda c:counter(c,'update')))
   positives.append(_positive(database,h,'counterConflictDoNothingNoIncrement',lambda c:counter(c,'nothing')))
   positives.append(_positive(database,h,'twoResourceCteMirrorThenFence',lambda c:_two_resource_cte(c,row1)))
   positives.append(_positive(database,h,'twoResourceCteFenceThenMirror',lambda c:_two_resource_cte(c,row1,counter_first=True)))
   positives.extend(_nested(database,h,learners,skills,template))
   positives.append(_nested_same_resource(database,h,learners,skills,template))
   late=[_late_owner(database,h,MIRROR,learners,skills,template),_late_owner(database,h,FENCES,learners,skills,template)]
   noop=lambda c:None
   refusals.append(_busy(database,h,'mirrorMissingProfile',noop,lambda c:_insert(c,MIRROR,[_mirror(template,str(uuid4()),skills[0])])) )
   refusals.append(_busy(database,h,'mirrorNullStudent',noop,lambda c:_insert(c,MIRROR,[_mirror(template,None,skills[0])])) )
   refusals.append(_busy(database,h,'mirrorNullSkill',noop,lambda c:_insert(c,MIRROR,[_mirror(template,learners[0],None)])) )
   setup_m=lambda c:_insert(c,MIRROR,[row1])
   refusals.append(_busy(database,h,'mirrorDelete',setup_m,lambda c:c.execute('DELETE FROM public.student_skill_mastery WHERE student_id=%s',[learners[0]])))
   refusals.append(_busy(database,h,'mirrorStudentRouting',setup_m,lambda c:c.execute('UPDATE public.student_skill_mastery SET student_id=%s WHERE student_id=%s',[learners[1],learners[0]])))
   refusals.append(_busy(database,h,'mirrorSkillRouting',setup_m,lambda c:c.execute('UPDATE public.student_skill_mastery SET skill_id=%s WHERE student_id=%s',[skills[1],learners[0]])))
   setup_f=lambda c:_insert(c,FENCES,[fence1])
   refusals.append(_busy(database,h,'learnerFenceDelete',setup_f,lambda c:c.execute("DELETE FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=%s",[learners[0]])))
   refusals.append(_busy(database,h,'learnerFenceRouting',setup_f,lambda c:c.execute("UPDATE private.mastery_form_serialization_fences SET entity_id=%s WHERE fence_kind='learner' AND entity_id=%s",[learners[1],learners[0]])))
   refusals.append(_busy(database,h,'learnerFenceMissingProfile',noop,lambda c:_insert(c,FENCES,[{'fence_kind':'learner','entity_id':str(uuid4())}])))
   for kind,entity in shared_entities.items():
    refusals.append(_busy(database,h,'sharedFenceKind_'+kind,noop,lambda c,k=kind,e=entity:_insert(c,FENCES,[{'fence_kind':k,'entity_id':e}])))
   with database.connect() as learner_holder:
    _begin(learner_holder);learner_holder.execute('SELECT private.ct_gate_learner(%s)',[learners[0]])
    try:
     refusals.append(_busy(database,h,'mirrorExistingLearnerKeyBusy',noop,lambda c:_insert(c,MIRROR,[row1])))
     refusals.append(_busy(database,h,'counterExistingLearnerKeyBusy',noop,lambda c:_insert(c,FENCES,[fence1])))
    finally:learner_holder.execute('ROLLBACK')
  finally:holder.execute('ROLLBACK')
 h.require(_protected(database,h)==initial,'resource_qualification_left_application_mutation')
 h.require(_catalogue(database,h)==catalogue,'resource_qualification_catalogue_not_restored')
 with database.connect() as c:
  h.require(c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'resource_qualification_any_attestation_survived')
 return {'positiveStatements':positives,'lateOwnerMultirowRefusals':late,'globalAndLearnerKeyRefusals':refusals,
  'fullApplicationRollbackVerified':True,'exactCatalogueRestored':True,'allResourceAttestationsCleared':True,
  'scope':'Controlled raw-owner resource writes under another programme gate; G-S only, no GLOBAL-X. No scoring algorithm, client write authorization or natural latency acceptance is inferred.'}
