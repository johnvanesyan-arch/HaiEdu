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
let app, fixtureIdentity, busy = false;
const mock = serve(options, async req => {
  const url = new URL(req.url);
  calls.push(url.pathname);
  if (url.pathname === "/auth/v1/user" && req.method === "GET"
    && req.headers.get("authorization") === "Bearer " + fixtureIdentity)
    return Response.json({id:actor});
  if (url.pathname === "/rest/v1/profiles" && req.method === "GET"
    && url.searchParams.get("id") === "eq." + actor)
    return Response.json([{role:"student", account_status:"active"}]);
  if (req.method === "POST") {
    const body = await req.json();
    if (body.p_actor === actor && body.p_session === session) {
      if (url.pathname === "/rest/v1/rpc/service_reserve_session_rate_budgets" && body.p_costs?.app === 1)
        return Response.json({allowed:!busy, retryAfterSeconds:busy ? 45 : 0});
      if (url.pathname === "/rest/v1/rpc/service_learner_profile_23" && body.p_offset === 0)
        return Response.json({role:"student",readOnly:true,events:[],offset:0,hasMore:false});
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
  busy = true;
  const deferred = await post(query);
  assert.equal(deferred.status,429);
  assert.equal(deferred.headers.get("retry-after"),"45");
  await deferred.body.cancel();
  assert.deepEqual(calls,admission);
  console.log("PASS native Deno and SDK with loopback fixtures, disabled route, workspace, gated learner history and deferred admission");
} finally {
  Deno.serve = serve;
  await app?.shutdown();
  await mock.shutdown();
}
