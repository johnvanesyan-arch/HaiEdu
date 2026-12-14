import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { verifyReadIdentity } from "../_shared/teacher-read-identity.mjs";
import { createRateBudgetGate } from "../_shared/rate-budget.mjs";
import { yearSession } from "../_shared/year-access.mjs";
import { yearCommand } from "./year-commands.mjs";

// Rollout is opt-in. Once this endpoint is enabled its actor budget is
// mandatory, independently of the rollout mode for previous endpoints.
const enforceRateBudget = createRateBudgetGate(() => "enforce-v1");
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "Retry-After",
  "Content-Type": "application/json",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};
const fail = (error: string, status: number) => new Response(JSON.stringify({status,error}), {status,headers});
const unavailable = () => fail("year_service_unavailable", 503);
const maxBytes = 2 * 1024 * 1024;

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > maxBytes) return fail("request_too_large", 413);
  const reader = request.body?.getReader();
  if (!reader) return fail("invalid_year_request", 400);
  const decoder = new TextDecoder("utf-8", {fatal:true});
  let size = 0, text = "";
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return fail("request_too_large", 413);
      }
      text += decoder.decode(value,{stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return fail("invalid_year_request", 400);
  } finally {
    reader.releaseLock();
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, {headers});
  if (request.method !== "POST") return fail("method_not_allowed", 405);
  const token = request.headers.get("Authorization")?.match(/^Bearer +([^\s]+)$/i)?.[1];
  if (!token) return fail("unauthorized", 401);
  try {
    if (Deno.env.get("HAIEDU_SCHOOL_YEAR_MODE") !== "v1") return unavailable();
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return unavailable();
    const client = createClient(url, key, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const identity = await verifyReadIdentity(client, token, url);
    if (!identity) return fail("unauthorized", 401);
    const denied = await enforceRateBudget(request,client,identity.id,token,"academic-year-workspace");
    if (denied) return denied;
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
      return fail("invalid_year_request", 415);
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const {data:profile,error} = await client.from("profiles")
      .select("role,account_status").eq("id",identity.id).maybeSingle();
    if (error) return unavailable();
    if (!profile || profile.account_status !== "active" ||
        yearSession(token,identity.id,profile.role === "school_admin") !== identity.sessionId)
      return fail("year_unavailable",403);
    const result = await yearCommand({actorId:identity.id,sessionId:identity.sessionId,role:profile.role,
      ai:Deno.env.get("HAIEDU_AI_MODE") === "simulation-v1",
      interventions:Deno.env.get("HAIEDU_INTERVENTION_MODE") === "rehearsal-v1",
      analytics:Deno.env.get("HAIEDU_ADVANCED_ANALYTICS_MODE") === "rehearsal-v1",
      learnerProfile:Deno.env.get("HAIEDU_LEARNER_PROFILE_MODE") === "rehearsal-v1"},
      body, (name: string, args: Record<string,unknown>) => client.rpc(name,args));
    return new Response(JSON.stringify(result), {status:result.status,headers});
  } catch {
    return unavailable();
  }
});
