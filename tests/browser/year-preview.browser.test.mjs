import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import test from 'node:test';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';

// Only the disposable school simulation is allowed to switch roles by route.
test('six-account demo preserves enrollment and history through handover, activation and simulated recovery',async t=>{
  const proc=spawn(process.execPath,['scripts/preview-school-year.mjs'],{stdio:['pipe','pipe','inherit']});
  const stopped=once(proc,'close');
  const lines=createInterface({input:proc.stdout});
  t.after(async()=>{
    lines.close();
    proc.stdin.end();
    proc.kill('SIGTERM');
    await stopped;
  });
  const [info]=await Promise.race([
    once(lines,'line',{signal:AbortSignal.timeout(30000)}),
    stopped.then(()=>{throw new Error('Local school demo stopped before startup')}),
  ]);
  const endpoint=info.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(endpoint);
  const origin=new URL(endpoint).origin;
  const browser=await chromium.launch({headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status())});
  await page.route('**/*',r=>{
    if(new URL(r.request().url()).origin===origin)return r.continue();
    errors.push('External request blocked');
    return r.abort();
  });
  page.setDefaultTimeout(7000);
  const control=name=>page.getByTestId(name);
  async function actor(n){
    await page.selectOption('#actor','/'+n);
    await page.waitForURL(origin+'/'+n);
    await expect(control('year-workspace')).toBeVisible();
  }
  await page.goto(endpoint);
  await control('year-claims').click();
  await control('claim-review').click();
  await control('claim-decision').selectOption('handover');
  await control('claim-reason').fill('Հաստատված դասաբաշխման համաձայն');
  await control('claim-preview').click();
  await control('claim-confirm').click();
  await expect(page.getByText('Այս կարգավիճակով դեպքեր չկան։')).toBeVisible();
  await actor(13);
  await expect(control('year-create-class')).toBeVisible();
  await expect(control('year-workspace')).not.toContainText('Մաթեմատիկա · 7A');
  await control('year-subject').selectOption({label:'Բնագիտություն'});
  await control('year-create-class').click();
  await expect(control('year-workspace')).toContainText('Բնագիտություն · 7A');
  await actor(14);
  await expect(control('year-workspace')).toContainText('Մաթեմատիկա · 7A');
  await actor(16);
  await expect(control('year-placement')).toHaveText('7A դասարան');
  // The demo scheduler must deliver the second subject without a manual RPC.
  await expect(async()=>{
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText('Հասանելի է',{exact:true})).toHaveCount(2,{timeout:700});
  }).toPass({timeout:10000});

  // The same student keeps their account while the school prepares the next year.
  await actor(11);
  await control('year-progress').click();
  await expect(control('year-outcome')).toHaveCount(3);
  const row=page.getByRole('group').filter({hasText:'Դավիթ Հարությունյան'});
  await row.getByTestId('year-outcome').selectOption('pending');
  await control('year-preview').click();
  await control('year-confirm').click();
  await control('year-stage').click();
  await control('year-activation-check').check();
  await control('year-activate').click();
  await expect(control('year-create')).toBeVisible();
  await actor(17);
  await expect(control('year-placement')).toHaveText('Դասարանը դեռ որոշված չէ');
  await actor(16);
  await expect(control('year-placement')).toHaveText('8A դասարան');
  await control('year-history').click();
  await expect(control('year-placement')).toHaveText('7A դասարան');
  await expect(control('year-history-year')).toHaveCount(2);
  await control('year-history-year').last().click();
  await expect(control('year-placement')).toHaveText('6A դասարան');
  await actor(12);
  await control('year-transfers').click();
  await expect(control('year-workspace')).toContainText('TWO');
  await actor(11);
  await control('year-recovery').click();
  const student = await control('year-member').locator('option').filter({hasText:'Անի Կարապետյան'}).getAttribute('value');
  await control('year-member').selectOption(student);
  await control('year-recovery-open-check').check();
  const nextLine = () => once(lines,'line',{signal:AbortSignal.timeout(15000)}).then(([line])=>line);
  const delivery = nextLine();
  await control('year-recovery-open').click();
  assert.match(await delivery,/confirm 16/);
  const accepted = nextLine();
  proc.stdin.write('confirm 16\n');
  assert.match(await accepted,/student confirmed/);
  const denied = nextLine();
  proc.stdin.write('confirm 16\n');
  assert.match(await denied,/No available/);
  await expect(async()=>{
    await control('year-recovery-refresh').click();
    await expect(control('year-workspace')).toContainText('Ծանուցումն ուղարկվել է',{timeout:1200});
  }).toPass({timeout:22000});
  await actor(16);
  await expect(control('year-placement')).toHaveText('8A դասարան');
  await control('year-analytics').click();
  await expect(control('year-result-year')).toHaveCount(3);
  await control('year-result-year').nth(1).click();
  await expect(control('year-result-row')).toContainText('Առաջին բաժին');
  await expect(control('year-result-row').locator('strong')).toHaveText(['1','1','0']);
  assert.deepEqual(errors,[]);
});
