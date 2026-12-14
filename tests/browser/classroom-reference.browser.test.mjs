// Two fictional same-name pupils. Save only the second, then reverse roster
// order before every read. All browser requests stay inside the local fixture.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {interventionSchool,interventionScope} from '../fixtures/interventions.mjs';
import {practice} from '../fixtures/ai25.mjs';
import {serviceRpc} from '../fixtures/year-browser-backend.mjs';
import {yearCommand} from '../../supabase/functions/academic-year-workspace/year-commands.mjs';

test('teacher recognizes namesakes through selection, preview, results and follow-up after reordering',async t=>{
  const school=await interventionSchool();
  t.after(()=>school.close());
  const {db}=school;
  const name='Նույն Անուն';
  await db.query('update public.profiles set display_name=$3 where id in ($1,$2)',[id(2501),id(2502),name]);
  await practice(db,{submitted:true});
  const identity={actorId:id(13),sessionId:id(113),role:'teacher',analytics:true,interventions:true};
  let reverse=false;
  const route=async command=>{
    const result=await yearCommand(identity,{action:'intervention',schoolId:id(1),command},serviceRpc(db));
    if(result.data?.roster&&(reverse=!reverse))result.data.roster.reverse();
    return result;
  };
  const browser=await chromium.launch({headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(5500);
  const local=process.env.YEAR_COMPILED==='1'?'dist-web':'web';
  const css=await readFile(local+'/year-workspace.css','utf8');
  await page.route('**/*',async r=>{
    const {origin,pathname}=new URL(r.request().url());
    if(origin!=='https://fixture.test')return r.abort();
    if(pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="hy"><meta charset="utf-8"><style>'+css+'</style><body><main class="year-workspace"></main><div id="notice"></div></body></html>'});
    if(!pathname.endsWith('.mjs'))return r.abort();
    return r.fulfill({contentType:'text/javascript',body:await readFile(local+pathname)});
  });
  await page.exposeFunction('command',route);
  await page.goto('https://fixture.test');
  await page.evaluate(async fields=>{
    const {mountInterventions}=await import('/interventions.mjs');
    mountInterventions({role:'teacher',fields,root:document.querySelector('main'),current:()=>true,notice:x=>document.querySelector('#notice').textContent=x,
      api:async (_,{command})=>{const result=await window.command(command);if(result.status!==200)throw result;return result.data}});
  },interventionScope);
  const ui=key=>page.getByTestId('work-'+key);
  await ui('build').click();
  const pupil=n=>ui('learner-'+id(n));
  const label=n=>pupil(n).evaluate(e=>e.labels[0].innerText.trim());
  const [first,second]=await Promise.all([label(2501),label(2502)]);
  for(const width of [1280,320])for(const scale of [100,200]){
    await page.setViewportSize({width,height:840});
    await page.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale);
    await pupil(2502).scrollIntoViewIfNeeded();
    if(process.env.NAMES_LAYOUT)await page.screenshot({path:process.env.NAMES_LAYOUT+'-'+width+'-'+scale+'.jpg'});
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
  }
  assert.notEqual(first,second);
  for(const label of [first,second]){
    assert.ok(label.startsWith(name));
    assert.doesNotMatch(label,/@|[a-f0-9]{8}-[a-f0-9]{4}-/i);
    assert.equal(await page.getByRole('checkbox',{name:label,exact:true}).count(),1);
  }
  const report=action=>yearCommand(identity,{action,schoolId:id(1),...interventionScope},serviceRpc(db));
  const teacherReport=await report('advancedAnalytics');
  assert.equal(teacherReport.status,200);
  const recipients=teacherReport.data.coverage.gaps.flatMap(g=>g.names);
  assert.ok(recipients.includes(first)&&recipients.includes(second));
  const exported=await report('exportAnalytics');
  assert.equal(exported.status,200);
  assert.doesNotMatch(JSON.stringify(exported.data),/Նույն Անուն|№/);
  await ui('title').fill('Աշխատանք');
  await ui('item-'+id(4011)).check();
  await page.getByRole('checkbox',{name:second,exact:true}).check();
  await ui('save').click();
  await ui('preview').waitFor();
  assert.equal((await ui('preview').locator('ul.year-list').innerText()).trim(),second);
  assert.deepEqual((await route({...interventionScope,op:'board'})).data.plans[0].learners,[id(2502)]);
  await ui('return').click();
  await ui('details').last().click();
  assert.ok((await ui('preview').innerText()).includes(first));
  await ui('reassess').click();
  assert.ok((await label(2501)).startsWith(first));
});
