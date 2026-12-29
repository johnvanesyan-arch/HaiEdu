// Chapter I decision I-2, option A: the legacy mastery rule registry and its append-only
// activation log. The registry part of the release package in in-memory PGlite; synthetic fixtures only.
// The course-page function and the whole package run in tests/physics-7-u01-pass-rule-integration.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registryDatabase, one, activeRule, activate, ruleRow } from './fixtures/legacy-mastery-rules-db.mjs';

test('registry: two seeded versions, only today\'s rule active, fingerprints computed by the database', async t => {
  const db = await registryDatabase(); t.after(() => db.close());
  const rows = (await db.query('select rule_version,unit_code,fingerprint,encode(sha256(convert_to(criteria::text,\'UTF8\')),\'hex\') expected from private.legacy_mastery_rule_versions order by rule_version')).rows;
  assert.deepEqual(rows.map(r => r.rule_version), ['phy7-u01-i2-v1', 'phy7-u01-v1']);
  for (const r of rows) assert.equal(r.fingerprint, r.expected);
  assert.equal((await one(db, 'select count(*)::int n from private.legacy_mastery_rule_activations')).n, 1);
  assert.equal((await activeRule(db)).ruleVersion, 'phy7-u01-v1');
  // A supplied fingerprint is replaced by the computed one.
  await db.query("insert into private.legacy_mastery_rule_versions(rule_version,unit_code,description,criteria,fingerprint) select 'syn-copy-v1','PHY7-U01','copy',jsonb_set(criteria,'{ruleVersion}','\"syn-copy-v1\"'),'forged' from private.legacy_mastery_rule_versions where rule_version='phy7-u01-v1'");
  assert.match((await ruleRow(db, 'syn-copy-v1')).fingerprint, /^[0-9a-f]{64}$/);
});

test('registry rows are immutable and the activation log is append-only', async t => {
  const db = await registryDatabase(); t.after(() => db.close());
  for (const sql of [
    "update private.legacy_mastery_rule_versions set description='x'",
    "update private.legacy_mastery_rule_versions set criteria=jsonb_set(criteria,'{minimumPercent}','70')",
    "delete from private.legacy_mastery_rule_versions",
    'truncate private.legacy_mastery_rule_versions cascade',
    "update private.legacy_mastery_rule_activations set rule_version='phy7-u01-i2-v1'",
    'delete from private.legacy_mastery_rule_activations',
    'truncate private.legacy_mastery_rule_activations',
  ]) await assert.rejects(db.query(sql), /legacy_mastery_rule_records_immutable/, sql);
  // A row whose criteria name another version or unit is refused.
  await assert.rejects(db.query("insert into private.legacy_mastery_rule_versions(rule_version,unit_code,description,criteria) select 'syn-x-v1','PHY7-U01','x',criteria from private.legacy_mastery_rule_versions where rule_version='phy7-u01-v1'"), /check constraint/);
});

test('activation and rollback each append one audited row; no-op, unknown and cross-unit switches are refused', async t => {
  const db = await registryDatabase(); t.after(() => db.close());
  const on = await activate(db, 'phy7-u01-i2-v1', 'PHY7-U01', 'I-2 isolated activation');
  assert.deepEqual([on.ruleVersion, on.previousRuleVersion], ['phy7-u01-i2-v1', 'phy7-u01-v1']);
  assert.equal((await activeRule(db)).ruleVersion, 'phy7-u01-i2-v1');
  await assert.rejects(activate(db, 'phy7-u01-i2-v1'), /legacy_mastery_rule_already_active/);
  await assert.rejects(activate(db, 'phy7-u01-i9-v1'), /legacy_mastery_rule_unknown/);
  await assert.rejects(activate(db, 'phy7-u01-v1', 'PHY7-U02'), /legacy_mastery_rule_unit_mismatch/);
  const back = await activate(db, 'phy7-u01-v1', 'PHY7-U01', 'isolated rollback');
  assert.deepEqual([back.ruleVersion, back.previousRuleVersion], ['phy7-u01-v1', 'phy7-u01-i2-v1']);
  assert.equal((await activeRule(db)).ruleVersion, 'phy7-u01-v1');
  const log = (await db.query('select rule_version,activated_by,reason from private.legacy_mastery_rule_activations order by activation_sequence')).rows;
  assert.deepEqual(log.map(r => r.rule_version), ['phy7-u01-v1', 'phy7-u01-i2-v1', 'phy7-u01-v1']);
  assert.ok(log.every(r => r.activated_by && r.reason));
});

test('client roles cannot read or switch rules; the service role can only read', async t => {
  const db = await registryDatabase(); t.after(() => db.close());
  for (const role of ['anon', 'authenticated']) {
    for (const fn of ['service_legacy_mastery_active_rule(text)', 'service_legacy_mastery_rule_version(text)', 'service_activate_legacy_mastery_rule(text,text,text,text)'])
      assert.equal((await one(db, "select has_function_privilege($1,$2,'execute') ok", [role, fn])).ok, false, `${role} ${fn}`);
    for (const table of ['private.legacy_mastery_rule_versions', 'private.legacy_mastery_rule_activations'])
      assert.equal((await one(db, "select has_table_privilege($1,$2,'select') ok", [role, table])).ok, false, `${role} ${table}`);
  }
  for (const [fn, ok] of [['service_legacy_mastery_active_rule(text)', true], ['service_legacy_mastery_rule_version(text)', true], ['service_activate_legacy_mastery_rule(text,text,text,text)', false]])
    assert.equal((await one(db, "select has_function_privilege('service_role',$1,'execute') ok", [fn])).ok, ok, fn);
  assert.equal((await one(db, "select has_table_privilege('service_role','private.legacy_mastery_rule_versions','select') ok")).ok, false);
  for (const name of ['forward', 'activate', 'deactivate'])
    assert.match(readFileSync(`supabase/releases/physics-7-u01-pass-rule-1/${name}.sql`, 'utf8'), /John's approval/, name);
});
