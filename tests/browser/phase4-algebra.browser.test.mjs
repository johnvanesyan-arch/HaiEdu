// Real course player and handlers. Only public metadata and fictional content.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {id} from '../fixtures/learning-acceptance.mjs';
import {algebraFixture,selection,skills,map,policies} from '../fixtures/phase4-algebra.mjs';

test('Algebra 7 retains a 14-item baseline through reload and allows lesson 1.6 without a mastery link',async t=>{
  const f=await algebraFixture(t);
  const compiled=process.env.YEAR_COMPILED==='1';
  if(compiled)assert.equal(JSON.parse(readFileSync('dist-web/asset-manifest.json')).buildId,JSON.parse(readFileSync('web-build/current.json')).buildId);
  const server=await serveWeb(compiled?'dist-web':'web');
  const browser=await chromium.launch();
  t.after(async()=>{await browser.close();await server.close()});
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==server.origin){errors.push('Unexpected external request');return route.abort()}
    if(!url.pathname.startsWith('/_learning/'))return route.continue();
    const reply=await f.request(url.pathname.split('/').at(-1),request.postDataJSON());
    return route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
  });
  await page.addInitScript('('+function(install,actorId){
    const client=window.__haieduSupabaseClient=install({actorId});
    const other=client.functions.invoke;
    client.functions.invoke=async(name,options)=>{
      if(!['get-student-classes','get-student-dashboard','start-learning-session','get-session-item','submit-answer',
        'get-mastery-check-status','get-chapter-mastery-lifecycle'].includes(name))return other(name,options);
      const reply=await fetch('/_learning/'+name,{method:'POST',body:JSON.stringify(options.body)});
      const data=await reply.json();
      return reply.ok?{data,response:reply}:{error:{...data,status:reply.status}};
    };
  }.toString()+')('+installStudentHomeFixture.toString()+',"'+id(10)+'")');
  const course=page.locator('#courseContent'),player=page.locator('#learningPlayer');
  const href=server.origin+'/course.html?'+new URLSearchParams({
    enrollment:selection.enrollmentId,release:selection.curriculumReleaseId,unit:selection.unitId});
  const checkLayout=async stage=>{
    await page.evaluate(()=>document.fonts.ready);
    const failures=[];
    for(const [width,percent] of [[1280,100],[390,100],[320,200],[1280,200]]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(n=>document.documentElement.style.fontSize=n+'%',percent);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+' '+width+' '+percent);
      if(stage==='course'){
        const rows=await course.locator('tbody tr').evaluateAll(rows=>rows.map(row=>{
          const badge=row.querySelector('[data-readiness]'),action=row.querySelector('a[href*="action=practice"]');
          const b=badge.getBoundingClientRect(),a=action.getBoundingClientRect();
          const font=getComputedStyle(badge);
          const lines=Math.round((b.height-parseFloat(font.paddingBlockStart)-parseFloat(font.paddingBlockEnd))/parseFloat(font.lineHeight));
          const overlap=Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1;
          const overflow=Array.from(row.cells).some(cell=>cell.scrollWidth>cell.clientWidth+1);
          return {lines,overlap,overflow};
        }));
        assert.equal(rows.length,8);
        if(rows.some(row=>row.overlap||row.overflow||row.lines>4))
          failures.push({width,percent,lines:Math.max(...rows.map(r=>r.lines)),overlap:rows.some(r=>r.overlap),overflow:rows.some(r=>r.overflow)});
      }
      if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR)await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/phase4-algebra-'+stage+'-'+width+'-'+percent+'.png',fullPage:true});
    }
    assert.deepEqual(failures,[],JSON.stringify(failures));
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  };
  const checkUnavailable=async()=>{
    const cards=course.getByRole('article').filter({hasText:'Կանոնները դեռ չեն ակտիվացվել։'});
    await expect(cards).toHaveCount(2);
    await expect(cards.getByRole('heading',{name:'Յուրացման ստուգում',exact:true})).toBeVisible();
    await expect(cards.getByRole('heading',{name:'Գլխի կրկնություն',exact:true})).toBeVisible();
    assert.deepEqual(await cards.locator('p').allTextContents(),Array(2).fill('Կանոնները դեռ չեն ակտիվացվել։'));
    await expect(cards.getByRole('link')).toHaveCount(0);
  };
  await page.goto(href);
  await checkUnavailable();
  await expect(course.getByText('Նախ ավարտեք այս գլխի ախտորոշիչը։',{exact:true})).toHaveCount(1);
  await page.goto(href+'&action=diagnostic');
  const next=player.getByRole('button',{name:'Հաջորդը',exact:true});
  const submit=player.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true});
  const exact=player.locator('[data-exact-number]'),choice=player.getByRole('radio',{name:/Մեկ/});
  async function answer(n){
    await expect(player.locator('h2').first()).toContainText('Հարց '+n+'/');
    if(await exact.count())await exact.fill('−3/−6');
    else await choice.check();
    await submit.press('Enter');
    await next.click();
  }
  await expect(player.locator('h2').first()).toContainText('Հարց 1/14');
  await checkLayout('start');
  for(let n=1;n<=14;n++){
    if(n===8){
      await expect(player.locator('h2').first()).toContainText('Հարց 8/14');
      await page.reload();
    }
    await answer(n);
  }
  await expect(player).toContainText('Սկզբնական ստուգում · հիմնական դասեր');
  await expect(player).toContainText('14/14');
  await player.getByRole('button',{name:'Թարմացնել արդյունքները'}).click();
  await expect(course).toContainText(map.lessons[5].titleHy);
  await expect(course.locator('a[href*="action=mastery_check"],a[href*="action=chapter_review"]')).toHaveCount(0);
  await checkUnavailable();
  await checkLayout('course');
  await course.locator('a[href*="action=practice"][href*="'+skills[5]+'"]').first().press('Enter');
  const refresh=player.getByRole('button',{name:'Թարմացնել արդյունքները'});
  for(let n=1;n<=policies.practice.plannedQuestionCount;n++){
    await expect(refresh.or(player.locator('h2').filter({hasText:'Հարց '+n+'/'})).first()).toBeVisible();
    if(await refresh.count())break;
    await answer(n);
  }
  await expect(refresh).toBeVisible();
  await expect(player).toContainText('Նույնական ձևափոխություններ');
  await checkLayout('additional');
  const sessions=(await f.db.query('select mode,status,correct_count,answered_count,target_skill_id from learning_sessions order by mode')).rows;
  assert.equal(sessions.length,2);
  assert.deepEqual(sessions[0],{mode:'diagnostic',status:'completed',correct_count:14,answered_count:14,target_skill_id:null});
  assert.equal(sessions[1].mode,'practice');
  assert.equal(sessions[1].target_skill_id,skills[5]);
  assert.equal(sessions[1].status,'completed');
  assert.ok(sessions[1].answered_count>0&&sessions[1].answered_count===sessions[1].correct_count);
  assert.deepEqual(errors,[]);
  assert.deepEqual(f.logs,[]);
});
