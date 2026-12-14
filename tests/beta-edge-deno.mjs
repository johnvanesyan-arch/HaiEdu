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
    return Response.json([{role:"school_admin", account_status:"active"}]);
  if (req.method === "POST") {
    const body = await req.json();
    if (body.p_actor === actor && body.p_session === session) {
      if (url.pathname === "/rest/v1/rpc/service_reserve_session_rate_budgets" && body.p_costs?.app === 1)
        return Response.json({allowed:!busy, retryAfterSeconds:busy ? 45 : 0});
      if (url.pathname === "/rest/v1/rpc/service_national_26" && body.p_command?.op === 'directory')
        return Response.json({scope:'none',regions:[],unmapped:null,expiresAt:null});
      if (url.pathname === "/rest/v1/rpc/service_beta_support_19" && body.p_school === school)
        return Response.json({cases:[],offset:0,hasMore:false});
    }
  }
  return Response.json({error:"unrecognized_fixture_request"}, {status:400});
});

try {
  // SDK getClaims calls the synthetic Auth user endpoint. No signing key,
  // external identity, existing configuration or durable credential is used.
  const encode = value => btoa(JSON.stringify(value)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/, "");
  fixtureIdentity = [encode({alg:"HS256"}),encode({sub:actor,session_id:session,iss:origin(mock)+"/auth/v1",
    aud:"authenticated",aal:"aal2",exp:Math.floor(Date.now()/1000)+60}),encode("synthetic")].join(".");
  Deno.env.set("SUPABASE_URL",origin(mock));
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY","isolated-fixture");
  Deno.env.set("HAIEDU_INSTITUTIONAL_BETA_MODE","off");
  Deno.serve = handler => app = serve(options,handler);
  await import("../supabase/functions/institutional-beta/index.ts");
  Deno.serve = serve;
  const post = (body={action:"supportList",schoolId:school,offset:0}) => fetch(origin(app), {method:"POST",headers:{"content-type":"application/json",
    authorization:"Bearer "+fixtureIdentity},body:JSON.stringify(body)});
  const disabled = await post();
  assert.equal(disabled.status,503);
  await disabled.body.cancel();
  assert.deepEqual(calls,[]);
  Deno.env.set("HAIEDU_INSTITUTIONAL_BETA_MODE","rehearsal-v1");
  const response = await post();
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(), {status:200,data:{cases:[],offset:0,hasMore:false}});
  const admission = ["/auth/v1/user","/rest/v1/rpc/service_reserve_session_rate_budgets"];
  assert.deepEqual(calls,[...admission,"/rest/v1/profiles","/rest/v1/rpc/service_beta_support_19"]);
  calls.length = 0;
  const directory = {action:'national',command:{op:'directory'}};
  Deno.env.set('HAIEDU_NATIONAL_MODE','off');
  const off = await post(directory);
  assert.equal(off.status,503);
  await off.body.cancel();
  Deno.env.set('HAIEDU_NATIONAL_MODE','rehearsal-v1');
  const enabled = await post(directory);
  assert.equal(enabled.status,200);
  assert.equal((await enabled.json()).data.scope,'none');
  assert.equal(calls.filter(c=>c.endsWith('service_national_26')).length,1);
  calls.length = 0;
  busy = true;
  const deferred = await post();
  assert.equal(deferred.status,429);
  assert.equal(deferred.headers.get("retry-after"),"45");
  await deferred.body.cancel();
  assert.deepEqual(calls,admission);
  console.log("PASS native Deno and SDK with loopback fixtures, disabled route, beta support list, national discovery and deferred admission");
} finally {
  Deno.serve = serve;
  await app?.shutdown();
  await mock.shutdown();
}
