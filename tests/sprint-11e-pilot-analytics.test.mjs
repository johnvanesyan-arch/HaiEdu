import {staticInterfaceSource} from "./fixtures/static-interface-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const activation = readFileSync("supabase/migrations/0032_sprint_11d_activate_reviewed_bank.sql", "utf8");
const analyticsMigration = readFileSync("supabase/migrations/0033_sprint_11e_pilot_item_analytics.sql", "utf8");
const endpoint = readFileSync("supabase/functions/get-pilot-item-analytics/index.ts", "utf8");
const ui = staticInterfaceSource("web/content-evidence-page.js");
const html = readFileSync("web/content-evidence.html", "utf8");

function has(text, pattern, message) {
  assert.match(text, pattern, message);
}

test("11D activation is fail-closed and enforces 12/4/8 capacity", () => {
  has(activation, /11D_activation_gate_not_satisfied/, "activation must fail if review/QA gate is incomplete");
  has(activation, /r\.practice_n<>12 or r\.diagnostic_n<>4 or r\.mastery_n<>8/, "every skill must end at 12/4/8");
  has(activation, /11D_cross_purpose_overlap/, "purpose overlap must be rejected");
  has(activation, /set status='retired'.*form_version=1/s, "Diagnostic v1 must be retired");
  has(activation, /set status='active'.*form_version=2/s, "Diagnostic v2 must be active");
});

test("11E analytics preserves the operational-not-psychometric boundary", () => {
  has(analyticsMigration, /pilot_operational_evidence_not_validated_psychometrics/, "evidence must be explicitly labelled as non-psychometric");
  has(analyticsMigration, /exactRepeatRate/, "integrity report must include exact-repeat rate");
  has(analyticsMigration, /protectedPoolLeakCount/, "integrity report must detect protected-pool leakage");
  has(analyticsMigration, /response_time_ms/, "item evidence must include response time");
  has(analyticsMigration, /help_used/, "item evidence must include help usage");
  has(analyticsMigration, /abandoned_unanswered_count/, "item evidence must include meaningful abandonment signal");
  has(analyticsMigration, /replacementItemId/, "historical provenance must expose replacement identity");
});

test("11E endpoint is admin-only and service-authoritative", () => {
  has(endpoint, /\["admin", "content_admin"\]/, "pilot analytics must be limited to content administrators");
  has(endpoint, /hasActiveLiveSession/, "endpoint must enforce live-session gate");
  has(endpoint, /service_get_pilot_item_analytics/, "endpoint must use the server-side analytics RPC");
});

test("dedicated evidence page surfaces integrity signals without cluttering review work", () => {
  has(html, /Փորձնական տվյալներ/, "pilot evidence must have a dedicated page");
  has(html, /վավերացված հոգեմետրիկ չափումներ չեն/, "page must preserve evidence caveat");
  has(ui, /Կրկնության տոկոս/, "exact-repeat rate must be shown");
  has(ui, /Պաշտպանված բանկի արտահոսք/, "protected-pool leak count must be shown");
  has(ui, /Ազդանշված հարցեր/, "flagged-item count must be shown");
  has(ui, /content-item\.html\?id=/, "flagged items must open the dedicated item workspace");
});

test("evidence page reloads only on explicit unit selection or refresh", () => {
  has(ui, /evidenceUnit.*addEventListener\("change", loadEvidence\)/s, "unit changes must trigger evidence reload");
  has(ui, /refreshEvidenceBtn.*addEventListener\("click", loadEvidence\)/s, "refresh must be explicit");
});

