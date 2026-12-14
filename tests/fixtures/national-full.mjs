// Real PostgreSQL fixture. Only use with withYearPostgres in the offline
// test container. Keep the PGlite and full-schema installation order equal.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {nationalSQL} from './national-db.mjs';

export function installNational(sql,source=nationalSQL()){
  assert.equal(sql('show server_version_num'),'170006');
  assert.equal(sql('show listen_addresses'),'');
  assert.deepEqual(readdirSync('supabase/releases/sprint-26').filter(n=>n.endsWith('.sql')).sort(),
    ['00-hierarchy.sql','01-analytics.sql','02-curriculum.sql','03-operations.sql','05-api.sql']);
  sql('set client_min_messages=warning;\n'+source);
}
