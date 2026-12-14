import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {id} from '../fixtures/year-lifecycle-db.mjs';

let server,browser;
before(async()=>{server=await serveWeb('web');browser=await chromium.launch()});
after(async()=>{await browser?.close();await server?.close()});

async function render(t,focus=''){
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  t.after(()=>page.close());
  const calls=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==server.origin)return route.abort();
    if(url.pathname==='/fixture')return route.fulfill({contentType:'text/html',
      body:'<!doctype html><html lang="hy"><meta charset="utf-8"><body><p role="status"></p><main></main></body></html>'});
    return route.continue();
  });
  await page.exposeFunction('receive',command=>{
    calls.push(command);
    const plan={planId:id(75),kind:'assessment',title:'Տեքստի ընկալում',dueOn:'2026-12-15',result:null};
    if(command.op==='open')return {...plan,items:[]};
    if(command.offset===50||command.focusPlanId===plan.planId)return {role:'student',plans:[plan]};
    return {role:'student',plans:[],...(!command.focusPlanId?{nextOffset:50}:{})};
  });
  await page.goto(server.origin+'/fixture?view=work'+focus);
  await page.evaluate(async()=>{
    const {mountInterventions}=await import('/interventions.mjs');
    window.dispose=mountInterventions({root:document.querySelector('main'),role:'student',current:()=>true,
      api:(_,{command})=>window.receive(command),notice:text=>document.querySelector('[role=status]').textContent=text});
  });
  await expect(page.getByTestId('work-inbox')).toBeVisible();
  return {ctl:key=>page.getByTestId('work-'+key),page,calls,errors};
}

test('students can pass an empty page, open and return to their page, then refresh the whole list',async t=>{
  const {ctl,calls,errors}=await render(t);
  await expect(ctl('inbox')).not.toContainText('Ուսուցիչը դեռ աշխատանք չի հանձնարարել');
  await ctl('next').click();
  await expect(ctl('inbox')).toContainText('Տեքստի ընկալում');
  assert.deepEqual(calls[1],{op:'inbox',offset:50});
  await ctl('open').click();
  await ctl('return').click();
  await expect(ctl('previous')).toBeVisible();
  await ctl('previous').click();
  await expect(ctl('next')).toBeVisible();
  await ctl('next').click();
  await ctl('refresh').click();
  await expect(ctl('next')).toBeVisible();
  assert.deepEqual(calls.at(-1),{op:'inbox'});
  assert.deepEqual(errors,[]);
});

test('a diagnostic return selects the matching assignment and permits restoring the full inbox',async t=>{
  const {ctl,calls,page}=await render(t,'&focusPlanId='+id(75));
  assert.deepEqual(calls,[{op:'inbox',focusPlanId:id(75)}]);
  await expect(ctl('inbox')).toContainText('Տեքստի ընկալում');
  await ctl('all').click();
  await expect(ctl('next')).toBeVisible();
  assert.equal(new URL(page.url()).searchParams.has('focusPlanId'),false);
  assert.equal(new URL(page.url()).searchParams.get('view'),'work');
});

test('a withdrawn diagnostic return shows a specific notice and never opens the plan',async t=>{
  const {ctl,calls}=await render(t,'&focusPlanId='+id(74));
  await expect(ctl('inbox')).toContainText('այլևս հասանելի չէ');
  assert.equal(await ctl('open').count(),0);
  assert.equal(calls.length,1);
  await ctl('all').click();
  await expect(ctl('next')).toBeVisible();
});
