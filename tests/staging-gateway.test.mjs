import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {transform} from 'esbuild';

async function gateway() {
  const source=await readFile(process.env.STAGING_GATEWAY_BASELINE_FILE??new URL('./fixtures/staging-gateway.ts',import.meta.url),'utf8');
  const registry=await readFile(new URL('./fixtures/staging-services.json',import.meta.url),'utf8');
  const configuration={runId:'a'.repeat(24),sourceCommit:'b'.repeat(40),anonKey:'local-public',serviceKey:'local-private'};
  let handler,clock=0;const workers=[],requests=[],incoming=[];
  const context=vm.createContext({URL,Headers,Request,Response,TextDecoder,AbortSignal,Date:{now:()=>clock},
    Deno:{env:{get:()=>JSON.stringify(configuration)},readTextFileSync:()=>registry,serve:callback=>handler=callback},
    EdgeRuntime:{userWorkers:{create:async options=>{workers.push(options);const born=clock;let used=false;return {fetch:async request=>{if(used||clock-born>=60000)throw Error('Synthetic request handle no longer available');used=true;requests.push(request);return Response.json({untouched:true});}};} }},
    fetch:async (...args)=>{requests.push(args);return Response.json({provider:true});}});
  vm.runInContext((await transform(source,{loader:'ts',format:'esm'})).code,context);
  return {workers,requests,incoming,advance:ms=>{clock+=ms;},raw:handler,call:(path,body={},key='local-public')=>{
    const request=new Request('http://api:8080'+path,{method:'POST',headers:{apikey:key},body:JSON.stringify(body)});
    incoming.push(request);return handler(request);
  }};
}

test('periodic workspace reads acquire a fresh request handle and fetch each original request only once',async()=>{
 const g=await gateway(),path='/functions/v1/get-teacher-workspace';
 assert.equal((await g.call(path,{activity:true})).status,200);
 g.advance(30000);assert.equal((await g.call(path,{activity:true})).status,200);
 assert.equal(g.workers.length,2,'Every request acquires its own handle');
 g.advance(30000);assert.equal((await g.call(path,{activity:true})).status,200,'A completed or retired handle must not receive a new request');
 assert.equal(g.workers.length,3);assert.equal(g.workers[2].forceCreate,false);
 assert.equal(g.requests.length,3);for(let i=0;i<3;i++)assert.equal(g.requests[i],g.incoming[i],'Preserve runtime transport metadata; no request clone/replay');
});

test('write requests acquire fresh handles and each original mutation is fetched exactly once',async()=>{
 const g=await gateway(),path='/functions/v1/manage-teacher-task-student-work';
 for(let n=0;n<3;n++){
  assert.equal((await g.call(path,{action:'submit',payload:{requestId:'synthetic-'+n}})).status,200);
  if(n<2)g.advance(30000);
 }
 assert.equal(g.workers.length,3);assert.equal(g.requests.length,3);
 for(let n=0;n<3;n++){
  assert.equal(g.requests[n],g.incoming[n]);
  assert.deepEqual(await g.requests[n].json(),{action:'submit',payload:{requestId:'synthetic-'+n}});
 }
});

test('owned local runtime uses per-request scheduling without premature one-shot termination',async()=>{
 const source=await readFile(new URL('./fixtures/staging_stack.py',import.meta.url),'utf8');
 assert.match(source,/'--port', '8080', '--policy', 'per_request'/);
});

test('local gateway rejects unknown paths, bad keys and write actions before creating workers',async()=>{
  const g=await gateway();
  assert.equal((await g.call('/functions/v1/get-student-dashboard',{},'wrong')).status,401);
  for(const path of ['/functions/v1/not-reviewed','/functions/v1/get-student-dashboard/extra','/functions/v1/%2e%2e%2foutside','/storage/v1/object/private'])assert.equal((await g.call(path)).status,404);
  for(const name of ['manage-school-academic-year','manage-staff-invitation']) {
    for(const action of ['create','delete','resend','revoke',null])assert.equal((await g.call('/functions/v1/'+name,{action})).status,400);
  }
  for(const [name,actions] of [
    ['manage-institutional-teacher-class',['delete',null]],
    ['manage-student-invitation',['accept','delete','resend',null]],
  ])for(const action of actions)assert.equal((await g.call('/functions/v1/'+name,{action})).status,400);
  assert.equal(g.workers.length,0);assert.equal(g.requests.length,0);
});

test('local class controls forward the reviewed action and caller identity without authorizing it',async()=>{
  const g=await gateway();
  for(const [name,action] of [['manage-institutional-teacher-class','create'],['manage-institutional-teacher-class','rename'],['manage-student-invitation','revoke_code'],['join-class',null]]){
    const r=new Request('http://api:8080/functions/v1/'+name,{method:'POST',
      headers:{apikey:'local-public',Authorization:'Bearer local-session','Content-Type':'application/json'},
      body:JSON.stringify({action,classId:'synthetic-class'})});
    assert.equal((await g.raw(r)).status,200);
    assert.equal(g.workers.at(-1).servicePath,'/service/'+name);
    assert.equal(g.requests.at(-1),r);
    assert.equal(g.requests.at(-1).headers.get('authorization'),'Bearer local-session');
    assert.deepEqual(await g.requests.at(-1).json(),{action,classId:'synthetic-class'});
  }
});

test('teacher student-detail reads reach the reviewed worker with unchanged limited identity and scope',async()=>{
  const g=await gateway();
  const body={studentId:'synthetic-student',classId:'synthetic-class',assignmentId:'synthetic-assignment',
    curriculumReleaseId:'synthetic-release',unitId:'synthetic-unit'};
  const request=new Request('http://api:8080/functions/v1/get-teacher-student',{method:'POST',
    headers:{apikey:'local-public',Authorization:'Bearer local-teacher-session','Content-Type':'application/json'},
    body:JSON.stringify(body)});
  const response=await g.raw(request);
  assert.equal(response.status,200);
  assert.equal(g.workers.length,1);
  assert.equal(g.workers[0].servicePath,'/service/get-teacher-student');
  assert.equal(g.requests[0],request);
  assert.equal(g.requests[0].headers.get('authorization'),'Bearer local-teacher-session');
  assert.deepEqual(await g.requests[0].json(),body);
});

test('existing-student invitations reach only local Auth with the private server identity',async()=>{
  const g=await gateway(),id='11111111-1111-4111-8111-111111111111';
  const headers={apikey:'local-private',Authorization:'Bearer local-private','Content-Type':'application/json'};
  const payload={email:'synthetic@example.invalid',create_user:false};
  const otp=new Request('http://api:8080/auth/v1/otp?redirect_to=http%3A%2F%2Flocalhost%3A3000',{method:'POST',headers,body:JSON.stringify(payload)});
  assert.equal((await g.raw(otp)).status,200);
  assert.equal(g.requests[0][0],'http://auth:9999/otp?redirect_to=http%3A%2F%2Flocalhost%3A3000');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(g.requests[0][1].body)),payload);
  assert.equal(g.requests[0][1].headers.get('authorization'),'Bearer local-private');
  assert.equal(g.requests[0][1].redirect,'error');
  assert.equal((await g.raw(new Request('http://api:8080/auth/v1/admin/users/'+id,{headers}))).status,200);
  assert.equal(g.requests[1][0],'http://auth:9999/admin/users/'+id);
  assert.equal(g.requests[1][1].headers.get('authorization'),'Bearer local-private');
  assert.equal(g.workers.length,0);
});

test('Auth administration rejects browser identities, mismatched private headers and broader account changes',async()=>{
  const g=await gateway(),user='/auth/v1/admin/users/11111111-1111-4111-8111-111111111111';
  for(const headers of [
    {apikey:'local-public',Authorization:'Bearer local-student-session'},
    {apikey:'local-public',Authorization:'Bearer local-private'},
    {apikey:'local-private',Authorization:'Bearer local-student-session'},
    {apikey:'local-private'},
  ])for(const [path,method] of [['/auth/v1/otp','POST'],[user,'GET'],[user,'PUT'],[user,'DELETE']]){
    assert.equal((await g.raw(new Request('http://api:8080'+path,{method,headers}))).status,404);
  }
  const headers={apikey:'local-private',Authorization:'Bearer local-private'};
  for(const [path,method] of [
    ['/auth/v1/otp','GET'],['/auth/v1/otp','PUT'],[user,'POST'],[user,'PATCH'],
    ['/auth/v1/invite','POST'],['/auth/v1/admin/users','POST'],
    ['/auth/v1/admin/users/not-a-uuid','GET'],['/auth/v1/admin/users/not-a-uuid','DELETE'],[user+'/factors','GET'],[user+'/factors','PUT'],
    ['/auth/v1/otp/extra','POST'],
  ])assert.equal((await g.raw(new Request('http://api:8080'+path,{method,headers}))).status,404);
  assert.equal(g.requests.length,0);assert.equal(g.workers.length,0);
});

test('approved account-erasure Auth operations stay on exact local user paths with the private server identity',async()=>{
  const g=await gateway(),user='/auth/v1/admin/users/11111111-1111-4111-8111-111111111111';
  const headers={apikey:'local-private',Authorization:'Bearer local-private','Content-Type':'application/json'};
  for(const [method,payload] of [['PUT',{ban_duration:'876000h'}],['DELETE',{should_soft_delete:false}]]){
    assert.equal((await g.raw(new Request('http://api:8080'+user,{method,headers,body:JSON.stringify(payload)}))).status,200);
    const [upstream,options]=g.requests.at(-1);
    assert.equal(upstream,'http://auth:9999/admin/users/11111111-1111-4111-8111-111111111111');
    assert.equal(options.method,method);assert.equal(options.redirect,'error');
    assert.equal(options.headers.get('authorization'),'Bearer local-private');
    assert.deepEqual(JSON.parse(new TextDecoder().decode(options.body)),payload);
  }
  assert.equal(g.requests.length,2);assert.equal(g.workers.length,0);
  assert.equal((await g.call('/functions/v1/manage-my-privacy',{action:'request_deletion'})).status,200);
  assert.equal((await g.call('/functions/v1/manage-my-privacy',{action:'update_display_name'})).status,400);
  assert.equal((await g.call('/functions/v1/manage-admin-account',{action:'execute_deletion'})).status,200);
  assert.equal((await g.call('/functions/v1/manage-admin-account',{action:'set_role'})).status,400);
});

test('prepared privacy state updates permit only exact private server REST patches',async()=>{
  const g=await gateway(),headers={apikey:'local-private',Authorization:'Bearer local-private','Content-Type':'application/json'};
  for(const table of ['profiles','account_deletion_requests']){
    const path='/rest/v1/'+table+'?id=eq.11111111-1111-4111-8111-111111111111';
    assert.equal((await g.raw(new Request('http://api:8080'+path,{method:'PATCH',headers,body:'{}'}))).status,200);
    assert.equal(g.requests.at(-1)[0],'http://rest:3000/'+table+'?id=eq.11111111-1111-4111-8111-111111111111');
    assert.equal(g.requests.at(-1)[1].method,'PATCH');
    for(const identity of [{apikey:'local-public',Authorization:'Bearer local-student-session'},
      {apikey:'local-private',Authorization:'Bearer local-student-session'}, {apikey:'local-private'}]){
      assert.equal((await g.raw(new Request('http://api:8080'+path,{method:'PATCH',headers:identity,body:'{}'}))).status,404);
    }
  }
  for(const path of ['/rest/v1/learning_sessions','/rest/v1/profiles/extra','/rest/v1/account_deletion_requests/extra']){
    assert.equal((await g.raw(new Request('http://api:8080'+path,{method:'PATCH',headers,body:'{}'}))).status,404);
  }
  assert.equal(g.requests.length,2);assert.equal(g.workers.length,0);
});

test('private erasure cleanup reaches only the fixed teacher-task bucket with the server identity',async()=>{
 const g=await gateway(),headers={apikey:'local-private',Authorization:'Bearer local-private','Content-Type':'application/json'};
 for(const [path,method,body] of [['/storage/v1/object/teacher-task-files','DELETE',{prefixes:['responses/example/file.pdf']}],
   ['/storage/v1/object/list/teacher-task-files','POST',{prefix:'responses/example',search:'file.pdf'}]]){
  assert.equal((await g.raw(new Request('http://api:8080'+path,{method,headers,body:JSON.stringify(body)}))).status,200);
  assert.equal(g.requests.at(-1)[0],'http://storage:5000'+path.slice('/storage/v1'.length));
  assert.equal(g.requests.at(-1)[1].method,method);assert.equal(g.requests.at(-1)[1].redirect,'error');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(g.requests.at(-1)[1].body)),body);
  for(const identity of [{apikey:'local-public',Authorization:'Bearer local-student-session'},
    {apikey:'local-private',Authorization:'Bearer local-student-session'},{apikey:'local-private'}]){
   assert.equal((await g.raw(new Request('http://api:8080'+path,{method,headers:identity,body:'{}'}))).status,404);
  }
 }
 for(const [path,method] of [['/storage/v1/object/other-bucket','DELETE'],['/storage/v1/object/list/other-bucket','POST'],
   ['/storage/v1/object/teacher-task-files/extra','DELETE'],['/storage/v1/object/list/teacher-task-files/extra','POST']]){
  assert.equal((await g.raw(new Request('http://api:8080'+path,{method,headers,body:'{}'}))).status,404);
 }
 assert.equal(g.requests.length,2);assert.equal(g.workers.length,0);
});

test('private storage routes preserve caller authorization and reject other buckets and methods',async()=>{
  const g=await gateway();
  const headers={apikey:'local-public',Authorization:'Bearer limited-session'};
  const object='/storage/v1/object/authenticated/teacher-task-files/draft/asset.pdf';
  assert.equal((await g.raw(new Request('http://api:8080'+object,{headers}))).status,200);
  assert.equal(g.requests[0][0],'http://storage:5000/object/authenticated/teacher-task-files/draft/asset.pdf');
  assert.equal(g.requests[0][1].headers.get('authorization'),'Bearer limited-session');
  assert.equal(g.requests[0][1].redirect,'error');
  for(const path of ['/storage/v1/bucket','/storage/v1/object/sign/teacher-task-files/draft/asset.pdf',
    '/storage/v1/object/authenticated/another-bucket/asset.pdf','/storage/v1/object/teacher-task-files/asset.exe']) {
    assert.equal((await g.raw(new Request('http://api:8080'+path,{headers}))).status,404);
  }
  for(const method of ['PUT','DELETE','PATCH'])assert.equal((await g.raw(new Request('http://api:8080'+object,{method,headers}))).status,404);
  assert.equal(g.requests.length,1);
});

test('local resource files retain caller identity and exclude unrelated storage routes',async()=>{
  const g=await gateway(),object='11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.pdf';
  const headers={apikey:'local-public',Authorization:'Bearer limited-session'};
  for(const prefix of ['authenticated/','public/','']) {
    const path='/storage/v1/object/'+prefix+'supplementary-materials/'+object;
    assert.equal((await g.raw(new Request('http://api:8080'+path,{headers}))).status,200);
    assert.equal(g.requests.at(-1)[0],'http://storage:5000'+path.slice('/storage/v1'.length));
    assert.equal(g.requests.at(-1)[1].headers.get('authorization'),'Bearer limited-session');
    assert.equal(g.requests.at(-1)[1].redirect,'error');
  }
  for(const path of ['/storage/v1/bucket/supplementary-materials','/storage/v1/object/sign/supplementary-materials/'+object,
    '/storage/v1/object/public/supplementary-materials/'+object.replace('.pdf','.exe'),'/storage/v1/object/public/other-materials/'+object]) {
    assert.equal((await g.raw(new Request('http://api:8080'+path,{headers}))).status,404);
  }
  const path='/storage/v1/object/supplementary-materials/'+object;
  for(const method of ['PUT','PATCH','DELETE'])assert.equal((await g.raw(new Request('http://api:8080'+path,{headers,method}))).status,404);
  assert.equal(g.requests.length,3);
  const oversized=new Request('http://api:8080/functions/v1/manage-supplementary-resources',{
    method:'POST',headers:{...headers,'content-length':'5275649'},body:'x'});
  assert.equal((await g.raw(oversized)).status,413);assert.equal(g.workers.length,0);
});

test('body limits refuse oversized declared and streamed requests before creating workers',async()=>{
  const g=await gateway(),url='http://api:8080/functions/v1/manage-teacher-task-student-files';
  const declared=new Request(url,{method:'POST',headers:{apikey:'local-public','content-length':'10551297'},body:'x'});
  assert.equal((await g.raw(declared)).status,413);
  const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(10551297));controller.close();}});
  const streamed=new Request(url,{method:'POST',headers:{apikey:'local-public'},body:stream,duplex:'half'});
  assert.equal((await g.raw(streamed)).status,413);
  assert.equal((await g.raw(new Request('http://api:8080/functions/v1/start-learning-session',{
    method:'POST',headers:{apikey:'local-public'},body:new Uint8Array(1048577)}))).status,413);
  assert.equal(g.workers.length,0);assert.equal(g.requests.length,0);
  const form=new FormData();form.set('file',new Blob([new Uint8Array(1048577)]),'synthetic.pdf');
  const accepted=new Request(url,{method:'POST',headers:{apikey:'local-public'},body:form});
  assert.equal((await g.raw(accepted)).status,200);
  assert.equal(g.requests[0],accepted,'multipart body and runtime request preserved');
  assert.equal((await g.requests[0].formData()).get('file').size,1048577);
});

test('local gateway creates only the reviewed service worker and preserves its response',async()=>{
  const g=await gateway();
  const r=await g.call('/functions/v1/manage-school-academic-year',{action:'list',schoolId:'synthetic'});
  assert.deepEqual(await r.json(),{untouched:true});
  assert.equal(g.workers[0].servicePath,'/service/manage-school-academic-year');
  assert.equal(g.workers[0].envVars.find(([k])=>k==='SUPABASE_URL')[1],'http://api:8080');
  assert.equal(g.workers[0].envVars.find(([k])=>k==='HAIEDU_RATE_BUDGETS_MODE')[1],'off');
  assert.equal(g.requests[0],g.incoming[0],'retain the runtime-tagged original request');
  assert.deepEqual(await g.requests[0].json(),{action:'list',schoolId:'synthetic'});
  assert.equal(r.headers.get('cache-control'),'no-store');
});

test('curriculum transitions forward preview and commit once; receipt lookup and oversized bodies are refused',async()=>{
  const g=await gateway(),path='/functions/v1/manage-curriculum-transition';
  for(const action of ['preview','commit']) {
    const body={action,payload:{requestId:'fictional-request'}};
    assert.equal((await g.call(path,body)).status,200);
    assert.equal(g.workers.at(-1).servicePath,'/service/manage-curriculum-transition');
    assert.equal(g.requests.at(-1),g.incoming.at(-1));
    assert.deepEqual(await g.requests.at(-1).json(),body);
  }
  assert.equal((await g.call(path,{action:'receipt',payload:{}})).status,400);
  const oversized=new Request('http://api:8080'+path,{method:'POST',headers:{apikey:'local-public'},body:new Uint8Array(1048577)});
  assert.equal((await g.raw(oversized)).status,413);
  assert.equal(g.workers.length,2);assert.equal(g.requests.length,2);
});

test('browser RLS metadata reads retain their pinned bearer and expose exact counts',async()=>{
  const g=await gateway();
  const preflight=await g.raw(new Request('http://api:8080/rest/v1/profiles',{method:'OPTIONS',headers:{
    origin:'http://127.0.0.1:3000','access-control-request-method':'GET',
    'access-control-request-headers':'authorization,apikey,accept-profile,prefer,range,range-unit',
  }}));
  assert.equal(preflight.status,200);
  for(const name of ['accept-profile','prefer','range','range-unit'])assert.ok(preflight.headers.get('access-control-allow-headers').includes(name));
  const response=await g.raw(new Request('http://api:8080/rest/v1/curriculum_release_units?select=unit_id&limit=500',{
    headers:{apikey:'local-public',Authorization:'Bearer fictional-verified-session','Accept-Profile':'public',Prefer:'count=exact',Range:'0-499','Range-Unit':'items'},
  }));
  assert.equal(response.status,200);
  assert.equal(g.requests[0][1].headers.get('authorization'),'Bearer fictional-verified-session');
  assert.equal(g.requests[0][1].headers.get('accept-profile'),'public');
  assert.equal(g.requests[0][1].headers.get('prefer'),'count=exact');
  assert.match(response.headers.get('access-control-expose-headers'),/Content-Range/);
  assert.match(response.headers.get('access-control-expose-headers'),/Retry-After/);
});
