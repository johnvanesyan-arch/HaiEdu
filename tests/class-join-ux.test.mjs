import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {uiText} from "../web/interface-locale.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("student utility navigation keeps Join Class while primary learning nav is entitlement-driven", async () => {
  const shell = await read("web/student-shell.js");
  const courses = await read("web/student-courses.js");
  assert.match(shell, /href="\.\/join\.html">\$\{esc\(uiText\('nav\.student\.joinByCode'\)\)\}/);
  assert.equal(uiText('nav.student.joinByCode'), "Միանալ դասարանին՝ կոդով");
  assert.match(shell, /key: "home"[\s\S]*enabled: true/);
  assert.match(shell, /student-courses\.js/);
  assert.ok(courses.includes("uiText('nav.student.courses')"));
  assert.equal(uiText('nav.student.courses'), "Դասընթացներ");
  assert.match(courses, /studentHomeHref/);
  assert.doesNotMatch(courses, /physics-7\.html/);
  const page = await read("web/course-page.js");
  assert.match(page, /assessment/);
  assert.match(page, /progress/);
});

test("Home class card distinguishes no-class and joined-class states", async () => {
  const home = await read("web/home-dashboard.js");
  const classes = await read("web/home-class.js");
  assert.match(home, /import\("\.\/home-class\.js"\)/);
  assert.match(classes, /learner-access\.mjs/);
  assert.match(await read("web/learner-access.mjs"), /get-student-classes/);
  assert.ok(classes.includes("uiText('home.class.emptyTitle')"));
  assert.ok(classes.includes("uiText('home.class.joinedSingle')"));
  assert.equal(uiText('home.class.emptyTitle'), "Միացեք ձեր ուսուցչի դասարանին");
  assert.equal(uiText('home.class.joinedSingle'), "Դուք միացված եք ուսուցչի դասարանին");
  assert.match(classes, /\.\/join\.html/);
  assert.doesNotMatch(classes, /service_role|answer_key|item_answer_keys/i);
});

test("student class membership endpoint returns authenticated student's enriched active class entitlements", async () => {
  const fn = await read("supabase/functions/get-student-classes/index.ts");
  const access = await read("supabase/functions/_shared/course-access.ts");
  assert.match(fn, /hasActiveLiveSession/);
  assert.match(fn, /student_role_required/);
  assert.match(fn, /getStudentCourseEntitlements/);
  assert.match(fn, /subjectCode/);
  assert.match(fn, /gradeNumber/);
  assert.match(fn, /courseKey/);
  assert.match(fn, /return json\(\{ classes, \.\.\.navigation, \.\.\.\(schoolPlace \? \{ schoolPlace \} : \{\}\) \}\)/);
  assert.match(access, /from\("class_memberships"\)/);
  assert.match(access, /eq\("student_id", studentId\)/);
  assert.match(access, /klass:classes!institutional_enrollment_class/);
  assert.match(access, /klass\.is_active !== true/);
});

test("Join Class utility page uses the shared student design system", async () => {
  const html = await read("web/join.html");
  assert.match(html, /tokens\.css/);
  assert.match(html, /components\.css/);
  assert.match(html, /responsive-qa\.css/);
  assert.match(html, /id="joinCode"/);
  assert.match(html, /id="joinBtn"/);
  assert.match(html, /Վերադառնալ գլխավոր/);
});

test("teacher dashboard supports copying and rotating class invitations", async () => {
  const html = await read("web/teacher.html");
  const js = await read("web/teacher.js");
  assert.match(html, /id="copyCodeBtn"/);
  assert.match(html, /id="copyInviteBtn"/);
  assert.match(html, /id="rotateCodeBtn"/);
  assert.match(html, /id="copyCodeStatus"/);
  assert.match(html, /id="institutionalGenerateJoinCodeBtn"/);
  assert.match(html, /id="institutionalJoinCodeList"/);
  assert.match(js, /navigator\.clipboard\.writeText\(value\)/);
  assert.match(js, /create_code/);
  assert.match(js, /revoke_code/);
  assert.match(js, /copyJoinCode/);
  assert.match(js, /copyInviteLink/);
  assert.match(js, /rotate_join_code/);
});
