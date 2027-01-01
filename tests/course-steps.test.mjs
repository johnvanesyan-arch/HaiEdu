import test from 'node:test';
import assert from 'node:assert/strict';
import {courseModes,courseSteps,missingStepNotes,nextStepText,stepStatus} from '../web/course-steps.mjs';
import {skillStatus} from '../web/student-course-presentation.mjs';

// The availability rule of the course page before the next-step redesign, kept verbatim as
// the reference: the redesign may change presentation, never what a student can open. One stated difference: a review is
// offered only in the states where the server starts one.
function previouslyOpen(mode,data,baselineKind) {
  const active=data.activeSession,spec=data.modes[mode];
  const enabled=spec?.status==='configured'||spec?.status==='registered_legacy';
  const locked=mode!=='diagnostic'&&!data.practiceAccess.unlocked,done=mode==='diagnostic'&&data.baseline;
  if(mode==='diagnostic'&&['recognized','unavailable'].includes(baselineKind))return false;
  const masteryReady=data.skills.some(s=>s.requiredForReadiness!==false)&&data.skills.filter(s=>s.requiredForReadiness!==false).every(s=>s.ready===true);
  const state=data.lifecycle?.state,retryReady=/^mastery_retry_\d+_ready$/.test(state??''),reviewRequired=/^review_required_attempt_\d+$/.test(state??'');
  const masteryBlocked=mode==='mastery_check'&&!active&&(reviewRequired||(!retryReady&&!masteryReady));
  const final=['mastery_passed','mastery_failed_final'].includes(state);
  const reviewClosed=mode==='chapter_review'&&!reviewRequired&&!final;
  return !(Boolean(active)||!enabled||locked||done||reviewClosed||(mode==='mastery_check'&&(masteryBlocked||final)));
}
const spec=(status='configured')=>({status,questions:8,hintsAllowed:true});
const skillSets=[[],[{ready:true}],[{ready:true},{ready:false}],[{ready:null}],[{ready:true},{ready:false,requiredForReadiness:false}],[{ready:true,requiredForReadiness:false}]];
const states=[null,'practice_open','review_required_attempt_1','mastery_retry_2_ready','mastery_passed','mastery_failed_final'];

test('every combination opens exactly what the previous course page opened, and the next step is always one of them',()=>{
  let compared=0;const seen=new Set();
  for(const skills of skillSets)for(const state of states)for(const unlocked of [true,false])for(const baseline of [null,{correct:6,answered:8,percent:75}])
    for(const activeSession of [null,{mode:'practice'}])for(const kind of ['native','previous','recognized','unavailable'])for(let mask=0;mask<16;mask++)for(const status of ['configured','registered_legacy']) {
      const modes=Object.fromEntries(courseModes.map((mode,n)=>[mode,mask&(1<<n)?spec(status):{status:'unconfigured'}]));
      const data={modes,skills,practiceAccess:{unlocked},baseline,activeSession,lifecycle:state?{state,attemptsUsed:1}:null,maximumAttempts:3,history:[]};
      const view=courseSteps(data,kind);
      for(const mode of courseModes){assert.equal(view.steps[mode].available,previouslyOpen(mode,data,kind),JSON.stringify({mode,state,unlocked,kind,mask,skills}));compared++;}
      if(view.next&&view.next!=='finished')assert.equal(view.steps[view.next].available,true,'The next step is never a closed one');
      if(!view.next&&!activeSession)assert.deepEqual(courseModes.filter(mode=>view.steps[mode].available&&mode!=='chapter_review'),[],'Open work is always offered');
      if(activeSession)assert.equal(view.next,null);
      seen.add(view.next);
      if(view.next){const text=nextStepText(view,data);assert.ok(text.title);assert.equal(Boolean(text.action),view.next!=='finished');assert.doesNotMatch(JSON.stringify(text),/undefined|null|NaN/);}
      for(const step of Object.values(view.steps))if(!step.missing&&!step.attributed)assert.doesNotMatch(stepStatus(step,view,data),/undefined|null|NaN/);
    }
  assert.ok(compared>70000);assert.deepEqual([...seen].map(String).sort(),['chapter_review','diagnostic','finished','mastery_check','null','practice'].sort());
});

test('a missing final check is one sentence that also covers its review; other gaps are named',()=>{
  const labels={diagnostic:'Ախտորոշիչ',practice:'Վարժանք',mastery_check:'Յուրացման ստուգում',chapter_review:'Գլխի կրկնություն'};
  const notes=(...configured)=>missingStepNotes(courseSteps({modes:Object.fromEntries(configured.map(mode=>[mode,spec()])),skills:[],practiceAccess:{unlocked:false}}),labels);
  assert.deepEqual(notes('diagnostic','practice'),['Այս բաժնի յուրացման ստուգումը դեռ պատրաստ չէ։']);
  assert.deepEqual(notes('diagnostic','practice','mastery_check'),['Գլխի կրկնություն՝ դեռ պատրաստ չէ։']);
  assert.deepEqual(notes(...courseModes),[]);
});

test('skill rows separate not started, withheld, scored without readiness and strengthening',()=>{
  const untouched=skillStatus({nameHy:'S',ready:false,mastery:null});
  assert.match(untouched.badge,/Դեռ չի սկսվել/);assert.equal(untouched.evidence,'');
  assert.match(skillStatus({nameHy:'S',ready:null,mastery:null}).badge,/Դեռ չի սկսվել/);
  assert.deepEqual(skillStatus({nameHy:'S',ready:null,mastery:null},true),{evidence:'',badge:'',started:false,group:'',state:''},'Withheld is not "not started"');
  const scored=skillStatus({nameHy:'S',ready:null,mastery:{percent:86,evidenceCount:6,status:'secure'}});
  assert.match(scored.evidence,/86% · 6 պատասխան/);assert.equal(scored.badge,'','No "no data" label beside a real score');
  // Only the server's own readiness puts a skill in the ready group; a high score never does.
  assert.equal(scored.group,'practise');assert.equal(untouched.group,'unstarted');
  assert.equal(skillStatus({nameHy:'S',ready:true,mastery:{percent:86,evidenceCount:6,status:'secure'}}).group,'ready');
  assert.match(skillStatus({nameHy:'S',ready:null,mastery:{percent:50,evidenceCount:2,status:'insufficient_evidence'}}).badge,/Դեռ քիչ պատասխաններ/);
  assert.match(skillStatus({nameHy:'S',ready:false,mastery:{percent:58,evidenceCount:4,status:'developing'}}).badge,/Ամրապնդում է պետք/);
});

test('the next step names the required skill that is nearest to ready, only while the check waits for skills',()=>{
  const skill=(id,answersNeeded,extra={})=>({id,nameHy:'Հմտություն '+id,ready:false,answersNeeded,...extra});
  const skills=[skill('a',3),skill('b',1,{requiredForReadiness:false}),skill('c',2),skill('d',2),{id:'e',nameHy:'E',ready:true,answersNeeded:0}];
  const data=(extra={})=>({modes:Object.fromEntries(courseModes.map(mode=>[mode,spec()])),skills,practiceAccess:{unlocked:true},baseline:{correct:6,answered:8},history:[],activeSession:null,lifecycle:null,...extra});
  const view=courseSteps(data());
  assert.deepEqual(view.needed.map(s=>s.id),['c','d','a'],'nearest first, equal ones in the unit order, optional and ready ones left out');
  const text=nextStepText(view,data());
  assert.equal(text.skillId,'c');assert.match(text.title,/«Հմտություն c»/);assert.match(text.description,/առնվազն ևս 2 հարցի/);assert.match(text.description,/1 հմտություն 4-ից/);
  assert.deepEqual(courseSteps(data({activeSession:{mode:'practice'}})).needed.map(s=>s.id),['c','d','a'],'the list does not change shape while practice is open');
  for(const state of ['review_required_attempt_1','mastery_retry_2_ready','mastery_passed','mastery_failed_final'])assert.deepEqual(courseSteps(data({lifecycle:{state}})).needed,[],state);
  assert.deepEqual(courseSteps(data({practiceAccess:{unlocked:false},baseline:null})).needed,[]);
  assert.deepEqual(courseSteps(data({modes:{...data().modes,mastery_check:{status:'unconfigured'}}})).needed,[]);
  assert.deepEqual(courseSteps(data({skills:skills.map(s=>({...s,ready:null,answersNeeded:null}))})).needed,[]);
  const without=data({skills:skills.map(({answersNeeded,...s})=>s)}),plain=nextStepText(courseSteps(without),without);
  assert.equal(plain.skillId,undefined);assert.doesNotMatch(JSON.stringify(plain),/undefined|null|NaN|առնվազն/);
});
test('the next unit is offered only after the check is passed, and a review only when one can start',()=>{
  const skills=[{id:'a',nameHy:'Ա',ready:true}],nextUnit={unitTitleHy:'Հաջորդ <b>բաժին</b>'};
  const data=state=>({modes:Object.fromEntries(courseModes.map(mode=>[mode,spec()])),skills,practiceAccess:{unlocked:true},baseline:{correct:6,answered:8},history:[],activeSession:null,lifecycle:state?{state,attemptsUsed:1}:null,maximumAttempts:3});
  const text=(state,options)=>nextStepText(courseSteps(data(state)),data(state),options);
  assert.equal(text('mastery_passed',{nextUnit}).action,'Բացել՝ Հաջորդ <b>բաժին</b>');
  assert.equal(text('mastery_passed',{nextUnit}).description,'Կարող եք անցնել հաջորդ գլխին կամ շարունակել աշխատանքը այս բաժնում։');
  assert.ok(!text('mastery_passed').action);assert.ok(!text('mastery_failed_final',{nextUnit}).action);
  for(const [state,open] of [[null,false],['mastery_retry_2_ready',false],['review_required_attempt_2',true],['review_required_attempt_3',true],['mastery_passed',true],['mastery_failed_final',true]]){
    const view=courseSteps(data(state));assert.equal(view.steps.chapter_review.available,open,String(state));
    if(!open)assert.equal(stepStatus(view.steps.chapter_review,view,data(state)),'Բացվում է ստուգման փորձից հետո');
  }
});
