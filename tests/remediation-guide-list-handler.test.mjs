import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as rateBudget from "../supabase/functions/_shared/rate-budget.mjs";
import * as validation from "../supabase/functions/_shared/remediation-authoring-validation.mjs";

const source = readFileSync("supabase/functions/manage-remediation-guides/index.ts", "utf8")
  .replace(/^import[\s\S]*?;\n/gm, "");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const summary = (id) => ({ guide_scope: "template", guide_source_id: String(id),
  subject_id: "subject", subject_name_hy: "Առարկա", grade_id: "grade", grade_number: 7,
  programmes: [{ id: "programme", versionLabel: "v1" }], units: [{ id: "unit", titleHy: "Բաժին" }],
  skill_id: "skill", skill_code: "SKILL", skill_name_hy: "Հմտություն", item_template_id: "template",
  item_template_code: "TEMPLATE", title_hy: `Ուղեցույց ${id}`, lifecycle_status: "draft", authoring_version: 3,
  runtime_version: 2, runtime_status: "published" });

function harness({ rows = [], failOffset, role = "content_admin", activeSession = true } = {}) {
  const queries = [];
  const fullGuide = { ...summary("selected"), authoring_content: { titleHy: "Սևագիր", strategyHy: "Ամբողջ բովանդակություն" },
    runtime_content: { titleHy: "Հրապարակված", strategyHy: "Գործող բովանդակություն" },
    reference_metadata: { sourceTitle: "Դասագիրք" } };
  const admin = { auth: { getUser: async () => ({ data: { user: { id: "reviewer" } } }) },
    from(table) {
      const record = { table, orders: [], range: null };
      queries.push(record);
      return {
        select(columns) { record.columns = columns; return this; },
        eq() { return this; }, is() { return this; }, in() { return this; },
        order(column, options) { record.orders.push({ column, ...options }); return this; },
        range(start, end) { record.range = [start, end]; return this; },
        limit() { return this; },
        async maybeSingle() { return { data: table === "profiles" ? { role, account_status: "active" }
          : table === "remediation_guide_authoring_catalog_v" ? fullGuide : null }; },
        then(resolve, reject) {
          const [start, end] = record.range ?? [0, 499];
          const result = table === "remediation_guide_authoring_list_v"
            ? start === failOffset ? { error: { message: "page failed" } } : { data: rows.slice(start, end + 1) }
            : { data: [] };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
    },
  };
  let handler;
  vm.runInNewContext(compiled, { ...rateBudget, ...validation, createClient: () => admin,
    hasActiveLiveSession: async () => activeSession,
    Deno: { env: { get: () => "fixture-only" }, serve: (fn) => { handler = fn; } },
    Response, atob, console: { error() {} } });
  return { queries, fullGuide, async call(action = "list") {
    const token = Buffer.from(JSON.stringify({ aal: "aal1" })).toString("base64url");
    const response = await handler(new Request("https://fixture.test", { method: "POST",
      headers: { Authorization: `Bearer fixture.${token}.fixture`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, guideScope: "template", guideSourceId: "selected" }) }));
    return { status: response.status, body: await response.json() };
  } };
}

test("guide list returns the entire summary catalog beyond the API row cap", async () => {
  const rows = Array.from({ length: 1203 }, (_, index) => summary(index));
  const h = harness({ rows });
  const { status, body } = await h.call();
  assert.equal(status, 200);
  assert.equal(body.guides.length, rows.length);
  assert.deepEqual(body.guides.map((guide) => guide.guideSourceId), rows.map((row) => row.guide_source_id));
  assert.deepEqual(body.guides[0].content, { titleHy: rows[0].title_hy });
  assert.deepEqual(body.guides[0].programmes, rows[0].programmes);
  assert.deepEqual(body.guides[0].units, rows[0].units);
  assert.equal(body.guides[0].authoringVersion, 3);
  assert.equal(body.guides[0].runtimeVersion, 2);
  for (const key of ["runtimeContent", "referenceMetadata", "changeRationale", "actorRole", "actorAal"]) {
    assert.equal(key in body.guides[0], false, `${key} belongs to detail only`);
  }
  const reads = h.queries.filter((query) => query.table === "remediation_guide_authoring_list_v");
  assert.deepEqual(reads.map((query) => query.range), [[0, 499], [500, 999], [1000, 1499]]);
  for (const query of reads) {
    assert.doesNotMatch(query.columns, /\*|authoring_content|runtime_content|reference_metadata|actor_id/);
    assert.equal(query.orders.at(-1).column, "guide_source_id", "unique ordering resolves equal display keys");
  }
  assert.equal(h.queries.some((query) => query.table === "remediation_guide_authoring_catalog_v"), false);
});

test("exact full pages terminate after one empty page, and empty catalogs succeed", async () => {
  for (const length of [0, 500]) {
    const h = harness({ rows: Array.from({ length }, (_, index) => summary(index)) });
    const { status, body } = await h.call();
    assert.equal(status, 200);
    assert.equal(body.guides.length, length);
    assert.equal(h.queries.filter((query) => query.range).length, length ? 2 : 1);
  }
});

test("a later failed page refuses the list instead of returning misleading partial counts", async () => {
  const h = harness({ rows: Array.from({ length: 501 }, (_, index) => summary(index)), failOffset: 500 });
  const { status, body } = await h.call();
  assert.equal(status, 500);
  assert.equal(body.error, "guide_catalog_failed");
  assert.equal("guides" in body, false);
});

test("summary reads retain active-session and authoring-role gates", async () => {
  for (const options of [{ role: "student" }, { role: "teacher" }, { activeSession: false }]) {
    const h = harness(options);
    assert.equal((await h.call()).status, 403);
    assert.equal(h.queries.some((query) => query.table === "remediation_guide_authoring_list_v"), false);
  }
});

test("opening a guide still returns full draft, runtime and reference content", async () => {
  const h = harness();
  const { status, body } = await h.call("get");
  assert.equal(status, 200);
  assert.deepEqual(body.guide.content, h.fullGuide.authoring_content);
  assert.deepEqual(body.guide.runtimeContent, h.fullGuide.runtime_content);
  assert.deepEqual(body.guide.referenceMetadata, h.fullGuide.reference_metadata);
  assert.equal(h.queries.some((query) => query.table === "remediation_guide_authoring_list_v"), false);
});
