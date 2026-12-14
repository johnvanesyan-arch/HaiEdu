// The demo uses one fictional learner. The presenter views are local summaries,
// not signed-in staff pages. See phase3-* for separate role integration checks.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {buildWebAssets,projectRoot} from '../../scripts/build-web-assets.mjs';
import {openStory} from '../../local/grade7/story.mjs';
import {startPreview} from '../../scripts/preview-grade7-mastery.mjs';

test('The offline presentation resumes both lessons and the same attempt updates teacher and school totals',async t=>{
  const temporary=process.env.YEAR_COMPILED!=='1';
  const outdir=join(projectRoot,temporary?'dist-web-phase5-'+randomUUID():'dist-web');
  if(temporary){
    t.after(()=>rm(outdir,{recursive:true,force:true}));
    await buildWebAssets({outdir});
  }
  const classroom=await openStory();
  const server=await startPreview(classroom,{outdir,present:true});
  const browser=await chromium.launch();
  t.after(async()=>{await browser.close();await server.close();await classroom.close()});
  const page=await browser.newPage({viewport:{width:1280,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const problems=[];
  page.setDefaultTimeout(20000);
  page.on('pageerror',error=>problems.push(error.message));
  page.on('response',reply=>{if(reply.status()>=400)problems.push([new URL(reply.url()).pathname,reply.status()])});
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===server.url)return route.continue();
    problems.push('Remote request');
    return route.abort();
  });
  const shotDir=process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR;
  async function layouts(key){
    await page.evaluate(()=>document.fonts.ready);
    for(const [width,size] of [[1280,100],[1280,200],[390,100],[320,200]]){
      await page.setViewportSize({width,height:844});
      const overflow=await page.evaluate(size=>{
        document.documentElement.style.fontSize=size+'%';
        return document.documentElement.scrollWidth-innerWidth;
      },size);
      assert.ok(overflow<=1,key+' '+width+'px at '+size+'%: '+overflow+'px excess width');
      if(shotDir)await page.screenshot({path:join(shotDir,'phase5-'+key+'-'+width+'-'+size+'.png'),fullPage:true});
    }
    await page.setViewportSize({width:1280,height:844});
    await page.evaluate(()=>document.documentElement.style.fontSize='100%');
  }
  const link=name=>page.getByRole('link',{name,exact:true});
  async function show(role){
    await link(role).press('Enter');
    await expect(page.locator('nav a[aria-current]')).toHaveText(role);
    assert.ok(!(await page.content()).includes(classroom.presenterNote));
  }
  const algebra=page.locator('article[data-course=algebra]');
  const armenian=page.locator('article[data-course=armenian]');
  await page.goto(server.url);
  await expect(algebra).toContainText('13/14');
  await expect(armenian).toContainText('0/12');
  await layouts('home');
  await show('Ուսուցիչ');
  await expect(algebra).toContainText('12/14');
  await expect(algebra).toContainText('0/2');
  await expect(armenian).toContainText('10/12');
  await algebra.locator('summary').press('Enter');
  await expect(algebra.locator('dd')).toHaveCount(7);
  await layouts('teacher-before');
  await show('Դպրոց');
  await expect(page.locator('.score')).toHaveText('0/2');
  await layouts('school-before');
  await show('Աշակերտ');
  await armenian.getByRole('link').press('Enter');
  const player=page.locator('#learningPlayer');
  await expect(player.getByRole('heading').first()).toHaveText('Հարց 1/12',{timeout:15000});
  await player.locator('[data-help]').press('Enter');
  await expect(player.locator('[data-help-content]')).not.toHaveText('');
  await layouts('review');
  const home=link('← Վերադառնալ ցուցադրությանը');
  await home.press('Enter');
  await algebra.getByRole('link').press('Enter');
  await expect(player.getByRole('heading').first()).toHaveText('Հարց 14/14',{timeout:15000});
  await expect(player.locator('[data-help]')).toHaveCount(0);
  await layouts('retry');
  await player.getByRole('radio',{name:'7⁴',exact:true}).check();
  await player.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).press('Enter');
  await player.getByRole('button',{name:'Հաջորդը',exact:true}).press('Enter');
  await expect(player).toContainText('14/14 միավոր');
  await home.press('Enter');
  await expect(algebra).toContainText('Ստուգարքն անցած է');
  await expect(armenian).toContainText('0/12');
  await show('Ուսուցիչ');
  await expect(algebra).toContainText('14/14');
  await expect(algebra).toContainText('Ավարտված փորձեր՝ 2');
  await expect(armenian).toContainText('10/12');
  await layouts('teacher-after');
  await show('Դպրոց');
  await expect(page.locator('.score')).toHaveText('1/2');
  await expect(page.locator('.result')).toContainText('50%');
  await page.reload();
  await expect(page.locator('.score')).toHaveText('1/2');
  await layouts('school-after');
  assert.deepEqual(classroom.logs,[]);
  assert.deepEqual(problems,[]);
});
