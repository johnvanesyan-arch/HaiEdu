import { enforceRateBudget } from "../_shared/rate-budget.mjs";
import { createClient } from "npm:@supabase/supabase-js@2";
import { hasActiveLiveSession } from "../_shared/auth.ts";
import { curriculumBusy, retryWhileBusy } from "../_shared/curriculum-busy-retry.mjs";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const header = req.headers.get("Authorization");
    if (!url || !key) return json({ error: "server_not_configured" }, 500);
    if (!header) return json({ error: "unauthorized" }, 401);
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = header.replace(/^Bearer\s+/i, "");
    const { data: userData, error: authError } = await admin.auth.getUser(token);
    if (authError || !userData.user) return json({ error: "unauthorized" }, 401);
    const actor = userData.user.id;
    if (!(await hasActiveLiveSession(admin, token, actor)))
      return json({ error: "account_or_session_inactive" }, 403);
    const rateDenied = await enforceRateBudget(req, admin, actor, token, "manage-teacher-subject");
    if (rateDenied) return rateDenied;

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
    if (body.action === 'grant' && typeof body.membershipId === 'string' && uuid.test(body.membershipId)
      && typeof body.subjectId === 'string' && uuid.test(body.subjectId)) {
      const { data, error } = await retryWhileBusy(() => admin.rpc('service_grant_teacher_subject_14b', {
        p_actor: actor, p_teacher_membership: body.membershipId, p_subject: body.subjectId,
      }));
      if (error || !data) return json({ error: "teacher_subject_unavailable" }, 403);
      return json({ authorizationId: data }, 201);
    }
    if (body.action === 'revoke' && typeof body.authorizationId === 'string' && uuid.test(body.authorizationId)) {
      const { data, error } = await retryWhileBusy(() => admin.rpc('service_revoke_teacher_subject_14b', {
        p_actor: actor, p_authorization: body.authorizationId,
      }));
      // The students of an open class cannot work without its teacher's subject.
      if (error?.message?.includes("teacher_subject_in_use")) return json({ error: "teacher_subject_in_use" }, 409);
      if (error || data !== true) return json({ error: "teacher_subject_unavailable" }, 403);
      return json({ revoked: true });
    }
    return json({ error: "invalid_teacher_subject_request" }, 400);
  } catch (error) {
    console.error("manage-teacher-subject", error);
    return json({ error: "teacher_subject_failed" }, 500);
  }
});
