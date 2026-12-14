import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview-grade7-mastery.mjs';
import {href,selection,id} from './fixtures/learning-acceptance.mjs';
import {escapeHtml} from '../web/text-safety.mjs';

// Test the local HTTP adapter independently of PGlite and dist-web. The native
// browser journeys exercise the actual compiled player and learning handlers.
async function fixture(t){
  const courses=['algebra','armenian'].map((slug,i)=>({
    name:['Հանրահաշիվ','Հայոց լեզու'][i],slug,title:'<փորձ>',selection:selection(i),href:href(i),
    questions:[{prompt:'private-test-prompt',key:'private-test-key'}]
  }));
  const calls=[];
  const preview=await startPreview({courses,async request(name,body){
    calls.push({name,body});
    if(name==='get-student-classes')return Response.json({contexts:[selection(0),selection(1),selection(2)]});
    if(name==='start-learning-session')return Response.json({session:{id:id(99)}});
    return Response.json({error:'fixture_conflict'},{status:409});
  }});
  t.after(()=>preview.close());
  const get=path=>fetch(preview.url+path);
  const post=(name,body={},origin=preview.url)=>fetch(preview.url+'/_learning/'+name,{
    method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body),
  });
  return {courses,calls,url:preview.url,get,post};
}

test('The disposable preview lists just the two lessons and keeps the server bank out of the browser',async t=>{
  const {url,courses,get,calls}=await fixture(t);
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  const response=await get('/');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.match(response.headers.get('content-security-policy'),/default-src 'self'/);
  const html=await response.text();
  assert.equal(html,await (await get('/index.html?view=courses')).text());
  assert.match(html,/Տեղային փորձարկում/);
  assert.match(html,/արդյունքները կջնջվեն/);
  assert.equal((html.match(/<a href=/gu)??[]).length,2);
  for(const c of courses)assert.ok(html.includes(escapeHtml(c.href)));
  assert.ok(html.includes('&lt;փորձ&gt;'));
  const script=await (await get('/preview.js')).text();
  assert.doesNotMatch(html+script,/private-test|<փորձ>|https?:\/\//);
  for(const path of ['/local/grade7/armenian.mjs','/asset-manifest.json','/teacher.html','/teacher-summary','/school-summary',href(2),href(0)+'&tab=writing']){
    assert.equal((await get(path)).status,404);
  }
  assert.deepEqual(calls,[]);
});

test('Only local lesson calls starting from an offered selection can reach the student fixture',async t=>{
  const {calls,post}=await fixture(t);
  const list=await post('get-student-classes');
  assert.deepEqual((await list.json()).contexts,[selection(0),selection(1)]);
  assert.equal(list.headers.has('access-control-allow-origin'),false);
  assert.equal((await post('get-student-classes',{},'null')).status,403);
  assert.equal((await post('teacher-service')).status,404);
  assert.equal((await post('get-student-dashboard',selection(2))).status,403);
  assert.equal((await post('start-learning-session',{...selection(0),unitId:selection(2).unitId})).status,403);
  assert.equal((await post('get-session-item',{sessionId:id(99)})).status,403);
  assert.equal(calls.length,1);
  const request={...selection(0),mode:'diagnostic'};
  const started=await post('start-learning-session',request);
  assert.equal(started.status,200);
  assert.deepEqual(calls.at(-1),{name:'start-learning-session',body:request});
  const reply=await post('get-session-item',{sessionId:(await started.json()).session.id});
  assert.equal(reply.status,409);
  assert.deepEqual(await reply.json(),{error:'fixture_conflict'});
  assert.equal(calls.length,3);
});
