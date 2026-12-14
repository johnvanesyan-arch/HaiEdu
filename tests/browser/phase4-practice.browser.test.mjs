// Replay public, versioned Unit 1 lesson records in disposable local schools.
// Failures identify a stage and row number. No rendered text or solutions are saved.
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {href,id} from '../fixtures/learning-acceptance.mjs';
import {fixture as guideFixture,launch,finish} from '../fixtures/unit-guides-api.mjs';
import {exercise,items,guides,classrooms,passages} from '../fixtures/phase4-practice.mjs';

let server,browser;
before(async()=>{
  const built=process.env.YEAR_COMPILED==='1';
  if(built)assert.equal(JSON.parse(readFileSync('dist-web/asset-manifest.json')).buildId,JSON.parse(readFileSync('web-build/current.json')).buildId);
  server=await serveWeb(built?'dist-web':'web');
  browser=await chromium.launch();
});
after(async()=>{await browser?.close();await server?.close()});

async function open(call){
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',()=>errors.push('page'));
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==server.origin){errors.push('nonlocal request');return route.abort()}
    if(!url.pathname.startsWith('/_lesson/'))return route.continue();
    const name=url.pathname.split('/').at(-1);
    try{
      const result=await call(name,req.postDataJSON());
      if(result.status>=400)errors.push(name+' '+result.status);
      return route.fulfill({status:result.status,json:result.data});
    }catch{
      errors.push(name+' unavailable');
      return route.abort();
    }
  });
  await page.addInitScript('('+function(install,actorId){
    const client=window.__haieduSupabaseClient=install({actorId});
    const other=client.functions.invoke;
    client.functions.invoke=async(name,options)=>{
      if(!['get-student-classes','get-student-dashboard','start-learning-session','get-session-item','submit-answer',
        'get-mastery-check-status','get-chapter-mastery-lifecycle','get-unit-guides'].includes(name))return other(name,options);
      const reply=await fetch('/_lesson/'+name,{method:'POST',body:JSON.stringify(options.body??{})});
      const data=await reply.json();
      return reply.ok?{data,response:reply}:{error:{...data,status:reply.status}};
    };
  }.toString()+')('+installStudentHomeFixture.toString()+',"'+id(10)+'")');
  return {page,errors};
}

async function layout(page){
  for(const [width,percent] of [[1280,100],[1280,200],[320,200],[390,100]]){
    await page.setViewportSize({width,height:844});
    const overflow=await page.evaluate(size=>{
      document.documentElement.style.fontSize=size+'%';
      return document.documentElement.scrollWidth-innerWidth;
    },percent);
    if(overflow>1)throw Error('page overflow '+width+' @ '+percent+'% by '+overflow);
  }
}

async function answer(player,i){
  if(i.responseType==='single_choice'){
    const answerText=i.options.find(o=>o.id===i.key.optionId).text;
    const rendered=await player.locator('label.option').allTextContents();
    const index=rendered.findIndex(text=>text.trim()===answerText);
    assert.ok(index>=0 && rendered.length===i.options.length);
    await player.getByRole('radio').nth(index).check();
  }else if(i.responseType==='typed_fields'){
    for(const {id} of i.definition.fields)
      await player.locator('[data-typed-field="'+id+'"]').fill(i.key.fields[id].accepted[0]);
  }else{
    const selects=player.locator('[data-arrangement-field]');
    for(const field of await selects.all()){
      const key=await field.getAttribute('data-arrangement-field');
      await field.selectOption(i.responseType==='matching'?i.key.pairs[key]:i.key.acceptedSequences[0][Number(key)]);
    }
  }
}

const groups=classrooms();
assert.deepEqual(new Set(groups.flat().map(i=>i.code)),new Set(items.map(i=>i.code)));
for(const [index,batch] of groups.entries())test('English 7 Unit 1 · authored Practice in classroom '+(index+1),async t=>{
  const f=await exercise(batch);
  t.after(()=>f.close());
  const delivered=[];
  const {page,errors}=await open(async(name,body)=>{
    const reply=await f.request(name,body);
    const data=await reply.json();
    if(name==='get-session-item' && data.item)delivered.push(data.item);
    return {status:reply.status,data};
  });
  t.after(()=>page.close());
  let stage='starting';
  const seen=new Set();
  const player=page.locator('#learningPlayer');
  const bySkill=Object.groupBy(batch,i=>i.versionRow.skillId);
  try{
    for(const [skill,pool] of Object.entries(bySkill)){
      stage='launch '+pool[0].skill;
      await page.goto(server.origin+href(0,'practice')+'&skill='+skill);
      for(let n=1;n<=8;n++){
        stage='render '+pool[0].skill+' '+n;
        const form=player.locator('form');
        await form.waitFor();
        const item=delivered.at(-1),i=pool.find(x=>x.versionRow.id===item.id);
        assert.ok(i && item.type===i.responseType && item.promptHy===i.prompt);
        assert.ok((await player.textContent()).includes(i.prompt));
        stage='layout '+i.code;
        if(!seen.has(item.id))await layout(page);
        stage='answer '+i.code;
        await answer(player,i);
        await form.locator('button[type=submit]').click();
        stage='store '+i.code;
        const next=player.getByRole('button',{name:'Հաջորդը',exact:true});
        await next.waitFor();
        assert.equal(await player.locator('[data-feedback]').getAttribute('data-outcome'),'correct');
        await next.click();
        await next.waitFor({state:'detached'});
        seen.add(item.id);
        if(!await form.count())break;
      }
    }
    stage='stored results';
    const {rows}=await f.db.query(`select a.item_id,a.score,s.status from attempts a join learning_sessions s on s.id=a.learning_session_id where s.mode='practice'`);
    assert.ok(rows.length===delivered.length && rows.every(r=>r.status==='completed'&&Number(r.score)===1));
    assert.deepEqual([...new Set(rows.map(r=>r.item_id))].sort(),batch.map(i=>i.versionRow.id).sort());
    assert.equal(f.logs.length,0);
    assert.deepEqual(errors,[]);
    t.diagnostic('Practice answers '+rows.length+', unique items '+seen.size);
  }catch(e){
    throw Error(stage+' failed ('+(e.name==='Error'&&e.message.startsWith('page overflow')?e.message:e.code??e.name)+') '+errors.join(','));
  }
});

test('English 7 Unit 1 · all nine registered guides open in sequence after the baseline',async t=>{
  const f=await guideFixture();
  t.after(()=>f.db.close());
  let stage='curriculum mapping';
  try{
    const curriculum=JSON.parse(readFileSync('docs/content/english-7-unit-01-curriculum-registration.json'));
    assert.equal(guides.length,9);
    for (const s of curriculum.updatedReleaseSkills){
      await f.db.query('insert into skills(id,code) values($1,$2)',[s.skill_id,s.skill_code_snapshot]);
      await f.db.query(`insert into curriculum_release_skills(curriculum_release_id,skill_id,skill_code_snapshot,
        name_hy_snapshot,sequence_order_snapshot,layer_snapshot) values($1,$2,$3,$4,$5,1)`,
        [id(501),s.skill_id,s.skill_code_snapshot,s.name_hy_snapshot,s.sequence_order_snapshot+2]);
    }
    for (const [n,m] of guides.entries()){
      stage='local guide '+(n+1);
      await f.db.query(`insert into unit_material_versions(id,subject_program_id,curriculum_release_id,unit_id,
        material_key,kind,version_no,sequence_order,definition,review_package,fingerprint)
        values($1,$2,$3,$4,$5,'guide',$6,$7,$8,$9,'')`,
        [m.id,id(201),id(501),id(511),m.materialKey,m.versionNo,m.sequenceOrder,JSON.stringify(m.definition),JSON.stringify(m.reviewPackage)]);
      await f.approve(m.id); // Disposable guide fixture only.
    }
    let availability;
    const {page,errors}=await open(async(name,body)=>{
      if(name==='get-unit-guides'){
        const result=await f.request(body);
        const data=await result.json();
        availability=data.availability;
        return {status:result.status,data};
      }
      const args={p_student_id:id(10),p_auth_session_id:id(401)};
      const dashboard=name==='get-student-dashboard';
      if(dashboard)Object.assign(args,{p_enrollment_id:body.enrollmentId,p_release_id:body.curriculumReleaseId,p_unit_id:body.unitId});
      else assert.equal(name,'get-student-classes');
      const result=await f.admin.rpc(dashboard?'service_student_learning_dashboard':'service_student_learning_navigation',args);
      return {status:result.error?403:200,data:result.data};
    });
    t.after(()=>page.close());
    stage='locked state';
    await page.goto(server.origin+href(0)+'&tab=guides');
    const refresh=page.locator('[data-guides-refresh]');
    await page.locator('[data-guides-body]').filter({hasText:'ախտորոշիչն ավարտելուց հետո'}).waitFor();
    assert.ok(availability && availability!=='available');
    assert.equal(await page.locator('.unit-guide').count(),0);
    stage='baseline';
    const start=await launch(f.db);
    await finish(f.db,start.session.id);
    await refresh.click();
    await page.locator('.unit-guide').nth(8).waitFor();
    assert.equal(availability,'available');
    assert.equal(await page.locator('.unit-guide').count(),9);
    for(const [i,m] of guides.entries()){
      stage='display guide '+(i+1);
      const row=page.locator('.unit-guide').nth(i);
      assert.equal(await row.getAttribute('data-guide-id'),m.id);
      const summary=row.locator('summary');
      assert.ok(await summary.textContent()===m.definition.title);
      await summary.press('Enter');
      const paragraphs=row.locator('.unit-guide-content p');
      await paragraphs.first().waitFor();
      assert.ok(await paragraphs.nth(0).textContent()===m.definition.text);
      assert.ok(await paragraphs.nth(1).textContent()===m.definition.workedExample);
      await layout(page);
      await summary.press('Enter');
    }
    assert.deepEqual(errors,[]);
  }catch(e){
    throw Error(stage+' failed ('+(e.code??e.name)+')');
  }
});

for(const [index,{set,questions}] of passages.entries()){
  test('English 7 Unit 1 · linked reading passage '+(index+1)+' retains all three questions in order',async t=>{
    // Fill out this isolated practice pool with a different skill so that
    // selection for the reading skill can exercise just this complete set.
    const group=items.filter(i=>i.skill===items[0].skill);
    assert.equal(questions.length,3);
    const f=await exercise([...group,...questions],set);
    t.after(()=>f.close());
    let current;
    const {page,errors}=await open(async(name,body)=>{
      const reply=await f.request(name,body);
      const data=await reply.json();
      if(name==='get-session-item')current=data.item;
      return {status:reply.status,data};
    });
    t.after(()=>page.close());
    let stage='start';
    try{
      await page.goto(server.origin+href(0,'practice')+'&skill='+questions[0].versionRow.skillId);
      const player=page.locator('#learningPlayer');
      for(const [n,i] of questions.entries()){
        stage='passage question '+(n+1);
        await player.locator('form').waitFor();
        assert.ok(current?.taskSet?.id===set.id && current.taskSet.position===n+1 && current.taskSet.total===3);
        assert.ok(current.id===i.versionRow.id && current.promptHy===i.prompt);
        assert.ok(current.stimulus.content===set.stimulus.content &&
          (await player.textContent()).includes(set.stimulus.content));
        await layout(page);
        if(n===1){
          await page.reload();
          await player.locator('form').waitFor();
          assert.ok(current.id===i.versionRow.id && current.taskSet.position===2 &&
            (await player.textContent()).includes(set.stimulus.content));
        }
        stage='submit linked question '+(n+1);
        await answer(player,i);
        await player.locator('form button[type=submit]').click();
        const next=player.getByRole('button',{name:'Հաջորդը',exact:true});
        await next.waitFor();
        assert.equal(await player.locator('[data-feedback]').getAttribute('data-outcome'),'correct');
        if(n<2){await next.click();await next.waitFor({state:'detached'})}
      }
      stage='recorded passage responses';
      const result=await f.db.query(`select a.item_id,a.score from attempts a join learning_sessions s
        on s.id=a.learning_session_id where s.mode='practice'`);
      assert.equal(result.rows.length,3);
      assert.ok(questions.every(q=>result.rows.some(r=>r.item_id===q.versionRow.id && Number(r.score)===1)));
      assert.equal(f.logs.length,0);
      assert.deepEqual(errors,[]);
    }catch(e){
      throw Error(stage+' failed ('+(e.code??e.name)+') '+errors.join(','));
    }
  });
}
