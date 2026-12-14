// Native Deno + installed Supabase SDK transport test, independent of the
// PostgREST/SQL rehearsal. Both servers use ephemeral loopback ports only.
// Start in a standalone Deno process. Never use an existing server or account.
import assert from "node:assert/strict";

const serve = Deno.serve;
const options = {hostname:"127.0.0.1", port:0, onListen() {}};
const origin = server => "http://127.0.0.1:" + server.addr.port;
const actor = "11000000-0000-4000-8000-000000000001";
const session = "22000000-0000-4000-8000-000000000002";
const school = "33000000-0000-4000-8000-000000000003";
const calls = [];
let app, fixtureIdentity, busy = false, role = "student";
const mock = serve(options, async req => {
  const url = new URL(req.url);
  calls.push(url.pathname);
  if (url.pathname === "/auth/v1/user" && req.method === "GET"
    && req.headers.get("authorization") === "Bearer " + fixtureIdentity)
    return Response.json({id:actor});
  if (url.pathname === "/rest/v1/profiles" && req.method === "GET"
    && url.searchParams.get("id") === "eq." + actor)
    return Response.json([{role, account_status:"active"}]);
  if (req.method === "POST") {
    const body = await req.json();
    if (body.p_actor === actor && body.p_session === session) {
      if (url.pathname === "/rest/v1/rpc/service_reserve_session_rate_budgets" && body.p_costs?.app === 1)
        return Response.json({allowed:!busy, retryAfterSeconds:busy ? 45 : 0});
      if (url.pathname === "/rest/v1/rpc/service_learner_profile_23" && body.p_offset === 0)
        return Response.json({role:"student",readOnly:true,events:[],offset:0,hasMore:false});
      if (url.pathname === "/rest/v1/rpc/service_learner_export_24" && Object.keys(body).length===2)
        return Response.json({role:"student",readOnly:true,events:[]});
      if (url.pathname === "/rest/v1/rpc/service_staff_evidence_24" && body.p_school===school)
        return Response.json({role,schoolId:school,yearId:body.p_year,assignmentId:body.p_assignment,
          releaseId:body.p_release,releaseNumber:1,yearLabel:"2026",subject:"Math",grade:7,scope:"current",
          learners:[],units:[],skills:[],links:[],outcomes:[],items:[],sessions:[]});
      if (url.pathname === "/rest/v1/rpc/service_intervention_245" && body.p_school===school &&
          body.p_actor===actor && body.p_session===session && body.p_command.op==="board")
        return Response.json({...body.p_command,role:"teacher",today:"2026-12-14",endsOn:"2027-07-01",roster:[],bank:[],plans:[]});
      if (url.pathname === "/rest/v1/rpc/service_ai_context_25" && body.p_school===school && body.p_selector?.task==="summary")
        return Response.json({role,task:"summary",scopeKey:"a".repeat(64)});
      if (url.pathname === "/rest/v1/rpc/service_ai_ledger_25" && body.p_school===school &&
          body.p_command?.selector?.task==="summary" && body.p_command?.scopeKey==="a".repeat(64)) {
        if (body.p_command.op==="reserve")return Response.json({state:"reserved",remaining:23});
        if (body.p_command.op==="finish")return Response.json({state:"done",remaining:23,text:body.p_command.text});
      }
      if (url.pathname === "/rest/v1/rpc/service_year_workspace_185" && body.p_school === school)
        return Response.json({context:{schoolId:school}});
    }
  }
  return Response.json({error:"unrecognized_fixture_request"}, {status:400});
});

try {
  // SDK getClaims calls the synthetic Auth user endpoint. No signing key,
  // external identity, existing configuration or durable credential is used.
  const encode = value => btoa(JSON.stringify(value)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/, "");
  fixtureIdentity = [encode({alg:"HS256"}),encode({sub:actor,session_id:session,iss:origin(mock)+"/auth/v1",
    aud:"authenticated",aal:"aal1",exp:Math.floor(Date.now()/1000)+60}),encode("synthetic")].join(".");
  Deno.env.set("SUPABASE_URL",origin(mock));
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY","isolated-fixture");
  Deno.env.set("HAIEDU_AI_MODE","off");
  Deno.env.set("HAIEDU_INTERVENTION_MODE","off");
  Deno.env.set("HAIEDU_ADVANCED_ANALYTICS_MODE","off");
  Deno.env.set("HAIEDU_SCHOOL_YEAR_MODE","off");
  Deno.serve = handler => app = serve(options,handler);
  await import("../supabase/functions/academic-year-workspace/index.ts");
  Deno.serve = serve;
  const post = (body={action:"workspace",schoolId:school}) => fetch(origin(app), {method:"POST",headers:{"content-type":"application/json",
    authorization:"Bearer "+fixtureIdentity},body:JSON.stringify(body)});
  const disabled = await post();
  assert.equal(disabled.status,503);
  await disabled.body.cancel();
  assert.deepEqual(calls,[]);
  Deno.env.set("HAIEDU_SCHOOL_YEAR_MODE","v1");
  const response = await post();
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(), {status:200,data:{context:{schoolId:school}}});
  const admission = ["/auth/v1/user","/rest/v1/rpc/service_reserve_session_rate_budgets"];
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles","/rest/v1/rpc/service_year_workspace_185"]);
  calls.length = 0;
  const query={action:"learnerProfile",schoolId:null,offset:0};
  Deno.env.set("HAIEDU_LEARNER_PROFILE_MODE","off");
  const held=await post(query);
  assert.equal(held.status,503);
  await held.body.cancel();
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles"]);
  calls.length=0;
  Deno.env.set("HAIEDU_LEARNER_PROFILE_MODE","rehearsal-v1");
  const profile=await post(query);
  assert.equal(profile.status,200);
  assert.deepEqual(await profile.json(),{status:200,data:{role:"student",readOnly:true,events:[],offset:0,hasMore:false}});
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles","/rest/v1/rpc/service_learner_profile_23"]);
  calls.length=0;
  const selection={action:"advancedAnalytics",schoolId:school,assignmentId:crypto.randomUUID(),
    releaseId:crypto.randomUUID(),yearId:crypto.randomUUID()};
  const personal={action:"exportHistory",schoolId:null};
  const inactive=await post(personal);
  assert.equal(inactive.status,503);
  await inactive.body.cancel();
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles"]);
  calls.length=0;
  Deno.env.set("HAIEDU_ADVANCED_ANALYTICS_MODE","rehearsal-v1");
  const history=await post(personal);
  assert.deepEqual(await history.json(),{status:200,data:{version:"history-24-v1",role,readOnly:true,events:[]}});
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles","/rest/v1/rpc/service_learner_export_24"]);
  calls.length=0;
  role="teacher";
  const staff=await post(selection);
  assert.equal(staff.status,200);
  const report=(await staff.json()).data;
  assert.equal(report.canExport,false);
  assert.equal(report.version,"analytics-24-v1");
  assert.equal(report.progress.growth,null);
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles","/rest/v1/rpc/service_staff_evidence_24"]);
  calls.length=0;
  const {yearId,assignmentId,releaseId}=selection;
  const work={action:"intervention",schoolId:school,command:{op:"board",yearId,assignmentId,releaseId}};
  assert.equal((await (await post(work)).json()).status,503);
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles"]);
  calls.length=0;
  Deno.env.set("HAIEDU_INTERVENTION_MODE","rehearsal-v1");
  const board=await post(work);
  assert.equal(board.status,200);
  assert.deepEqual((await board.json()).data.suggestions,[]);
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles","/rest/v1/rpc/service_intervention_245","/rest/v1/rpc/service_staff_evidence_24"]);
  calls.length=0;
  const advice={action:"assistant",schoolId:school,command:{op:"generate",task:"summary",yearId,assignmentId,releaseId,
    requestId:crypto.randomUUID()}};
  assert.equal((await (await post(advice)).json()).status,503);
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles"]);
  calls.length=0;
  Deno.env.set("HAIEDU_AI_MODE","simulation-v1");
  const summary=await post(advice);
  assert.equal(summary.status,200);
  const generated=(await summary.json()).data;
  assert.equal(generated.simulated,true);
  assert.equal(generated.remaining,23);
  assert.ok(generated.text.length>0);
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles","/rest/v1/rpc/service_ai_context_25",
    "/rest/v1/rpc/service_staff_evidence_24","/rest/v1/rpc/service_ai_ledger_25","/rest/v1/rpc/service_ai_ledger_25"]);
  calls.length=0;
  busy = true;
  const deferred = await post(selection);
  assert.equal(deferred.status,429);
  assert.equal(deferred.headers.get("retry-after"),"45");
  await deferred.body.cancel();
  assert.deepEqual(calls,admission);
  console.log("PASS native Deno and SDK with loopback fixtures, disabled route, workspace, gated learner history, personal download, staff analytics, intervention gates, simulated assistance and deferred admission");
} finally {
  Deno.serve = serve;
  await app?.shutdown();
  await mock.shutdown();
}
