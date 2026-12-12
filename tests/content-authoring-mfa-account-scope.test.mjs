import test from 'node:test';
import assert from 'node:assert/strict';
import {authoringFixture,tick,until} from './fixtures/content-authoring-mfa-scope.mjs';

const changes={account:h=>h.change('B'),signout:h=>h.change(null,2,'SIGNED_OUT'),
 aba:h=>{h.change('B');h.change('A',3);},newSession:h=>h.change('A',3)};
const pendingError=()=>Object.assign(new Error('PRIVATE_MFA_PROVIDER_ERROR'),{code:'unknown_auth_error'});

for(const kind of ['guides','misconceptions']){
 test(`${kind}: held initial session cannot replace an observed newer account`,async()=>{
  const h=await authoringFixture(kind,{holdInitial:true});h.change('B');h.initial();
  const api=await h.loading;await tick();await tick();
  assert.equal(api.ownerId(),h.actorId());
 });
 for(const [change,replace] of Object.entries(changes)){
  test(`${kind}: held factor state cannot reopen UI after ${change}`,async()=>{
   const h=await authoringFixture(kind);h.hold('state');const operation=h.api.start();
   await until(()=>h.pending('state'));replace(h);h.pending('state').resolve();
   await tick();await tick();
   assert.equal(h.dialog().open,false);assert.equal(h.calls.filter(x=>x.name==='enroll').length,0);
   assert.equal(h.calls.filter(x=>x.name==='adopt').length,0);assert.equal(h.message(),'');
   if(kind==='guides')await operation;
  });
 }
 for(const outcome of ['success','error'])test(`${kind}: late verify ${outcome} under B cannot publish A or feedback`,async()=>{
  const h=await authoringFixture(kind),operation=h.api.start();await until(h.ready);
  h.hold('verify');const verification=h.verify();await until(()=>h.pending('verify'));
  h.change('B');if(outcome==='success')h.pending('verify').resolve();else h.pending('verify').reject(pendingError());
  await verification;await tick();
  assert.equal(h.owner(),'B');assert.equal(h.dialog().open,false);
  assert.equal(h.calls.filter(x=>x.name==='adopt').length,0);
  assert.doesNotMatch(h.message(),/PRIVATE_MFA|հաստատված|հաստատվել/);
  assert.equal(h.business.filter(x=>x.body?.action==='approve'||x.body?.action==='publish').length,0);
  if(kind==='guides')await operation;
 });
 test(`${kind}: duplicate verification is suppressed and same-SID refresh preserves current operation`,async()=>{
  const h=await authoringFixture(kind),operation=h.api.start();await until(h.ready);
  h.refresh();await tick();assert.equal(h.dialog().open,true);
  h.hold('verify');const one=h.verify(),two=h.verify();await until(()=>h.pending('verify'));
  assert.equal(h.calls.filter(x=>x.name==='verify').length,1);h.pending('verify').resolve();
  await Promise.all([one,two]);await tick();if(kind==='guides')await operation;
  assert.equal(h.dialog().open,false);assert.equal(h.calls.filter(x=>x.name==='adopt').length,1);
  assert.equal(h.business.filter(x=>x.body?.action==='approve'||x.body?.action==='publish').length,0);
 });
 test(`${kind}: same actor with a new SID clears an open code immediately`,async()=>{
  const h=await authoringFixture(kind),operation=h.api.start();await until(h.ready);
  const input=h.get(kind==='guides'?'mfaVerificationCode':'mcMfaCode');input.value='123456';
  h.change('A',3);assert.equal(h.dialog().open,false);assert.equal(input.value,'');
  assert.equal(h.calls.filter(x=>x.name==='cancel'||x.name==='adopt').length,0);
  if(kind==='guides')await operation;
 });
 test(`${kind}: late enrollment under another account exposes no QR/secret and is not compensated`,async()=>{
  const h=await authoringFixture(kind,{factors:false});h.hold('enroll');const operation=h.api.start();
  await until(()=>h.pending('enroll'));h.change('B');h.pending('enroll').resolve();await tick();await tick();
  assert.equal(h.dialog().open,false);
  assert.equal(h.calls.filter(x=>x.name==='cancel'||x.name==='adopt').length,0);
  assert.equal(h.created.some(x=>x.textContent==='A-SECRET'),false);
  if(kind==='guides')await operation;
 });
}

test('misconception cleanup retains preexisting unverified owned IDs for explicit recovery',async()=>{
 const h=await authoringFixture('misconceptions',{pendingOwned:true});await h.api.start();
 const pending=JSON.parse(h.storage.get('haiedu:misconception-review:pending-factors'));
 assert.equal(pending.length,1);assert.equal(pending[0].id,'A-old-pending');
 assert.equal(h.calls.filter(x=>x.name==='cancel').length,0);await h.api.close();
});

test('guide enrollment cancellation owns only its new factor and never compensates an attempted verification',async()=>{
 for(const attempted of [false,true]){
  const h=await authoringFixture('guides',{factors:false}),operation=h.api.start();
  await until(()=>h.get('completeMfaEnrollmentBtn').listeners.click?.length);
  if(attempted){h.get('mfaEnrollmentCode').value='123456';h.hold('verify');
   const verify=h.get('completeMfaEnrollmentBtn').fire('click');await until(()=>h.pending('verify'));
   h.pending('verify').reject(pendingError());await verify;}
  await h.api.close(false);await operation;
  assert.equal(h.calls.filter(x=>x.name==='cancel').length,attempted?0:1);
 }
});

test('guide same-SID SIGNED_IN revalidation preserves a clean prepared publish while handoff completion is held',async()=>{
 const h=await authoringFixture('guides');
 h.api.prepareWorkflow({guideScope:'skill',guideSourceId:'prepared-guide',authoringVersion:7,
  lifecycleStatus:'review',skillId:'skill-id',skillCode:'QA-SKILL',skillNameHy:'Skill',
  subjectId:'subject-id',subjectNameHy:'Subject',gradeId:'grade-id',gradeLabelHy:'Grade',gradeNumber:7,
  programmes:[],units:[],content:{metadata:{fixture:true}},referenceMetadata:{}});
 const values={specializationCode:'QA_CODE',guideTitleHy:'Prepared title',guideStrategyHy:'Prepared strategy',
  guideHint1Hy:'Prepared first hint',guideHint2Hy:'Prepared second hint',guideWorkedExampleHy:'Prepared example',
  allowedParameterKeys:'qaValue',sourceTitle:'Prepared source',sourceLocator:'Prepared page',sourceUrl:'https://example.invalid/source',sourceNotes:'Prepared notes',previewVariant:'prepared-variant'};
 for(const[id,value]of Object.entries(values))h.get(id).value=value;
 const savedDetail=h.api.detail(),operation=h.api.publish();await until(h.ready);h.hold('handoff');
 const verification=h.verify();await until(()=>h.pending('handoff'));
 await until(()=>h.business.filter(x=>x.body.action==='list').length>=2);await tick();
 assert.equal(h.api.detail(),savedDetail);assert.equal(h.get('guideTitleHy').value,values.guideTitleHy);
 assert.equal(h.business.filter(x=>x.body.action==='get').length,0,'authority revalidation must not reconstruct the pending editor');
 assert.equal(h.business.filter(x=>x.body.action==='publish').length,0,'handoff must settle before the prepared mutation');
 h.pending('handoff').resolve();await verification;await operation;
 const sent=h.business.filter(x=>x.body.action==='publish');assert.equal(sent.length,1);
 assert.equal(sent[0].body.expectedAuthoringVersion,7);assert.equal(sent[0].body.variantId,'prepared-variant');
 assert.equal(sent[0].body.content.titleHy,values.guideTitleHy);assert.equal(sent[0].body.content.hint2Hy,values.guideHint2Hy);
 assert.equal(sent[0].body.referenceMetadata.sourceTitle,values.sourceTitle);
 assert.equal(h.business.filter(x=>x.body.action==='get').length,1,'the explicit postcommit refresh still runs');
});
