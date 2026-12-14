// Real compiled player, local-only content and a disposable classroom. The
// test knows the example answers. The browser receives the learner API only.
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {buildWebAssets,projectRoot} from '../../scripts/build-web-assets.mjs';
import {chromium,expect} from '@playwright/test';
import {openClassroom} from '../../local/grade7/classroom.mjs';
import {startPreview} from '../../scripts/preview-grade7-mastery.mjs';

// In a fresh browser CI checkout our build must not compete with other suites.
const temporary=process.env.YEAR_COMPILED!=='1';
const outdir=join(projectRoot,temporary?'dist-web-phase45-'+randomUUID():'dist-web');
let f,server,browser;
before(async()=>{
  if(temporary)await buildWebAssets({outdir});
  const build=async file=>JSON.parse(await readFile(file,'utf8')).buildId;
  assert.equal(await build(join(outdir,'asset-manifest.json')),await build('web-build/current.json'));
  f=await openClassroom();
  server=await startPreview(f,{outdir});
  browser=await chromium.launch();
});
after(async()=>{
  await browser?.close();
  await server?.close();
  await f?.close();
  if(temporary)await rm(outdir,{recursive:true,force:true});
});

async function layout(page,target,stage){
  await page.evaluate(()=>document.fonts.ready);
  for(const [width,text] of [[1280,100],[1280,200],[390,100],[320,200]]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(n=>document.documentElement.style.fontSize=n+'%',text);
    const label=stage+'-'+width+'-'+text;
    const dir=process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR;
    // Viewport shots avoid compositing an offscreen fixed skip link over a
    // tall card when Chromium captures content outside the visible window.
    if(dir){
      const focus=stage.endsWith('-review')?target.locator('[data-help-content]'):
        stage.endsWith('-draft')?target.locator('[data-draft-status]'):
        stage.endsWith('-rules')?target.getByText('Ըստ հմտության պահանջները',{exact:true}):target;
      await focus.evaluate((el,block)=>el.scrollIntoView({block,behavior:'instant'}),focus===target?'start':'center');
      await page.screenshot({path:dir+'/phase45-'+label+'.png'});
    }
    const overflow=await target.evaluate(root=>{
      const measured=[root,...root.querySelectorAll('a,fieldset,form,label,button,summary,p,li')].filter(el=>el.clientWidth);
      return Math.max(document.documentElement.scrollWidth-innerWidth,...measured.map(el=>el.scrollWidth-el.clientWidth));
    });
    assert.ok(overflow<=1,label+' horizontal overflow '+overflow+'px');
    const skip=await page.locator('.skip-link:not(:focus)').evaluateAll(links=>links.some(el=>el.getBoundingClientRect().bottom>0));
    assert.equal(skip,false,label+' skip link covers the active task');
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
}

for(const slug of ['algebra','armenian'])test(slug+' · earn readiness, resume a draft, fail one skill, complete required Review and pass a different form',async t=>{
  const c=f.courses.find(course=>course.slug===slug);
  const required=c.skills.filter(skill=>skill.required);
  const total=2*required.length;
  const missed=required[0].id;
  assert.ok((total-2)*100>=total*c.minimumPercent);
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  t.after(()=>page.close());
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===server.url)return route.continue();
    errors.push('Nonlocal request');
    return route.abort();
  });
  const request=async(name,action)=>{
    const [reply]=await Promise.all([
      page.waitForResponse(r=>new URL(r.url()).pathname==='/_learning/'+name&&!r.request().postDataJSON()?.saveDraft),
      action()
    ]);
    assert.equal(reply.status(),200,name);
    return reply.json();
  };
  await page.goto(server.url);
  await expect(page.locator('a[data-course]')).toHaveCount(2);
  if(slug==='algebra')await layout(page,page.locator('main'),'launcher');
  const launch=page.getByRole('link',{name:c.name});
  await page.keyboard.press('Tab');
  if(!await launch.evaluate(link=>link.matches(':focus')))await page.keyboard.press('Tab');
  await expect(launch).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#courseTitle')).toHaveText(c.title);
  await expect(page.locator('#localPreview')).toBeVisible();
  const course=page.locator('#courseContent'),player=page.locator('#learningPlayer');
  const card=label=>course.getByRole('article').filter({has:page.getByRole('heading',{name:label,exact:true})});
  const mastery=card('Յուրացման ստուգում'),review=card('Գլխի կրկնություն');
  await expect(mastery).toContainText(total+' հարց · առանց օգնության');
  await expect(mastery).toContainText('Անցողիկ շեմ՝ '+c.minimumPercent+'%');
  await expect(review).toContainText('օգնությունը հասանելի է');
  const rules=async area=>{
    await area.getByText('Ըստ հմտության պահանջները',{exact:true}).click();
    for(const skill of required)await expect(area.getByText(skill.title+'՝ 1',{exact:true})).toBeVisible();
    for(const extra of c.skills.filter(skill=>!skill.required))await expect(area).not.toContainText(extra.title);
  };
  const submit=player.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true});
  const next=player.getByRole('button',{name:'Հաջորդը',exact:true});
  const refresh=player.getByRole('button',{name:'Թարմացնել արդյունքները'});
  const item=action=>request('get-session-item',action);
  const history=course.locator('section[aria-labelledby=courseHistoryTitle]');
  const diagnostic=card('Ախտորոշիչ');
  const row=skill=>course.getByRole('row').filter({has:page.getByText(skill.title,{exact:true})});
  async function run(mode,{fail=false,target}={}){
    const check=mode==='mastery_check',count=c.policies[mode].plannedQuestionCount;
    const baseline=mode==='diagnostic',practice=mode==='practice';
    const seen=new Set();
    const start=(baseline?diagnostic:practice?row(target):check?mastery:review).getByRole('link');
    let data=await item(()=>start.press('Enter')),resumed=false;
    for(let n=1;n<=count&&!data.complete;n++){
      assert.equal(data.session.mode,mode);
      assert.equal(data.session.position,n);
      const q=c.questions.get(data.item.id);
      assert.ok(q&&!seen.has(q.id));
      seen.add(q.id);
      assert.equal(data.skill.id,q.skillId);
      if(check)assert.equal(q.formId,c.forms.mastery_check[fail?0:1]);
      else if(baseline)assert.equal(q.formId,c.forms.diagnostic[0]);
      else if(practice){
        assert.equal(q.mode,'practice');
        assert.equal(q.skillId,target.id);
      }else assert.ok(q.review);
      assert.doesNotMatch(JSON.stringify(data.item),/"(answer|accepted|correct|exact|worked|hint|isCorrect|answerKey)":/);
      await expect(player.getByRole('heading').first()).toHaveText('Հարց '+n+'/'+count);
      await expect(player).toContainText(q.prompt);
      if(check||baseline){
        assert.equal(data.session.correct,null);
        assert.equal(data.remediation.available,false);
        await expect(player.locator('[data-help]')).toHaveCount(0);
        if(n===1&&fail){
          await rules(player);
          await layout(page,player,slug+'-rules');
        }
      }else if(!practice&&n===1){
        await player.locator('[data-help]').press('Enter');
        await expect(player.locator('[data-help-content]')).toContainText(q.hint);
        await layout(page,player,slug+'-review');
      }
      const wrong=fail&&data.skill.id===missed;
      if(q.choices){
        await player.getByRole('radio',{name:q.choices[wrong?1:0],exact:true}).check();
      }else{
        const input=player.locator(q.accepted?'[data-typed-field=answer]':'[data-exact-number]');
        const value=q.accepted?(wrong?'սխալ':q.accepted[0]):(wrong?'99999':q.exact);
        await input.fill(value);
        if(fail&&!resumed){
          await expect(player.locator('[data-draft-status]')).toHaveText('Սևագիրը պահպանված է։');
          const again=await item(()=>page.reload());
          assert.equal(again.sessionItemId,data.sessionItemId);
          await expect(input).toHaveValue(value);
          await layout(page,player,slug+'-draft');
          resumed=true;
        }
      }
      const result=await request(check?'submit-mastery-answer':'submit-answer',()=>submit.press('Enter'));
      if(check||baseline){
        assert.equal(result.revealCorrect,false);
        assert.equal(result.grading,undefined);
        if(n<count||baseline)assert.equal(result.finalResult,null);
        else assert.equal(result.finalResult.passed,!fail);
        await expect(player.locator('[data-feedback]')).toHaveAttribute('data-outcome','accepted');
      }else{
        assert.equal(result.grading.correct,true);
        if(!practice&&n===count)assert.equal(result.chapterReview.qualifying,true);
      }
      data=await item(()=>next.press('Enter'));
    }
    assert.equal(data.complete,true);
    if(fail)assert.ok(resumed);
    // With these local rules four correct answers on distinct items, including
    // the starting evidence, end targeted Practice before its eight-item cap.
    assert.equal(seen.size,practice?4-target.diagnostic.length:count);
    await expect(refresh).toBeVisible();
    if(check){
      await expect(player).toContainText((fail?'Ստուգարքը չի անցել':'Ստուգարքն անցած է')+' · '+(fail?total-2:total)+'/'+total+' միավոր');
      await expect(player.locator('[data-assessment-scope]')).toBeVisible();
      await expect(player).toContainText(required[0].title+'՝ '+(fail?0:2)+'/2 միավոր');
      await layout(page,player,slug+(fail?'-failed':'-passed'));
    }
    await refresh.click();
    await expect(mastery).toBeVisible();
    return seen;
  }
  await expect(mastery.getByRole('link')).toHaveCount(0);
  await expect(course.locator('a[href*="action=practice"]')).toHaveCount(0);
  await run('diagnostic');
  await expect(diagnostic.getByRole('link')).toHaveCount(0);
  for(const skill of required){
    await expect(mastery.getByRole('link')).toHaveCount(0);
    await run('practice',{target:skill});
    await expect(row(skill).locator('[data-readiness=ready]')).toBeVisible();
  }
  await expect(mastery.getByRole('link')).toBeVisible();
  await rules(mastery);
  await layout(page,mastery,slug+'-card');
  const first=await run('mastery_check',{fail:true});
  await expect(mastery.getByRole('link')).toHaveCount(0);
  await expect(mastery).toContainText('ավարտեք պարտադիր կրկնությունը');
  await expect(review.getByRole('link')).toBeVisible();
  const reviewed=await run('chapter_review');
  const retry=await run('mastery_check');
  assert.equal(new Set([...first,...reviewed,...retry]).size,2*total+c.policies.chapter_review.plannedQuestionCount);
  await expect(mastery.getByRole('link')).toHaveCount(0);
  await expect(review.getByRole('link')).toBeVisible();
  await expect(history).toContainText('Ստուգարքը չի անցել');
  await expect(history).toContainText('Ստուգարքն անցած է');
  await expect(history).toContainText('Գլխի կրկնություն');
  const home=page.locator('#courseCollectionLink');
  await expect(home).toBeVisible();
  await home.press('Enter');
  await expect(page.getByRole('heading',{name:'Ընտրեք առարկան'})).toBeVisible();
  await expect(launch).toBeVisible();
  assert.deepEqual(errors,[]);
  assert.deepEqual(f.logs,[]);
});
