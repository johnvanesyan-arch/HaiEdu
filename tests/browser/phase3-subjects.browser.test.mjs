// Use YEAR_COMPILED=1 after npm run build:web to test bundled pages. Real learning
// handlers and fixture SQL. The identities, storage and item text are synthetic.
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {acceptanceFixture,href,id,compile} from '../fixtures/learning-acceptance.mjs';
import {installV2,chapterShape,makeReady,launch,finish} from '../fixtures/assessment-v2-db.mjs';
import {installTyped,configureTyped,blueprintId} from '../fixtures/typed-fields-db.mjs';
import {installArrangement} from '../fixtures/arrangement-db.mjs';
import {installExactNumber,configureExactNumber} from '../fixtures/exact-number-db.mjs';
import {assessedFixture} from '../fixtures/assessed-audio-db.mjs';
import {createLearningAudioHandler} from '../../supabase/functions/_shared/learning-audio-handler.mjs';

let server,browser;
before(async()=>{
  const compiled=process.env.YEAR_COMPILED==='1';
  if(compiled){
    const manifest=file=>JSON.parse(readFileSync(file,'utf8'));
    assert.equal(manifest('dist-web/asset-manifest.json').buildId,manifest('web-build/current.json').buildId);
  }
  server=await serveWeb(compiled?'dist-web':'web');
  browser=await chromium.launch();
});
after(async()=>{await browser?.close();await server?.close()});

async function learner(t){
  const f=await acceptanceFixture();
  t.after(()=>f.close());
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[])});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==server.origin){errors.push('Nonlocal request');return route.abort()}
    if(!url.pathname.startsWith('/_learning/'))return route.continue();
    const name=url.pathname.split('/').at(-1);
    const reply=name==='get-learning-audio'?await f.audio(req.postDataJSON()):await f.request(name,req.postDataJSON());
    return route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
  });
  await page.addInitScript('('+function(install,actorId){
    const client=window.__haieduSupabaseClient=install({actorId});
    const other=client.functions.invoke;
    const names=['get-student-classes','get-student-dashboard','start-learning-session','get-session-item',
      'submit-answer','submit-mastery-answer','get-mastery-check-status','get-chapter-mastery-lifecycle','get-learning-audio'];
    client.functions.invoke=async(name,options)=>{
      if(!names.includes(name))return other(name,options);
      const reply=await fetch('/_learning/'+name,{method:'POST',body:JSON.stringify(options.body)});
      const data=reply.headers.get('content-type')==='application/octet-stream'?await reply.blob():await reply.json();
      return reply.ok?{data,response:reply}:{error:{...data,status:reply.status}};
    };
  }.toString()+')('+installStudentHomeFixture.toString()+',"'+id(10)+'")');
  await installV2(f.db);
  const player=page.locator('#learningPlayer');
  const visit=async(action='diagnostic')=>{
    await page.goto(server.origin+href(0,action));
    await expect(page.locator('#courseContent')).toBeVisible();
  };
  const submit=player.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true});
  const next=player.getByRole('button',{name:'Հաջորդը',exact:true});
  const attempts=async()=>(await f.db.query('select response,score from attempts')).rows;
  return {page,player,f,db:f.db,visit,submit,next,attempts};
}

async function layout(page,stage){
  for(const [width,text] of [[1280,100],[1280,200],[390,100],[320,200]]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(size=>document.documentElement.style.fontSize=size+'%',text);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=1,stage+' '+width+' at '+text+'% overflows by '+overflow);
    if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR)
      await page.locator('#learningPlayer').screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/phase3-'+stage+'-'+width+'-'+text+'.png'});
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
}

test('Algebra response path restores a draft and credits equivalent fractions and comma decimals',async t=>{
  const {page,db,visit,player,submit,next,attempts}=await learner(t);
  await installTyped(db);
  await installArrangement(db);
  await installExactNumber(db);
  await configureExactNumber(db);
  await visit();
  const input=player.locator('[data-exact-number]');
  await input.fill('1/');
  await expect(player.locator('[data-draft-status]')).toHaveText('Սևագիրը պահպանված է։');
  await page.reload();
  await expect(input).toHaveValue('1/');
  await layout(page,'algebra');
  await input.fill('1/0');
  await submit.click();
  await expect(player.locator('#exactNumberError')).toContainText('փորձ չի օգտագործվել');
  assert.equal((await attempts()).length,0);
  for(const value of ['0,5','2/4','−2/−4']){
    await input.fill(value);
    await submit.press('Enter');
    await next.click();
  }
  await expect(player).toContainText('100%');
  assert.deepEqual((await attempts()).map(a=>Number(a.score)),[1,1,1]);
});

test('Armenian typed fields retain Armenian input through reload and score only the declared spelling',async t=>{
  const {page,db,visit,player,submit,next,attempts}=await learner(t);
  await installTyped(db);
  await configureTyped(db);
  const schemaVersion='haiedu-typed-fields-v1';
  const definition={schemaVersion,locale:'hy',layout:'gap_fill',fields:[
    {id:'noun',label:'Գոյականը',maxLength:30},{id:'verb',label:'Դերբայը',maxLength:30}]};
  const normalization={trim:true,collapseWhitespace:false,apostrophes:false,caseMode:'sensitive'};
  const key={schemaVersion,fields:{noun:{accepted:['արևը'],normalization},verb:{accepted:['շողում'],normalization}}};
  const items='select item_id from assessment_blueprint_items where assessment_blueprint_id=$1';
  await db.query(`update items set prompt_hy='«Հիմա արևը շողում է» նախադասությունից արտագրի՛ր գոյականը և դերբայը։',
    config=jsonb_build_object('responseDefinition',$2::jsonb) where id in (${items})`,
    [blueprintId(0,'diagnostic'),JSON.stringify(definition)]);
  await db.query(`update item_answer_keys set answer=$2 where item_id in (${items})`,[blueprintId(0,'diagnostic'),JSON.stringify(key)]);
  await visit();
  const noun=player.locator('[data-typed-field=noun]'),verb=player.locator('[data-typed-field=verb]');
  await noun.fill(' արևը ');
  await noun.press('Tab');
  await expect(verb).toBeFocused();
  await page.keyboard.insertText('շողում');
  await expect(player.locator('[data-draft-status]')).toHaveText('Սևագիրը պահպանված է։');
  await page.reload();
  await expect(noun).toHaveValue(' արևը ');
  await expect(verb).toHaveValue('շողում');
  await layout(page,'armenian');
  await submit.press('Enter');
  await next.click();
  for(const value of ['Արևը','արևը']){
    await noun.fill(value);
    await verb.fill('շողում');
    await submit.press('Enter');
    await next.click();
  }
  await expect(player.getByRole('button',{name:'Թարմացնել արդյունքները'})).toBeVisible();
  assert.deepEqual((await attempts()).map(a=>Number(a.score)).sort(),[0.5,1,1]);
  assert.equal((await db.query('select count(*)::int n from learning_response_drafts')).rows[0].n,0);
});

test('English listening recovers a paused recording and offers an unscored exit after storage loss',async t=>{
  const {page,f,db,player,visit,submit,attempts}=await learner(t);
  await installTyped(db);
  await installArrangement(db);
  await installExactNumber(db);
  const {bytes}=await assessedFixture(db,{durationMs:3000});
  let offline=false;
  f.admin.storage={
    getBucket:async()=>({data:{public:false}}),
    from:()=>({download:async()=>offline?{error:{message:'Synthetic outage'}}:{data:new Blob([bytes],{type:'audio/wav'})}})
  };
  const {hasActiveLiveSession}=compile(readFileSync('supabase/functions/_shared/auth.ts','utf8'),{},['hasActiveLiveSession']);
  const handle=createLearningAudioHandler({createAdmin:()=>f.admin,hasActiveLiveSession,env:{url:'https://fixture.invalid',key:'fixture-only'}});
  f.audio=body=>handle(new Request('https://fixture.invalid/audio',{method:'POST',body:JSON.stringify(body),
    headers:{Authorization:'Bearer '+f.defaultToken,'Content-Type':'application/json'}}));
  const start=player.locator('[data-audio-play]'),audio=player.locator('audio');
  const play=async()=>{
    await start.click();
    await expect(audio).toHaveAttribute('src',/^blob:/);
    await start.click();
  };
  await visit();
  await expect(player.locator('[data-audio-questions] > li')).toHaveCount(3);
  await expect(submit).toBeDisabled();
  await layout(page,'english');
  await play();
  const state=async()=>(await db.query('select position_ms,completed_plays from learning_assessed_audio')).rows[0];
  await expect.poll(async()=>(await state())?.position_ms??0).toBeGreaterThanOrEqual(500);
  await player.getByRole('button',{name:'Դադարեցնել',exact:true}).click();
  const paused=await state();
  assert.equal(paused.completed_plays,0);
  await page.reload();
  await play();
  await expect.poll(()=>audio.evaluate(a=>a.currentTime)).toBeGreaterThanOrEqual(paused.position_ms/1000);
  await expect(player.locator('[data-audio-count]')).toContainText('1/2',{timeout:10000});
  assert.equal((await state()).completed_plays,1);
  offline=true;
  await page.reload();
  await start.click();
  await player.getByRole('button',{name:'Ավարտել՝ առանց գնահատման',exact:true}).click();
  await expect(player).toContainText('Գնահատվող փորձ չի օգտագործվել');
  assert.equal((await attempts()).length,0);
});

test('Physics reporting preserves mandatory, supporting and additional groups through mastery and history',async t=>{
  const {page,db,player,visit,submit,next}=await learner(t);
  const {policy}=await chapterShape(db);
  const baseline=await launch(db);
  await finish(db,baseline.session.id);
  await makeReady(db,policy.readinessSkillIds);
  await visit(null);
  const mastery=page.locator('#courseContent a[href*="action=mastery_check"]');
  await mastery.press('Enter');
  for(let n=0;n<16;n++){
    await expect(player.locator('h2').first()).toContainText('Հարց '+(n+1)+'/');
    await player.locator('input[name=answer]').first().check();
    await submit.press('Enter');
    await next.click();
  }
  const result=player.getByRole('button',{name:'Թարմացնել արդյունքները'});
  await expect(result).toBeVisible();
  const groups=[/Պարտադիր վերջնարդյունքներ՝ \d+\/10/,/Օժանդակ հմտություններ՝ \d+\/2/,/Լրացուցիչ վերջնարդյունքներ՝ \d+\/4/];
  for(const group of groups)await expect(player).toContainText(group);
  await layout(page,'physics');
  await result.click();
  await expect(page.locator('#courseHistoryTitle')).toBeVisible();
  for(const group of groups)await expect(page.locator('#courseContent')).toContainText(group);
});
