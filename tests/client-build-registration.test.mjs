import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBuildRegistrationHandler} from '../supabase/functions/_shared/client-build-registration.mjs';
import {registerBuild,registrationEnabled,registrationFailure} from '../scripts/register-client-build.mjs';
const secret='b'.repeat(64),buildId='a'.repeat(64),manifest={buildId,inputs:{'web/client-failure-reporter.mjs':'fixture'}};
const ask=(body,key=secret,url='http://localhost')=>new Request(url,{method:'POST',headers:{authorization:'Bearer '+key},body:typeof body==='string'?body:JSON.stringify(body)});
const make=(patch={})=>{let clock=0;const saved=[];const handler=createBuildRegistrationHandler({mode:()=>'observe',secret:()=>secret,now:()=>clock+=10000,register:async build=>{saved.push(build);return 'registered';},...patch});return {handler,saved};};

test('only the dedicated key can register, and only one exact build number',async()=>{
 const {handler,saved}=make();
 assert.equal((await handler(ask({buildId},'c'.repeat(64)))).status,401);
 assert.equal((await handler(new Request('http://localhost',{method:'POST',body:'{}'}))).status,401);
 for(const bad of [{},[],null,{buildId:'A'.repeat(64)},{buildId:buildId+'\n'},{buildId,days:900},{buildId:[buildId]},'{','x'.repeat(300)])
  assert.equal((await handler(ask(bad))).status,400,JSON.stringify(bad));
 assert.equal((await handler(ask({buildId},secret,'http://localhost?x=1'))).status,405);
 assert.equal((await handler(new Request('http://localhost'))).status,405);
 assert.deepEqual(saved,[]);
 const reply=await handler(ask({buildId}));assert.equal(reply.status,200);
 assert.deepEqual(await reply.json(),{scope:'bf22-browser-build',registered:true});assert.deepEqual(saved,[buildId]);
});
test('disabled, unconfigured, busy and failing registration never reports success',async()=>{
 assert.equal((await make({mode:()=>'off'}).handler(ask({buildId}))).status,503);
 assert.equal((await make({secret:()=>''}).handler(ask({buildId},''))).status,401);
 assert.equal((await make({register:async()=>'limited'}).handler(ask({buildId}))).status,429);
 assert.equal((await make({register:async()=>'invalid'}).handler(ask({buildId}))).status,503);
 assert.equal((await make({register:async()=>{throw Error('canary');}}).handler(ask({buildId}))).status,503);
 const {handler}=make({now:()=>1000});assert.equal((await handler(ask({buildId}))).status,200);assert.equal((await handler(ask({buildId}))).status,429);
});
test('the job sends only the committed build to one fixed address',async()=>{
 let calls=0;const fetchImpl=async(url,options)=>{calls++;assert.equal(url,'https://xzyjvwiiibuarpotppid.supabase.co/functions/v1/register-client-failure-build');assert.equal(options.redirect,'error');assert.equal(options.body,JSON.stringify({buildId}));return Response.json({});};
 assert.equal(await registerBuild(manifest,secret,{fetchImpl}),buildId);assert.equal(calls,1);
 await assert.rejects(registerBuild(manifest,'service-role-placeholder',{fetchImpl}),/configuration/);
 await assert.rejects(registerBuild({buildId},secret,{fetchImpl}),/unreviewed_client_build/);assert.equal(calls,1);
 const failed=async reply=>{try{await registerBuild(manifest,secret,{fetchImpl:reply});}catch(error){return registrationFailure(error);}};
 assert.equal(await failed(async()=>new Response('canary',{status:503})),'status_503');
 assert.equal(await failed(async()=>{throw Error('canary');}),'unavailable');
});
test('registration runs on main after CI or on schedule, never for a branch, a fork or an inspection',()=>{
 const env={GITHUB_REPOSITORY:'johnvanesyan-arch/HaiEdu',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'schedule',BF22_CLIENT_FAILURE_ALERTS:'true'};
 const ci=patch=>({workflow_run:{name:'CI',event:'push',head_branch:'main',status:'completed',head_repository:{full_name:env.GITHUB_REPOSITORY},...patch}});
 const after={...env,GITHUB_EVENT_NAME:'workflow_run'},manual={...env,GITHUB_EVENT_NAME:'workflow_dispatch'};
 assert.equal(registrationEnabled(env,{}),true);assert.equal(registrationEnabled(after,ci()),true);
 assert.equal(registrationEnabled(manual,{inputs:{mode:'notify'}}),true);assert.equal(registrationEnabled(manual,{inputs:{mode:'inspect'}}),false);
 for(const patch of [{event:'pull_request'},{head_branch:'feature'},{head_repository:{full_name:'someone/else'}}])assert.equal(registrationEnabled(after,ci(patch)),false);
 assert.equal(registrationEnabled({...env,GITHUB_REF:'refs/heads/feature'},{}),false);assert.equal(registrationEnabled({...env,BF22_CLIENT_FAILURE_ALERTS:''},{}),false);
 const workflow=readFileSync('.github/workflows/failure-observer.yml','utf8');
 const job=workflow.split('\n  register_build:')[1].split('\n  observe_client:')[0];
 assert.match(job,/node scripts\/register-client-build\.mjs/);assert.match(job,/vars\.BF22_CLIENT_FAILURE_ALERTS == 'true'/);assert.match(job,/head_branch == 'main'/);
 assert.doesNotMatch(job,/issues: write|npm (?:ci|install)/);
 assert.deepEqual([...job.matchAll(/secrets\.(\w+)/g)].map(m=>m[1]),['BF22_CLIENT_FAILURE_SUMMARY_KEY']);
 assert.doesNotMatch(workflow.split('\n  observe_client:')[1],/needs: register_build/,'collection does not depend on registration');
});
