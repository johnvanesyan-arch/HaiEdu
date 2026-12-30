import * as rateFeedbackBindings from '../web/rate-budget-feedback.mjs';
import * as rateBudgetBindings from '../supabase/functions/_shared/rate-budget.mjs';
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { stripTypeScriptTypes } from "node:module";

const studentTables = [
  "learning_source_family_exposures",
  "written_work",
  "class_memberships",
  "institutional_class_enrollments",
  "attempts",
  "learning_sessions",
  "student_skill_mastery",
  "remediation_events",
];

async function invokePrivacy(role, {body = {}, compatibilityError = false, curriculumWorkError = false, curriculumTransitionError = false, deletionRequests = []} = {}) {
  let handler;
  const reads = [];
  const compatibilityCalls = [];
  const curriculumWorkCalls = [];
  const curriculumTransitionCalls = [];
  const loggedErrors = [];
  const counts = {
    class_memberships: 2,
    institutional_class_enrollments: 1,
    institutional_invitations: 3,
    attempts: 4,
    learning_sessions: 5,
    student_skill_mastery: 6,
    remediation_events: 7,
    teacher_assignments: 8,
    institutional_join_codes: 9,
    security_audit_log: 10,
    item_reviews: 11,
  };
  const client = {
    rpc: async (name, args) => {
      if(name==='service_curriculum_transition_privacy_counts'){
        assert.equal(args.p_user_id,'user-a');
        assert.deepEqual(Object.keys(args),['p_user_id']);
        curriculumTransitionCalls.push({...args});
        return curriculumTransitionError ? {data:null,error:{message:'private transition participant diagnostic'}}
          : {data:{participations:role==='student'?3:0,operationsAsActor:['content_admin','admin'].includes(role)?2:0},error:null};
      }
      if(name==='service_curriculum_work_privacy_counts'){
        assert.equal(args.p_user_id,'user-a');
        assert.deepEqual(Object.keys(args),['p_user_id']);
        curriculumWorkCalls.push({...args});
        return curriculumWorkError ? {data:null,error:{message:'private unfinished-work diagnostic'}}
          : {data:{holds:role==='student'?2:0},error:null};
      }
      if(name==='service_baseline_compatibility_privacy_counts'){
        assert.equal(args.p_user_id,'user-a');
        assert.deepEqual(Object.keys(args),['p_user_id']);
        compatibilityCalls.push({...args});
        return compatibilityError
          ? {data:null,error:{message:'private SQL diagnostic',details:'private mapping details'}}
          : {data:{baselineCompatibilityMappings:role==='student'?1:0,
            compatibilityVersionsAuthored:role==='content_admin'?2:0,
            compatibilityDecisions:role==='content_admin'?3:0},error:null};
      }
      if(name==='service_teacher_task_privacy_counts'){assert.equal(args.p_user_id,'user-a');return{data:{drafts:role==='teacher'?3:0,received:role==='student'?2:0},error:null};}
      if(name==='service_resource_assignment_privacy_counts'){assert.ok(['teacher','student'].includes(role));assert.equal(args.p_user_id,'user-a');return {data:{materialAssignmentsReceived:4,materialAssignmentsSent:2},error:null};}
      if(name==='service_teacher_feedback_privacy_counts'){assert.equal(role,'teacher');assert.equal(args.p_user,'user-a');return{data:{feedbackDrafts:1,feedbackSnippets:2,feedbackReceipts:3},error:null};}
      assert.equal(name, 'service_unit_material_privacy_counts');
      assert.equal(args.p_user_id, 'user-a');
      return {data:{materialVersions:2,materialReviews:3,materialEvents:5},error:null};
    },
    auth: {
      getUser: async () => ({
        data: { user: { id: "user-a", email: "user@example.com" } },
        error: null,
      }),
    },
    from(table) {
      reads.push(table);
      if (table === "account_deletion_requests") {
        // Enough of the query builder to answer with the rows the filters ask for.
        let rows = [...deletionRequests].sort((a, b) => b.requested_at.localeCompare(a.requested_at));
        const requests = {
          select: () => requests, order: () => requests, limit: () => requests,
          eq: (key, value) => { rows = rows.filter((row) => row[key] === value); return requests; },
          or: (text) => { const pairs = text.split(",").map((part) => part.split(".eq.")); rows = rows.filter((row) => pairs.some(([key, value]) => row[key] === value)); return requests; },
          maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        };
        return requests;
      }
      const query = new Proxy({}, {
        get(_, key) {
          if (key === "then") {
            return (done) => done({
              data: table === "profiles"
                ? { role, display_name: "Test user", account_status: "active", created_at: "2026-09-01T00:00:00Z" }
                : table === "institutional_memberships"
                  ? [{ id: "membership-a" }]
                  : null,
              count: counts[table] ?? 0,
              error: null,
            });
          }
          return () => query;
        },
      });
      return query;
    },
  };

  const source = readFileSync("supabase/functions/get-my-privacy/index.ts", "utf8")
    .replace(/^import .*;\n/gm, "");
  vm.runInNewContext(stripTypeScriptTypes(source), Object.assign({...rateBudgetBindings,
    createClient: () => client,
    Deno: { env: { get: () => "configured" }, serve: (fn) => { handler = fn; } },
    Response,
    console: {...console,error:(...args)=>loggedErrors.push(args.map(value=>String(value)).join(' '))},
  },rateFeedbackBindings));
  const response = await handler(new Request("https://test.invalid", {
    method: "POST",
    headers: { Authorization: "Bearer test" },
    body: JSON.stringify(body),
  }));
  return { status: response.status, payload: await response.json(), reads, compatibilityCalls, curriculumWorkCalls, curriculumTransitionCalls, loggedErrors };
}

test("student privacy inventory includes learning data and both enrollment systems", async () => {
  const result = await invokePrivacy("student");
  assert.equal(result.status, 200);
  for (const table of studentTables) assert.ok(result.reads.includes(table), table);
  assert.equal(result.payload.dataInventory.kind, "student");
  assert.equal(result.payload.dataInventory.materialAssignmentsReceived,4);
  assert.equal(result.payload.dataInventory.materialAssignmentsSent,undefined);
  assert.equal(result.payload.dataInventory.classMemberships, 3);
  assert.equal(result.payload.dataInventory.invitationsReceived, 3);
  assert.deepEqual(result.payload.dataInventory.baselineCompatibility,{
    baselineCompatibilityMappings:1,compatibilityVersionsAuthored:0,compatibilityDecisions:0,
  });
  assert.deepEqual(result.compatibilityCalls,[{p_user_id:'user-a'}]);
  assert.deepEqual(result.curriculumWorkCalls,[{p_user_id:'user-a'}]);
  assert.deepEqual(result.payload.dataInventory.curriculumWork,{holds:2});
  assert.deepEqual(result.curriculumTransitionCalls,[{p_user_id:'user-a'}]);
  assert.deepEqual(result.payload.dataInventory.curriculumTransitions,{participations:3,operationsAsActor:0});
  assert.equal(result.reads.includes("security_audit_log"), false);
  assert.equal(result.reads.includes("teacher_assignments"), false);
});

for (const role of ["teacher", "school_admin", "content_admin", "admin"]) {
  test(`${role} privacy inventory never queries student-performance tables`, async () => {
    const result = await invokePrivacy(role);
    assert.equal(result.status, 200);
    for (const table of studentTables) {
      assert.equal(result.reads.includes(table), false, `${role} queried ${table}`);
    }
    assert.equal(result.payload.dataInventory.kind, role);
    assert.deepEqual(result.compatibilityCalls,[{p_user_id:'user-a'}]);
    assert.deepEqual(result.curriculumWorkCalls,[{p_user_id:'user-a'}]);
    assert.deepEqual(result.payload.dataInventory.curriculumWork,{holds:0});
    assert.deepEqual(result.curriculumTransitionCalls,[{p_user_id:'user-a'}]);
    assert.deepEqual(result.payload.dataInventory.curriculumTransitions,{participations:0,operationsAsActor:['content_admin','admin'].includes(role)?2:0});
    assert.deepEqual(result.payload.dataInventory.baselineCompatibility,{
      baselineCompatibilityMappings:0,compatibilityVersionsAuthored:role==='content_admin'?2:0,
      compatibilityDecisions:role==='content_admin'?3:0,
    });
    assert.ok(result.reads.includes("security_audit_log"));
    if (["content_admin", "admin"].includes(role)) {
      assert.ok(result.reads.includes("written_task_versions"));
      assert.equal(result.payload.dataInventory.writtenTaskReviews, 0);
      assert.equal(result.payload.dataInventory.materialVersions, 2);
      assert.equal(result.payload.dataInventory.materialReviews, 3);
      assert.equal(result.payload.dataInventory.materialEvents, 5);
    }
  });
}

test("teacher inventory reports only teacher-owned institutional records", async () => {
  const result = await invokePrivacy("teacher");
  assert.deepEqual(result.payload.dataInventory, {
    kind: "teacher",
    teacherTasks:{drafts:3,received:0},
    baselineCompatibility:{baselineCompatibilityMappings:0,compatibilityVersionsAuthored:0,compatibilityDecisions:0},
    curriculumWork:{holds:0},
    curriculumTransitions:{participations:0,operationsAsActor:0},
    institutionalMemberships: 1,
    teachingAssignments: 8,
    materialAssignmentsSent: 2,
    writtenReviews: 0,
    feedbackDrafts:1,feedbackSnippets:2,feedbackReceipts:3,
    invitationRecords: 12,
    auditEvents: 10,
  });
  for (const table of [
    "institutional_memberships",
    "teacher_assignments",
    "institutional_invitations",
    "institutional_join_codes",
    "security_audit_log",
  ]) assert.ok(result.reads.includes(table), table);
});

test("compatibility privacy counts ignore client-supplied user and actor selectors for every role", async () => {
  for(const role of ['student','teacher','school_admin','content_admin','admin']){
    const result=await invokePrivacy(role,{body:{userId:'other-user',p_user_id:'other-user',actorId:'other-user'}});
    assert.equal(result.status,200);
    assert.equal(result.payload.account.id,'user-a');
    assert.deepEqual(result.compatibilityCalls,[{p_user_id:'user-a'}]);
    assert.deepEqual(result.curriculumWorkCalls,[{p_user_id:'user-a'}]);
    assert.deepEqual(result.curriculumTransitionCalls,[{p_user_id:'user-a'}]);
  }
});

test("transition privacy failure uses the verified actor and a fixed error without participant diagnostics", async () => {
  const result=await invokePrivacy('student',{curriculumTransitionError:true,body:{userId:'other-user',actorId:'other-user'}});
  assert.equal(result.status,500);
  assert.deepEqual(result.payload,{error:'privacy_dashboard_failed',detail:'curriculum_transition_inventory_failed'});
  assert.deepEqual(result.curriculumTransitionCalls,[{p_user_id:'user-a'}]);
  assert.equal(JSON.stringify([result.payload,result.loggedErrors]).includes('private transition participant diagnostic'),false);
});

test("unfinished-work privacy counts are self-derived and hide private failures", async () => {
  const result=await invokePrivacy('student',{curriculumWorkError:true,body:{userId:'other-user'}});
  assert.equal(result.status,500);
  assert.deepEqual(result.payload,{error:'privacy_dashboard_failed',detail:'curriculum_work_inventory_failed'});
  assert.deepEqual(result.curriculumWorkCalls,[{p_user_id:'user-a'}]);
  assert.equal(JSON.stringify([result.payload,result.loggedErrors]).includes('private unfinished-work diagnostic'),false);
});

test("compatibility count failures expose the fixed inventory label without SQL diagnostics", async () => {
  const result=await invokePrivacy('student',{compatibilityError:true});
  assert.equal(result.status,500);
  assert.deepEqual(result.payload,{error:'privacy_dashboard_failed',detail:'compatibility_inventory_failed'});
  assert.deepEqual(result.compatibilityCalls,[{p_user_id:'user-a'}]);
  assert.equal(JSON.stringify([result.payload,result.loggedErrors]).includes('private SQL diagnostic'),false);
  assert.equal(JSON.stringify([result.payload,result.loggedErrors]).includes('private mapping details'),false);
});

test("privacy interface has role-specific inventory copy and anchors", () => {
  const html = readFileSync("web/privacy.html", "utf8");
  const js = readFileSync("web/privacy.js", "utf8");
  assert.match(html, /id="inventoryTitle"/);
  assert.match(html, /id="inventoryDescription"/);
  assert.match(html, /id="inventoryMinimization"/);
  assert.match(js, /school_admin: "Դպրոցի ադմին"/);
  assert.match(js, /Աշակերտների արդյունքները այստեղ չեն ներկայացվում/);
  assert.match(js, /Դասավանդման նշանակումներ/);
  assert.match(js, /Բովանդակության ստուգումներ/);
  assert.match(js, /Հարթակի ադմինի պրոֆիլում/);
});

test("an administrator's own page never shows a deletion request made for someone else", async () => {
  const own = { id: "own", user_id: "user-a", requester_user_id: "user-a", status: "rejected", resolution_code: "legal_hold", requested_at: "2026-12-01T00:00:00Z" };
  const forPupil = { id: "pupil", user_id: "user-b", requester_user_id: "user-a", status: "pending", resolution_code: "admin_archived_account", requested_at: "2026-12-20T00:00:00Z" };
  assert.equal((await invokePrivacy("admin", { deletionRequests: [forPupil] })).payload.latestDeletionRequest, null);
  assert.equal((await invokePrivacy("admin", { deletionRequests: [forPupil, own] })).payload.latestDeletionRequest.id, "own");
  assert.equal((await invokePrivacy("student", { deletionRequests: [own] })).payload.latestDeletionRequest.resolution_code, "legal_hold");
});
