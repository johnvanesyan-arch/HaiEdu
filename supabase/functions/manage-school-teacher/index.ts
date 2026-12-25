import { enforceRateBudget } from "../_shared/rate-budget.mjs";
import { createClient } from "npm:@supabase/supabase-js@2";
import { hasActiveLiveSession } from "../_shared/auth.ts";
import { retryWhileBusy } from "../_shared/curriculum-busy-retry.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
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
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "unauthorized" }, 401);
    const actor = auth.user.id;
    if (!(await hasActiveLiveSession(admin, token, actor)))
      return json({ error: "account_or_session_inactive" }, 403);
    const rateDenied = await enforceRateBudget(req, admin, actor, token, "manage-school-teacher");
    if (rateDenied) return rateDenied;

    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("role,account_status").eq("id", actor).maybeSingle();
    if (profileError) return json({ error: "profile_unavailable" }, 503);
    if (profile?.role !== "school_admin" || profile.account_status !== "active")
      return json({ error: "school_admin_required" }, 403);

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
    if (body.action === "preview_handover" || body.action === "hand_over") {
      const handing = body.action === "hand_over";
      if (typeof body.schoolId !== "string" || !uuid.test(body.schoolId)
        || typeof body.assignmentId !== "string" || !uuid.test(body.assignmentId)
        || (handing && (typeof body.toMembershipId !== "string" || !uuid.test(body.toMembershipId)
          || typeof body.revision !== "string" || !/^[0-9a-f]{32}$/.test(body.revision))))
        return json({ error: "invalid_handover_request" }, 400);
      const { data, error } = handing
        ? await retryWhileBusy(() => admin.rpc("service_hand_over_class_14b", {
          p_actor: actor, p_school: body.schoolId, p_assignment: body.assignmentId,
          p_to_membership: body.toMembershipId, p_expected_revision: body.revision,
        }))
        : await admin.rpc("service_preview_class_handover_14b", {
          p_actor: actor, p_school: body.schoolId, p_assignment: body.assignmentId,
        });
      if (error) {
        for (const code of ["class_handover_preview_changed", "class_handover_teacher_unavailable"])
          if (error.message.includes(code)) return json({ error: code }, 409);
        if (error.message.includes("class_handover_unavailable"))
          return json({ error: "class_handover_unavailable" }, 403);
        console.error("class_handover", error);
        return json({ error: "class_handover_failed" }, 503);
      }
      return json({ handover: data });
    }

    if (!["archive", "restore", "preview_offboard", "offboard"].includes(String(body.action))
      || typeof body.schoolId !== "string" || !uuid.test(body.schoolId)
      || typeof body.membershipId !== "string" || !uuid.test(body.membershipId))
      return json({ error: "invalid_teacher_request" }, 400);

    if (body.action === "preview_offboard" || body.action === "offboard") {
      const reason = body.reason ?? "administrative";
      if (!["withdrawn", "transfer", "year_end", "role_change", "administrative"].includes(String(reason))
        || (body.action === "offboard" && (typeof body.revision !== "string" || !/^[0-9a-f]{32}$/.test(body.revision)))) {
        return json({ error: "invalid_offboarding_request" }, 400);
      }
      const { data, error } = await retryWhileBusy(() => admin.rpc("service_offboard_school_teacher_14b", {
        p_actor: actor, p_school: body.schoolId, p_membership: body.membershipId,
        p_action: body.action === "preview_offboard" ? "preview" : "offboard",
        p_reason: reason, p_expected_revision: body.revision ?? null,
      }));
      if (error) {
        if (error.message.includes("teacher_offboarding_preview_changed"))
          return json({ error: "teacher_offboarding_preview_changed" }, 409);
        if (error.message.includes("teacher_has_open_classes"))
          return json({ error: "teacher_has_open_classes" }, 409);
        if (error.message.includes("school_teacher_unavailable"))
          return json({ error: "school_teacher_unavailable" }, 403);
        console.error("teacher_offboarding", error);
        return json({ error: "teacher_offboarding_failed" }, 503);
      }
      return json({ offboarding: data });
    }

    const archived = body.action === "archive";
    const { data, error } = await retryWhileBusy(() => admin.rpc("service_set_school_teacher_archived_14b", {
      p_actor: actor, p_school: body.schoolId,
      p_membership: body.membershipId, p_archived: archived,
    }));
    if (error) {
      if (error.message.includes("school_teacher_restore_unavailable"))
        return json({ error: "teacher_restore_unavailable" }, 409);
      if (error.message.includes("school_teacher_conflict"))
        return json({ error: "teacher_membership_conflict" }, 409);
      if (error.message.includes("school_teacher_unavailable"))
        return json({ error: "school_teacher_unavailable" }, 403);
      console.error("manage-school-teacher", error);
      return json({ error: "school_teacher_update_failed" }, 503);
    }
    return json({ updated: data === true, archived });
  } catch (error) {
    console.error("manage-school-teacher", error);
    return json({ error: "school_teacher_request_failed" }, 500);
  }
});
