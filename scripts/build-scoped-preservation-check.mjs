#!/usr/bin/env node
// Offline SQL generation only. This tool never connects to a database.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const identifier = (value) => {
  if (typeof value !== "string" || value.length > 63 || !/^[a-z_][a-z0-9_]*$/.test(value)) {
    throw new Error("invalid_identifier");
  }
  return `"${value}"`;
};
const literal = (value) => {
  if (value === null) return "NULL";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  // Exact decimals and large integers belong in strings; JSON numbers may
  // already have lost precision before they reach this generator.
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  if (typeof value === "string" && !value.includes("\0")) {
    return `E'${value.replaceAll("\\", "\\\\").replaceAll("'", "''")}'`;
  }
  throw new Error("invalid_scope_value");
};

export function buildScopedPreservationCheck(manifest) {
  if (manifest?.formatVersion !== 1 || !Array.isArray(manifest.scopes) || !manifest.scopes.length) {
    throw new Error("explicit_scopes_required");
  }
  const names = new Set();
  const groups = new Map();
  const scopes = manifest.scopes.map((scope) => {
    if (!scope || typeof scope.name !== "string" || !scope.name || names.has(scope.name)) {
      throw new Error("unique_scope_names_required");
    }
    names.add(scope.name);
    if (!["public", "private"].includes(scope.schema)) throw new Error("application_schema_required");
    const relation = `${identifier(scope.schema)}.${identifier(scope.table)}`;
    const equals = scope.equals ?? {};
    if (!equals || Array.isArray(equals) || typeof equals !== "object") throw new Error("invalid_equals");
    const entries = Object.entries(equals).sort(([a], [b]) => a.localeCompare(b));
    if (!entries.length && scope.wholeTable !== true) throw new Error("explicit_whole_table_scope_required");
    const predicate = entries.map(([column, value]) => `r.${identifier(column)} IS NOT DISTINCT FROM ${literal(value)}`)
      .join(" AND ") || "TRUE";
    const key = JSON.stringify([scope.schema, scope.table, entries]);
    if (!groups.has(key)) groups.set(key, { id: groups.size, relation, predicate });
    return { name: scope.name, group: groups.get(key).id };
  });
  const ctes = [...groups.values()].flatMap(({ id, relation, predicate }) => [
    // Materialize each compact digest once: count, ordered aggregate and duplicate
    // scope labels all reuse it. Never sort whole JSON rows or fetch row contents.
    `hashes_${id} AS MATERIALIZED (\n  SELECT md5(to_jsonb(r)::text) AS row_hash FROM ${relation} r WHERE ${predicate}\n)`,
    `summary_${id} AS MATERIALIZED (\n  SELECT count(*) AS row_count, md5(coalesce(string_agg(row_hash, '' ORDER BY row_hash), '')) AS fingerprint FROM hashes_${id}\n)`,
  ]);
  return `-- Read-only; only the explicitly declared scopes are scanned.\nWITH ${ctes.join(",\n")}\n`
    + scopes.map(({ name, group }) => `SELECT ${literal(name)} AS scope, row_count, fingerprint FROM summary_${group}`).join("\nUNION ALL\n")
    + ";\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/build-scoped-preservation-check.mjs SCOPES.json");
  process.stdout.write(buildScopedPreservationCheck(JSON.parse(readFileSync(process.argv[2], "utf8"))));
}
