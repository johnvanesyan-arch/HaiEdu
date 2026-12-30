import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { skillReadiness } from "../supabase/functions/_shared/skill-readiness.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("recent recovery remains hint-aware across dashboard and session gates", async () => {
  const dashboard = await read("supabase/functions/get-student-dashboard/index.ts");
  const sessionItem = await read("supabase/functions/get-session-item/index.ts");
  const startSession = await read("supabase/functions/start-learning-session/index.ts");

  assert.match(
    dashboard,
    /select\("skill_id, item_id, correct, hint_used, created_at"\)/,
    "dashboard must load hint_used for recovery decisions",
  );
  for (const [name, source] of [["dashboard", dashboard], ["mastery eligibility", startSession]]) {
    assert.match(source, /skillReadiness\(mastery[^;]*attempts, skill\.id, MASTERY_THRESHOLD\)/, `${name} must use the shared rule`);
  }
  const low = { score: 0.3, evidenceCount: 9 };
  const recovered = (...help) => skillReadiness(low, help.map((hint_used, n) => ({ skill_id: "a", item_id: n, correct: true, hint_used })), "a", 0.72).complete;
  assert.equal(recovered(false, false, true, false, false), true, "four independent correct answers of five recover");
  assert.equal(recovered(false, false, true, true, false), false, "recovery must count only independent correct answers");
  assert.match(
    sessionItem,
    /row\.correct === true && Number\(row\.hint_level_used \?\? 0\) === 0/,
    "practice early completion must remain hint-aware",
  );
});
