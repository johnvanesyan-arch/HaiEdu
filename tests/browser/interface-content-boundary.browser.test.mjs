// Actual shared UX with isolated authored/data fixture; no provider/hosted acceptance.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium,expect} from '@playwright/test';
const origin='https://interface-content-boundary.test';
const authored='The mastery of Chapter I uses adaptive practice, remediation and join code. Failed to fetch. Invalid login credentials.';
const escaped=authored.replaceAll('&','&amp;').replaceAll('"','&quot;');
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
async function fixture(t,route='index.html'){
  const context=await browser.newContext({serviceWorkers:'block'});t.after(()=>context.close());
  await context.addInitScript(()=>{
    const state=window.__boundary={observerCallbacks:0,queued:0,submissions:0,rowClicks:0,signIns:0};
    const NativeObserver=MutationObserver,queue=window.queueMicrotask.bind(window);
    window.MutationObserver=class extends NativeObserver{constructor(callback){super((records,observer)=>{state.observerCallbacks++;callback(records,observer);});}};
    window.queueMicrotask=callback=>{state.queued++;return queue(callback);};
    window.__haieduSupabaseClient={auth:{getSession:async()=>({data:{session:null},error:null})}};
    document.addEventListener('DOMContentLoaded',()=>{
      document.getElementById('answerForm').addEventListener('submit',event=>{event.preventDefault();state.submissions++;});
      document.getElementById('dataRow').addEventListener('click',()=>{state.rowClicks++;});
      document.getElementById('signInBtn').addEventListener('click',()=>{state.signIns++;});
    },{once:true});
  });
  const page=await context.newPage(),errors=[],external=[];page.setDefaultTimeout(5000);page.on('pageerror',error=>errors.push(error.message));
  const html=`<!doctype html><html lang="hy"><head><meta charset="UTF-8"><title>${authored}</title></head><body><main>
    <h1 id="courseTitle" title="${escaped}">${authored}</h1><p id="prompt">${authored}</p><p id="teacherFeedback">${authored}</p>
    <p id="learnerName" data-original="${escaped}">${authored}</p><pre><code id="authoredCode">${authored}</code></pre>
    <textarea id="draft" name="${escaped}" title="${escaped}">${authored}</textarea><div id="editable" contenteditable="true">${authored}</div>
    <form id="answerForm"><div id="answerArea"><label><input id="answerA" type="radio" name="answer" value="${escaped}">${authored}</label><label><input id="answerB" type="radio" name="answer" value="B">B</label></div><button id="submitBtn" type="submit">Հաստատել</button></form>
    <input id="numericAnswer" value="${escaped}"><input id="unitAnswer" value="m"><input id="joinCode" value="AB12CD34">
    <section><label>Էլ. հասցե<input id="emailInput" type="email"></label><button id="signInBtn" type="button">Մուտք գործել</button></section>
    <table><tbody><tr id="dataRow" data-id="synthetic"><td>${authored}</td></tr></tbody></table><div id="mutations"></div>
    </main><script type="module" src="/ux.js"></script></body></html>`;
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin+url.pathname);return route.abort();}
    if(url.pathname==='/index.html'||url.pathname==='/teacher.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY="fixture";'});
    try{const file=url.pathname==='/ux.js'&&process.env.UX_SOURCE_OVERRIDE?process.env.UX_SOURCE_OVERRIDE:path.resolve('web','.'+url.pathname);const body=await readFile(file);return route.fulfill({contentType:/\.m?js$/.test(url.pathname)?'text/javascript':'image/svg+xml',body});}catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(origin+'/'+route);await expect(page.locator('.skip-link')).toHaveCount(1);return{page,errors,external};
}
async function clean(f){assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);}
async function settle(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}

test('authored learner and teacher content, names, code and data keep exact original English',async t=>{
  for(const route of ['index.html','teacher.html']){
    const f=await fixture(t,route);
    for(const id of ['courseTitle','prompt','teacherFeedback','learnerName','authoredCode'])await expect(f.page.locator('#'+id)).toHaveText(authored);
    await expect(f.page.locator('#draft')).toHaveValue(authored);assert.equal(await f.page.locator('#draft').evaluate(el=>el.defaultValue),authored);assert.equal(await f.page.title(),authored);
    assert.equal(await f.page.locator('#courseTitle').getAttribute('title'),authored);assert.equal(await f.page.locator('#learnerName').getAttribute('data-original'),authored);assert.equal(await f.page.locator('#draft').getAttribute('name'),authored);assert.equal(await f.page.locator('#answerA').inputValue(),authored);await clean(f);
  }
});

test('dynamic authored text and edited answers preserve selection, values and carets through repeated mutations',async t=>{
  const f=await fixture(t);await f.page.locator('#draft').fill(authored);await f.page.locator('#numericAnswer').fill(authored);await f.page.locator('#answerA').check();
  await f.page.evaluate(text=>{
    const editable=document.getElementById('editable');editable.textContent=text;editable.focus();const selection=getSelection(),range=document.createRange();range.setStart(editable.firstChild,4);range.setEnd(editable.firstChild,11);selection.removeAllRanges();selection.addRange(range);
    document.getElementById('draft').setSelectionRange(2,8);document.getElementById('numericAnswer').setSelectionRange(3,9);
    const late=document.createElement('p');late.id='lateAuthored';late.textContent=text;document.getElementById('mutations').append(late);
    for(let n=0;n<12;n++){const node=document.createElement('p');node.textContent=text;document.getElementById('mutations').append(node);}
  },authored);await settle(f.page);
  await expect(f.page.locator('#lateAuthored')).toHaveText(authored);await expect(f.page.locator('#editable')).toHaveText(authored);await expect(f.page.locator('#draft')).toHaveValue(authored);await expect(f.page.locator('#numericAnswer')).toHaveValue(authored);await expect(f.page.locator('#answerA')).toBeChecked();
  assert.deepEqual(await f.page.evaluate(()=>({draft:[document.getElementById('draft').selectionStart,document.getElementById('draft').selectionEnd],numeric:[document.getElementById('numericAnswer').selectionStart,document.getElementById('numericAnswer').selectionEnd],selection:[getSelection().anchorOffset,getSelection().focusOffset,getSelection().anchorNode?.parentElement?.id]})),{draft:[2,8],numeric:[3,9],selection:[4,11,'editable']});await clean(f);
});

test('generated UX skip, validation, field labels and connection feedback retain existing Armenian',async t=>{
  const f=await fixture(t);await expect(f.page.locator('.skip-link')).toHaveText('Անցնել հիմնական բովանդակությանը');await expect(f.page.locator('#numericAnswer')).toHaveAttribute('placeholder','Մուտքագրեք թիվը');await expect(f.page.locator('#numericAnswer')).toHaveAttribute('aria-label','Թվային պատասխան');await expect(f.page.locator('#unitAnswer')).toHaveAttribute('placeholder','Մուտքագրեք միավորը');await expect(f.page.locator('#joinCode')).toHaveAttribute('aria-label','Դասարանին միանալու 8-նիշ կոդ');await expect(f.page.locator('#answerArea')).toHaveAttribute('aria-label','Պատասխանի տարբերակներ');
  await f.page.locator('#emailInput').fill('invalid');await f.page.locator('#signInBtn').click();await expect(f.page.locator('.field-error')).toHaveText('Մուտքագրեք վավեր էլ. հասցե։');await expect(f.page.locator('#emailInput')).toHaveAttribute('aria-invalid','true');assert.equal(await f.page.evaluate(()=>window.__boundary.signIns),0);
  await f.page.evaluate(()=>dispatchEvent(new Event('offline')));await expect(f.page.locator('#uxGlobalStatus')).toHaveText('Ինտերնետ կապը կորել է։ Պատասխանները մի ուղարկեք մինչև կապը վերականգնվի։');
  await f.page.evaluate(()=>dispatchEvent(new Event('online')));await expect(f.page.locator('#uxGlobalStatus')).toHaveText('Ինտերնետ կապը վերականգնվել է։');await f.page.evaluate(()=>dispatchEvent(new PromiseRejectionEvent('unhandledrejection',{promise:Promise.resolve(),reason:new Error('Failed to fetch PRIVATE_CANARY')})));await expect(f.page.locator('#uxGlobalStatus')).toHaveText('Տեխնիկական խնդիր առաջացավ։ Կրկին փորձեք կամ թարմացրեք էջը։');await clean(f);
});

test('repeated mutations settle without duplicate controls, keyboard handlers or answer submissions',async t=>{
  const f=await fixture(t);await f.page.evaluate(()=>{for(let n=0;n<20;n++){const node=document.createElement('span');node.textContent='authored mastery';document.getElementById('mutations').append(node);}});await settle(f.page);
  const before=await f.page.evaluate(()=>({...window.__boundary}));await settle(f.page);const after=await f.page.evaluate(()=>({...window.__boundary}));assert.equal(after.observerCallbacks,before.observerCallbacks);assert.equal(after.queued,before.queued);
  await expect(f.page.locator('.skip-link')).toHaveCount(1);await expect(f.page.locator('#uxGlobalStatus')).toHaveCount(1);await f.page.locator('#dataRow').focus();await f.page.locator('#dataRow').press('Enter');assert.equal(await f.page.evaluate(()=>window.__boundary.rowClicks),1);
  await f.page.locator('#answerA').check();await f.page.locator('#submitBtn').click();assert.equal(await f.page.evaluate(()=>window.__boundary.submissions),1);await f.page.locator('#emailInput').fill('synthetic@example.invalid');await f.page.locator('#signInBtn').click();assert.equal(await f.page.evaluate(()=>window.__boundary.signIns),1);await clean(f);
});
