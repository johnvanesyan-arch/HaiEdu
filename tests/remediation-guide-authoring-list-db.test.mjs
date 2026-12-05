import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const fixture = readFileSync("tests/fixtures/sprint-15a-remediation-authoring.sql", "utf8");
const foundation = readFileSync("supabase/migrations/20260930120000_sprint_15a_remediation_authoring_foundation.sql", "utf8");
const candidate = readFileSync("supabase/updates/sql/20261205091018_admin_guide_list_io.sql", "utf8");
const skillId = "10000000-0000-4000-8000-000000000007";
const templateId = "10000000-0000-4000-8000-000000000009";
const id = (n) => `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const metadataColumns = [
  "guide_scope", "guide_source_id", "subject_id", "subject_code", "subject_name_hy",
  "grade_id", "grade_number", "grade_label_hy", "programmes", "units",
  "skill_id", "skill_code", "skill_name_hy", "item_template_id", "item_template_code",
  "specialization_code", "runtime_version", "runtime_status", "authoring_version",
  "lifecycle_status", "authoring_updated_at",
];
const order = "subject_code, grade_number, skill_code, guide_scope, item_template_code nulls first, specialization_code nulls first, guide_source_id";

async function assertEquivalent(db) {
  const { rows } = await db.query(`
    with previous as (
      select ${metadataColumns.join(", ")}, authoring_content->>'titleHy' as title_hy
      from public.remediation_guide_authoring_catalog_v
    ), current as (
      select ${metadataColumns.join(", ")}, title_hy
      from public.remediation_guide_authoring_list_v
    )
    select (select count(*) from (select * from previous except all select * from current) d)::int as missing,
           (select count(*) from (select * from current except all select * from previous) d)::int as extra
  `);
  assert.deepEqual(rows[0], { missing: 0, extra: 0 });
}

async function insertGuide(db, n, scope = "skill", boundSkillId = skillId) {
  if (scope === "skill") {
    await db.query(`insert into public.skill_remediation_guides
      (id, skill_id, misconception_code, title_hy, strategy_hy, hint_1_hy, hint_2_hy, worked_example_hy, status)
      values ($1, $2, $3, $4, 'strategy', 'hint one', 'hint two', 'example', 'draft')`,
    [id(n), boundSkillId, `case-${n}`, `runtime-${n}`]);
  } else {
    await db.query(`insert into public.item_template_remediation_guides
      (id, item_template_id, trigger_error_code, title_hy, strategy_hy, hint_1_hy, hint_2_hy, worked_example_hy, status)
      values ($1, $2, $3, $4, 'strategy', 'hint one', 'hint two', 'example', 'draft')`,
    [id(n), templateId, `case-${n}`, `runtime-${n}`]);
  }
}

async function insertAuthoring(db, n, scope, version, snapshot, status = "draft") {
  await db.query(`insert into public.remediation_guide_authoring_versions
    (guide_scope, guide_source_id, authoring_version, lifecycle_status,
     content_snapshot, reference_metadata, change_rationale, actor_role, actor_aal, created_at)
    values ($1, $2, $3::integer, $4, $5::jsonb, '{}', 'isolated list regression', 'system', 'system',
      timestamptz '2026-01-01 00:00:00+00' + $3::integer * interval '1 day')`,
  [scope, id(n), version, status, snapshot === null ? null : JSON.stringify(snapshot)]);
}

test("remediation list preserves detail-derived metadata and title without full content", async (t) => {
  const db = new PGlite();
  await db.waitReady;
  t.after(() => db.close());
  await db.exec(fixture);
  await db.exec(foundation);
  const originalDefinition = (await db.query("select pg_get_viewdef('public.remediation_guide_authoring_catalog_v'::regclass) as definition")).rows[0].definition;
  // Hosted projects can grant all table privileges to service_role by default.
  // The new view must reduce its own grant to SELECT rather than inherit writes.
  await db.exec("alter default privileges in schema public grant all on tables to service_role");
  await db.exec(candidate);

  await t.test("preserves missing, null, empty, scalar and latest authored titles", async () => {
    const cases = [
      { scope: "skill", snapshot: undefined, expected: "runtime-1" },
      { scope: "template", snapshot: { titleHy: "authored" }, expected: "authored" },
      { scope: "skill", snapshot: {}, expected: null },
      { scope: "template", snapshot: { titleHy: null }, expected: null },
      { scope: "skill", snapshot: { titleHy: "" }, expected: "" },
      { scope: "template", snapshot: { titleHy: 0 }, expected: "0" },
      { scope: "skill", snapshot: { titleHy: false }, expected: "false" },
    ];
    for (const [offset, item] of cases.entries()) {
      const n = offset + 1;
      await insertGuide(db, n, item.scope);
      if (item.snapshot !== undefined) {
        await insertAuthoring(db, n, item.scope, 1, { titleHy: "older title" });
        await insertAuthoring(db, n, item.scope, 2, item.snapshot, "review");
      }
      const { rows } = await db.query(`select title_hy, authoring_version, lifecycle_status, authoring_updated_at
        from public.remediation_guide_authoring_list_v where guide_source_id=$1`, [id(n)]);
      assert.equal(rows[0].title_hy, item.expected);
      assert.equal(rows[0].authoring_version, item.snapshot === undefined ? 0 : 2);
      assert.equal(rows[0].lifecycle_status, item.snapshot === undefined ? "draft" : "review");
      assert.equal(rows[0].authoring_updated_at?.toISOString() ?? null,
        item.snapshot === undefined ? null : "2026-01-03T00:00:00.000Z");
    }
    await assertEquivalent(db);
  });

  await t.test("retains distinct programme/unit metadata, empty context and other subjects", async () => {
    await db.exec(`
      insert into public.skill_outcomes select * from public.skill_outcomes;
      insert into public.subject_programs values ('${id(100)}', 'other-programme');
      insert into public.units values ('${id(101)}', '${id(100)}', 'SECOND-UNIT', 'Other unit');
      insert into public.topics values ('${id(102)}', '${id(101)}');
      insert into public.learning_outcomes values ('${id(103)}', '${id(102)}');
      insert into public.skill_outcomes values ('${skillId}', '${id(103)}');
      insert into public.subjects values ('${id(104)}', 'english', 'English');
      insert into public.grades values ('${id(105)}', 8, 'Grade 8');
      insert into public.skills values ('${id(106)}', '${id(104)}', '${id(105)}', 'OTHER-SKILL', 'Other skill');
    `);
    await insertGuide(db, 107, "skill", id(106));
    await assertEquivalent(db);
    const existing = (await db.query("select units, programmes from public.remediation_guide_authoring_list_v where guide_source_id=$1", [id(1)])).rows[0];
    assert.equal(existing.units.length, 2);
    assert.equal(existing.programmes.length, 2);
    const other = (await db.query("select subject_code, grade_number, units, programmes from public.remediation_guide_authoring_list_v where guide_source_id=$1", [id(107)])).rows[0];
    assert.deepEqual(other, { subject_code: "english", grade_number: 8, units: [], programmes: [] });
  });

  await t.test("exposes only the narrow columns and leaves the existing detail view unchanged", async () => {
    const { rows } = await db.query(`select column_name from information_schema.columns
      where table_schema='public' and table_name='remediation_guide_authoring_list_v'
      order by ordinal_position`);
    assert.deepEqual(rows.map((row) => row.column_name), [...metadataColumns, "title_hy"]);
    assert.equal((await db.query("select pg_get_viewdef('public.remediation_guide_authoring_catalog_v'::regclass) as definition")).rows[0].definition, originalDefinition);
  });

  await t.test("retains service-only access and invoker RLS", async () => {
    const options = (await db.query("select reloptions from pg_class where oid='public.remediation_guide_authoring_list_v'::regclass")).rows[0].reloptions;
    assert.ok(options.includes("security_invoker=true"));
    const privileges = (await db.query(`select privilege_type from information_schema.role_table_grants
      where table_schema='public' and table_name='remediation_guide_authoring_list_v'
      and grantee='service_role' order by privilege_type`)).rows;
    assert.deepEqual(privileges, [{ privilege_type: "SELECT" }]);
    for (const role of ["anon", "authenticated"]) {
      const result = (await db.query("select has_table_privilege($1, 'public.remediation_guide_authoring_list_v', 'select') as allowed", [role])).rows[0];
      assert.equal(result.allowed, false);
      await db.exec(`set role ${role}`);
      try {
        await assert.rejects(() => db.query("select guide_source_id from public.remediation_guide_authoring_list_v"), /permission denied/);
      } finally {
        await db.exec("reset role");
      }
    }
    await db.exec(`
      alter role service_role bypassrls;
      grant usage on schema public to service_role;
      grant select on all tables in schema public to service_role;
      create role list_rls_probe;
      grant usage on schema public to list_rls_probe;
      grant select on all tables in schema public to list_rls_probe;
      alter table public.skill_remediation_guides enable row level security;
      alter table public.item_template_remediation_guides enable row level security;
      set role list_rls_probe;
    `);
    try {
      assert.equal((await db.query("select count(*)::int as count from public.remediation_guide_authoring_list_v")).rows[0].count, 0);
    } finally {
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    try {
      assert.ok((await db.query("select count(*)::int as count from public.remediation_guide_authoring_list_v")).rows[0].count > 0);
    } finally {
      await db.exec("reset role");
    }
  });

  await t.test("keeps COALESCE semantics even for nullable or JSON-null snapshots", async () => {
    // Production requires object snapshots; relax that only in this rolled-back
    // compatibility probe so the projection also matches SQL/JSON null semantics.
    await db.exec("begin");
    try {
      const checks = await db.query(`select conname from pg_constraint
        where conrelid='public.remediation_guide_authoring_versions'::regclass and contype='c'
        and pg_get_constraintdef(oid) like '%jsonb_typeof(content_snapshot)%'`);
      for (const { conname } of checks.rows) {
        await db.exec(`alter table public.remediation_guide_authoring_versions drop constraint "${conname.replaceAll('"', '""')}"`);
      }
      await db.exec("alter table public.remediation_guide_authoring_versions alter column content_snapshot drop not null");
      await insertGuide(db, 108);
      await insertAuthoring(db, 108, "skill", 1, null);
      await insertGuide(db, 109, "template");
      await db.query(`insert into public.remediation_guide_authoring_versions
        (guide_scope, guide_source_id, authoring_version, lifecycle_status,
         content_snapshot, change_rationale, actor_role, actor_aal)
        values ('template', $1, 1, 'draft', 'null'::jsonb, 'isolated null probe', 'system', 'system')`, [id(109)]);
      await assertEquivalent(db);
      const rows = (await db.query("select guide_source_id,title_hy from public.remediation_guide_authoring_list_v where guide_source_id in ($1,$2) order by guide_source_id", [id(108), id(109)])).rows;
      assert.deepEqual(rows.map((row) => row.title_hy), ["runtime-108", null]);
    } finally {
      await db.exec("rollback");
    }
  });

  await t.test("reduces wide-list payload and temporary IO on more than 1000 isolated guides", async () => {
    await db.exec(`
      insert into public.skill_remediation_guides
        (id,skill_id,misconception_code,title_hy,strategy_hy,hint_1_hy,hint_2_hy,worked_example_hy,status)
      select md5('list-benchmark-'||i)::uuid, '${skillId}', 'bulk-'||i,
        'Bulk '||i, repeat('detail content ', 400), 'hint one','hint two','example','draft'
      from generate_series(1,1050) i;
      insert into public.remediation_guide_authoring_versions
        (guide_scope, guide_source_id, authoring_version, lifecycle_status,
         content_snapshot, reference_metadata, change_rationale, actor_role, actor_aal)
      select 'skill',g.id,1,'draft',
        jsonb_build_object('titleHy', g.title_hy, 'strategyHy', g.strategy_hy),
        jsonb_build_object('sourceTitle',repeat('reference ',200)),
        'isolated bulk fixture','system','system'
      from public.skill_remediation_guides g where misconception_code like 'bulk-%';
      analyze;
      set work_mem='64kB';
    `);
    await assertEquivalent(db);
    const previous = await db.query(`select * from public.remediation_guide_authoring_catalog_v order by ${order} limit 1000`);
    const current = await db.query(`select * from public.remediation_guide_authoring_list_v order by ${order} limit 1000`);
    const oldBytes = Buffer.byteLength(JSON.stringify(previous.rows));
    const newBytes = Buffer.byteLength(JSON.stringify(current.rows));
    assert.equal(current.rows.length, 1000);
    assert.ok(newBytes < oldBytes / 4, `${newBytes} bytes should be much smaller than ${oldBytes}`);
    const lastPage = await db.query(`select guide_source_id from public.remediation_guide_authoring_list_v order by ${order} offset 1000 limit 1000`);
    assert.ok(lastPage.rows.length > 0);
    assert.equal(new Set([...current.rows, ...lastPage.rows].map((row) => row.guide_source_id)).size,
      current.rows.length + lastPage.rows.length);

    const explain = async (view) => (await db.query(`explain (analyze, buffers, format json)
      select * from public.${view} order by ${order} limit 1000`)).rows[0]["QUERY PLAN"][0];
    // Exercise both a constrained-memory regression and the observed hosted
    // setting. These are synthetic comparisons, never production load tests.
    for (const workMem of ["64kB", "2184kB"]) {
      await db.exec(`set work_mem='${workMem}'`);
      const oldPlan = await explain("remediation_guide_authoring_catalog_v");
      const newPlan = await explain("remediation_guide_authoring_list_v");
      const oldTemp = oldPlan.Plan["Temp Written Blocks"] ?? 0;
      const newTemp = newPlan.Plan["Temp Written Blocks"] ?? 0;
      assert.ok(newTemp < oldTemp, `narrow projection should reduce temp writes at ${workMem}: ${newTemp} vs ${oldTemp}`);
      t.diagnostic(JSON.stringify({ isolatedPGlite: true, workMem,
        guides: current.rows.length + lastPage.rows.length, oldBytes, newBytes,
        oldTempBlocks: oldTemp, newTempBlocks: newTemp,
        oldExecutionMs: oldPlan["Execution Time"], newExecutionMs: newPlan["Execution Time"] }));
    }
  });
});
