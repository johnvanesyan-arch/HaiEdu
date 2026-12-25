import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { buildScopedPreservationCheck } from "../scripts/build-scoped-preservation-check.mjs";

test("scoped checks preserve multiplicity, detect changes, and scan duplicate scopes once", async () => {
  const db = new PGlite();
  try {
    await db.exec("create table public.check_fixture (scope text, content text); insert into check_fixture values ('selected','a'),('selected','a'),('other','b');");
    const manifest = { formatVersion: 1, scopes: [
      { name: "selected", schema: "public", table: "check_fixture", equals: { scope: "selected" } },
      { name: "same scope, reused", schema: "public", table: "check_fixture", equals: { scope: "selected" } },
    ] };
    const query = buildScopedPreservationCheck(manifest);
    const before = (await db.query(query)).rows;
    assert.equal(before[0].row_count, 2);
    assert.equal(before[0].fingerprint, before[1].fingerprint);
    const plan = JSON.stringify((await db.query(`explain (format json) ${query}`)).rows);
    assert.equal((plan.match(/"Relation Name":"check_fixture"/g) ?? []).length, 1);
    await db.exec("update check_fixture set content='outside scope' where scope='other';");
    assert.deepEqual((await db.query(query)).rows, before);
    await db.exec("delete from check_fixture where ctid=(select ctid from check_fixture where scope='selected' limit 1);");
    const after = (await db.query(query)).rows;
    assert.equal(after[0].row_count, 1);
    assert.notEqual(after[0].fingerprint, before[0].fingerprint);
    await db.exec("update check_fixture set content='changed' where scope='selected';");
    assert.notEqual((await db.query(query)).rows[0].fingerprint, after[0].fingerprint);
  } finally { await db.close(); }
});

test("scope SQL quotes literal content and handles nulls without expanding its read scope", async () => {
  const db = new PGlite();
  try {
    await db.exec("create table public.check_fixture (scope text, content text);");
    const value = "\\'; drop table public.check_fixture; --";
    await db.query("insert into check_fixture values ($1,null)", [value]);
    await db.exec("set standard_conforming_strings=off");
    const query = buildScopedPreservationCheck({ formatVersion: 1, scopes: [
      { name: "quoted ' label", schema: "public", table: "check_fixture", equals: { scope: value, content: null } },
    ] });
    const rows = (await db.query(query)).rows;
    assert.equal(rows[0].scope, "quoted ' label");
    assert.equal(rows[0].row_count, 1);
    assert.equal((await db.query("select count(*)::int n from check_fixture")).rows[0].n, 1);
  } finally { await db.close(); }
});

test("unscoped reads and invalid identifiers fail before any SQL is generated", () => {
  const scope = { name: "test", schema: "public", table: "items" };
  for (const manifest of [{}, { formatVersion: 1, scopes: [] },
    { formatVersion: 1, scopes: [scope] },
    { formatVersion: 1, scopes: [{ ...scope, schema: "auth", wholeTable: true }] },
    { formatVersion: 1, scopes: [{ ...scope, table: "items;drop", wholeTable: true }] },
    { formatVersion: 1, scopes: [{ ...scope, table: "a".repeat(64), wholeTable: true }] },
    { formatVersion: 1, scopes: [{ ...scope, equals: { ["a".repeat(64)]: "value" } }] },
    { formatVersion: 1, scopes: [{ ...scope, equals: { id: Number.MAX_SAFE_INTEGER + 1 } }] },
    { formatVersion: 1, scopes: [{ ...scope, equals: { amount: 1.25 } }] }]) {
    assert.throws(() => buildScopedPreservationCheck(manifest));
  }
  assert.match(buildScopedPreservationCheck({ formatVersion: 1, scopes: [{ ...scope, wholeTable: true }] }), /WHERE TRUE/);
  assert.match(buildScopedPreservationCheck({ formatVersion: 1, scopes: [{ ...scope,
    equals: { id: "9007199254740993", amount: "1.25" } }] }), /9007199254740993/);
});
