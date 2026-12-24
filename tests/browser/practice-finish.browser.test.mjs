// The end of a practice session names the skills answered wrongly, and only when that list is
// complete and already known to the learner. Synthetic replies; no production access.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
const origin='https://practice-finish.test';
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});

async function play(t,{mode='practice',first=1,outcomes=[false,true,false]}={}){
  const context=await browser.newContext({viewport:{width:390,height:844}});t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin||url.pathname.includes('..'))return route.abort();
    if(url.pathname==='/play.html')return route.fulfill({contentType:'text/html',body:`<main id="player"></main><script type="module">
      import {mountLearningPlayer} from './learning-player.mjs';
      const mode=${JSON.stringify(mode)},first=${first},outcomes=${JSON.stringify(outcomes)};let served=0;
      const policy={plannedQuestionCount:8,hintsAllowed:mode==='practice'};
      const supabase={auth:{getSession:async()=>({data:{session:{user:{id:'learner'}}}})},functions:{invoke:async name=>{
        if(name==='get-mastery-check-status')return{data:{eligible:true,requiredSkills:[],assessmentPolicy:policy}};
        if(name==='start-learning-session')return{data:{session:{id:'s',mode},assessmentPolicy:policy}};
        if(name==='get-session-item')return served===outcomes.length?{data:{complete:true,summary:{correct:1,answered:3,percent:33}}}
          :{data:{complete:false,session:{id:'s',mode,position:first+served,total:first+outcomes.length-1},skill:{id:'k'+served,nameHy:'<Skill '+(served%2)+'>'},sessionItemId:'i'+served,item:{id:'q'+served,type:'true_false',promptHy:'Statement',stimulus:{}},remediation:{available:false}}};
        if(name==='submit-answer'||name==='submit-mastery-answer'){const correct=outcomes[served++];return{data:{revealCorrect:mode==='practice',grading:{correct},session:{status:'active'}}};}
        throw Error('Unexpected API '+name);}}};
      mountLearningPlayer({root:document.getElementById('player'),supabase,context:{enrollmentId:'74000000-0000-4000-8000-000000000001',curriculumReleaseId:'74000000-0000-4000-8000-000000000002',unitId:'74000000-0000-4000-8000-000000000003'},mode,skills:[],isCurrent:()=>true,onComplete(){}});
      </script>`});
    try{return route.fulfill({contentType:'text/javascript',body:await readFile(url.pathname==='/learning-player.mjs'&&process.env.PRACTICE_PLAYER_SOURCE_OVERRIDE||new URL('../../web'+url.pathname,import.meta.url))});}
    catch{return route.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(origin+'/play.html');
  for(let n=0;n<outcomes.length;n++){
    await expect(page.locator('#player h2')).toContainText(`${first+n}/`);
    await page.locator('#player input[name=answer]').first().check();await page.locator('#player button[type=submit]').click();
    await page.locator('#player [data-next] button').click();
  }
  await page.getByTestId('session-result').waitFor();assert.deepEqual(errors,[]);
  return page.getByTestId('session-practise-again');
}

test('a whole practice session lists each missed skill once, as text',async t=>{
  const again=await play(t);
  await expect(again.getByRole('heading',{level:3})).toHaveText('Արժե կրկնել այս հմտությունները');
  await expect(again.getByRole('listitem')).toHaveText(['<Skill 0>']);
});
test('no list after a faultless session, a resumed one or a final check',async t=>{
  await expect(await play(t,{outcomes:[true,true]})).toHaveCount(0);
  await expect(await play(t,{first:4})).toHaveCount(0);
  await expect(await play(t,{mode:'mastery_check'})).toHaveCount(0);
});
