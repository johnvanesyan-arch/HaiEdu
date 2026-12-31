import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("web/teacher.html");
const js = read("web/teacher.js");

test("teacher skill matrix is explicitly Chapter I analytics", () => {
  assert.match(html, /ՖԻԶԻԿԱ 7 · ԳԼՈՒԽ I/);
  assert.match(html, /Հմտությունների վիճակ/);
  assert.match(html, /Բնության ուսումնասիրության ֆիզիկական մեթոդները/);
  assert.match(html, /Գլուխ I-ի հմտությունների վիճակ/);
});

test("the skills tab leads with the class bars and keeps the pupil table folded", () => {
  for (const id of ["skillOverviewHeadline", "matrixAttentionSummary", "matrixTable", "matrixWrap"]) assert.match(html, new RegExp(`id="${id}"`));
  assert.ok(html.indexOf('id="matrixAttentionSummary"') < html.indexOf('id="matrixTable"'), "bars before the table");
  assert.match(html, /<details id="matrixTable"(?![^>]*\bopen\b)/);
  assert.match(js, /function renderSkillOverview\(klass\)/);
  // The counts that used to be cards are on the table's filter options.
  for (const rule of ["studentMasteryConfirmed", "studentHasNeedsSupport", "studentHasRequiredReview"]) assert.match(js, new RegExp(rule));
});

test("chapter analytics filter students without changing the underlying class summary", () => {
  assert.match(html, /id="matrixStudentFilter"/);
  for (const value of ["all", "needs_support", "required_review", "mastery_confirmed", "no_activity"]) {
    assert.match(html, new RegExp(`value="${value}"`));
  }
  assert.match(js, /function matchesMatrixFilter\(student\)/);
  assert.match(js, /const students = allStudents\.filter\(matchesMatrixFilter\)/);
  assert.match(js, /renderSkillOverview\(klass\)/);
});

test("weak skills are derived only from the server's red and yellow bands", () => {
  const status = read("web/teacher-skill-status.mjs");
  assert.match(js, /classSkillOverview\(klass\.students/);
  assert.match(status, /band === 'needs_support'/);
  assert.match(status, /band === 'developing'/);
  for (const source of [js, status]) assert.doesNotMatch(source, /attentionScore|riskScore|newThreshold/i);
});
