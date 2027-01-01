import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAttemptsMarkup,checkRulesMarkup,pastWorkMarkup,weakSkillNames,workScore} from '../web/course-results.mjs';
import {passed,policy,skills} from './fixtures/course-results.mjs';
const text=html=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const [second,,first]=passed.history;

test('a score is the saved one: deciding score first, points with their unit, the pass from the server only',()=>{
  assert.deepEqual(workScore(second),{text:'8/10 · 80%',percent:80,passed:true,mark:80});
  assert.deepEqual(workScore(first),{text:'5/10 · 50%',percent:50,passed:false,mark:80});
  assert.deepEqual(workScore({mode:'practice',correct:1,answered:8,percent:13}),{text:'1/8 · 13%',percent:13,passed:null,mark:null});
  const points={mode:'mastery_check',correct:1,answered:4,percent:25,result:'failed',assessmentResult:{schemaVersion:'haiedu-assessment-result-v3',groups:[{earned:0,possible:3,percent:0},{earned:0,possible:0,percent:null}]}};
  assert.deepEqual(workScore(points),{text:'0/3 միավոր · 0%',percent:0,passed:false,mark:null});
  assert.equal(workScore({mode:'mastery_check',correct:9,answered:10,percent:90}).passed,null,'a high score without a saved result is not called a pass');
  assert.equal(workScore({mode:'practice',correct:5,answered:5,percent:100,result:'passed'}).passed,null);
  assert.doesNotMatch(JSON.stringify(workScore({mode:'practice',correct:0,answered:2})),/undefined|NaN/);
});
test('weak skills are named only for a failed check, and nothing is invented without the saved list',()=>{
  assert.deepEqual(weakSkillNames(first,skills),[skills[3].nameHy,skills[4].nameHy]);
  assert.deepEqual(weakSkillNames({...first,weakSkillIds:undefined},skills),[]);assert.deepEqual(weakSkillNames({...first,weakSkillIds:null},skills),[]);
  assert.deepEqual(weakSkillNames({...second,weakSkillIds:[skills[3].id]},skills),[]);assert.deepEqual(weakSkillNames({...first,weakSkillIds:['unknown']},skills),[]);
  const old=text(pastWorkMarkup(passed.history.map(({targetSkillId,weakSkillIds,attemptNumber,...work})=>work),{practice:'Վարժանք',mastery_check:'Ստուգում'},skills));
  assert.doesNotMatch(old,/undefined|null|NaN|փորձ|Ամրապնդեք/,'the page also works before the database names the skill');
});
test('names and dates from data are escaped, and a damaged date does not break the list',()=>{
  const html=pastWorkMarkup([{mode:'practice',correct:1,answered:2,percent:50,targetSkillId:'x',completedAt:'"><b>'}],{practice:'Վարժանք'},[{id:'x',nameHy:'<b>Ա</b>'}]);
  assert.doesNotMatch(html,/<b>/);assert.match(html,/&lt;b&gt;Ա/);assert.match(html,/Ամսաթիվը հասանելի չէ/);
  assert.equal(checkAttemptsMarkup([]),'');
});
test('the list folds after eight works, but never to hide a single one',()=>{
  const works=n=>Array.from({length:n},()=>({mode:'practice',correct:1,answered:2,percent:50,completedAt:'2027-01-01T09:00:00Z'}));
  for(const [count,hidden] of [[1,0],[8,0],[9,0],[10,2],[30,22]]){
    const html=pastWorkMarkup(works(count),{practice:'Վարժանք'});
    assert.equal(html.match(/past-work-row/g).length,count,'every work is in the page');
    if(hidden)assert.match(html,new RegExp(`Ցույց տալ ևս ${hidden} աշխատանք`));else assert.doesNotMatch(html,/past-work-more/);
    assert.equal(html.match(/<h3>/g).length,1,'one heading for the one day');
  }
});
test('the short rules come from the saved policy in every format',()=>{
  const lines=(spec,options)=>[...checkRulesMarkup(spec,options).matchAll(/<li>(.*?)<\/li>/g)].map(m=>m[1]);
  assert.deepEqual(lines(policy,{maximumAttempts:3,reviewPrepared:true}),['16 հարց · առանց օգնության։ Արդյունքում հաշվվում է 10 հարցը։','Հանձնելու համար ճիշտ պատասխանեք դրանցից առնվազն 8-ին։','Պահանջվող յուրաքանչյուր հմտությունից՝ առնվազն 1 ճիշտ պատասխան։','Կա 3 փորձ։ Եթե չհանձնեք, հաջորդ փորձից առաջ անցեք կրկնությունը։']);
  assert.deepEqual(lines({status:'configured',questions:28,minimumPercent:80}),['28 հարց · առանց օգնության։','Հանձնելու համար պետք է առնվազն 80%։']);
  const all={...policy,questions:12,questionCountBySkill:{a:12},scoredSkillIds:['a'],minimumCorrectBySkill:{}};
  assert.deepEqual(lines(all),['12 հարց · առանց օգնության։','Հանձնելու համար ճիշտ պատասխանեք առնվազն 10-ին։']);
  assert.match(lines({...policy,minimumCorrectBySkill:{a:1,b:2}})[2],/մանրամասն կանոնները/);
});
