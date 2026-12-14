// Use YEAR_COMPILED=1 after npm run build:web to test bundled pages. Real learning
// handlers and fixture SQL. The practice content is archived. The identities and diagnostic are synthetic.
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {href,id,finishThroughAPI,selection} from '../fixtures/learning-acceptance.mjs';
import {physicsFixture,verifiedGuide} from '../fixtures/phase4-physics.mjs';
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
  const {f,skills,archived}=await physicsFixture(t);
  const diagnostic=await f.call('start-learning-session',{...selection(0),mode:'diagnostic'});
  assert.equal(diagnostic.status,200);
  await finishThroughAPI(f,diagnostic.body.session,false);
  let current;
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[])});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    // Fulfil the textbook illustrations from local files before any network call.
    if(url.origin==='https://www.haiedu.am'&&/^\/assets\/textbook\/physics7-2023\/[a-z0-9-]+\.(png|svg)$/.test(url.pathname)){
      return route.fulfill({path:'web'+url.pathname});
    }
    if(url.origin!==server.origin){errors.push('Nonlocal request');return route.abort()}
    if(!url.pathname.startsWith('/_learning/'))return route.continue();
    const name=url.pathname.split('/').at(-1);
    const reply=await f.request(name,req.postDataJSON());
    if(name==='get-session-item')current=await reply.clone().json();
    return route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
  });
  await page.addInitScript('('+function(install,actorId){
    const client=window.__haieduSupabaseClient=install({actorId});
    const other=client.functions.invoke;
    const names=['get-student-classes','get-student-dashboard','start-learning-session','get-session-item',
      'submit-answer','submit-mastery-answer','get-mastery-check-status','get-chapter-mastery-lifecycle','get-remediation-help'];
    client.functions.invoke=async(name,options)=>{
      if(!names.includes(name))return other(name,options);
      const reply=await fetch('/_learning/'+name,{method:'POST',body:JSON.stringify(options.body)});
      const data=await reply.json();
      return reply.ok?{data,response:reply}:{error:{...data,status:reply.status}};
    };
  }.toString()+')('+installStudentHomeFixture.toString()+',"'+id(10)+'")');

  const player=page.locator('#learningPlayer');
  const visit=async()=>{
    await page.goto(server.origin+href(0,'practice')+'&skill='+skills[0]);
    await expect(page.locator('#courseContent')).toBeVisible();
  };
  const submit=player.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true});
  const next=player.getByRole('button',{name:'Հաջորդը',exact:true});
  const attempts=async()=>(await f.db.query('select response,score from attempts')).rows;
  return {page,player,visit,submit,next,attempts,archived,item:()=>current};
}

async function layout(page,stage){
  for(const [width,text] of [[1280,100],[1280,200],[390,100],[320,200]]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(size=>document.documentElement.style.fontSize=size+'%',text);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=1,stage+' '+width+' at '+text+'% overflows by '+overflow);
    if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR)
      await page.locator('#learningPlayer').screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/phase4-'+stage+'-'+width+'-'+text+'.png'});
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
}

test('Chapter III practice shows archived Armenian questions and hints, then records selected answers',async t=>{
  const {page,player,visit,submit,next,attempts,archived,item}=await learner(t);
  await visit();
  let guided=false,answered=0;
  for(let n=0;n<8;n++){
    await expect(player.locator('h2').first()).toContainText('Հարց '+(n+1)+'/');
    const body=item();
    const row=archived.get(body.item.id);
    assert.ok(row);
    await expect(player).toContainText(row.promptHy);
    if(row.stimulus?.url){
      await expect.poll(()=>player.locator('img').first().evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
      await expect(player.locator('img').first()).toHaveAttribute('alt',row.stimulus.altHy);
    }
    if(!guided&&verifiedGuide(row)){
      await player.locator('[data-help]').press('Enter');
      await expect(player.locator('[data-help-content]')).toContainText(row.guide.hint_1_hy);
      await layout(page,'physics-guide');
      guided=true;
    }
    const answer=body.item.options.find(o=>o.content_hy===row.optionsHy[row.answer]);
    await player.locator('input[name=answer][value="'+answer.option_key+'"]').check();
    await submit.press('Enter');
    await expect(next).toBeVisible();
    answered++;
    if(guided&&answered>=2)break;
    await next.click();
  }
  assert.ok(guided);
  const records=(await attempts()).slice(16);
  assert.equal(records.length,answered);
  assert.ok(records.every(r=>Number(r.score)===1));
});
