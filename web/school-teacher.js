import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {appendClassHistory} from './class-history.mjs';
import { signOutAccount } from './account-signout.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);

function showDenied(text) {
  $("loading").classList.add("hidden");
  $("teacherDetailPanel").classList.add("hidden");
  $("deniedMessage").textContent = text;
  $("denied").classList.remove("hidden");
}

function appendSubjects(teacher) {
  const container = $("teacherSubjects");
  container.replaceChildren();
  const subjects = Array.isArray(teacher.subjects) ? teacher.subjects : [];
  if (!subjects.length) {
    const empty = document.createElement("span");
    empty.className = "teacher-subject";
    empty.textContent = uiText("admin.school_teacher.appendSubjects",undefined,adminTextHy);
    container.append(empty);
    return;
  }
  for (const subject of subjects) {
    const chip = document.createElement("span");
    chip.className = "teacher-subject";
    chip.textContent = subject.name || subject.code || uiText("admin.school_teacher.appendSubjects.2",undefined,adminTextHy);
    container.append(chip);
  }
}

function studentRoster(klass) {
  if (!klass.students?.length) {
    const empty = document.createElement("p");
    empty.className = "teacher-class-empty";
    empty.textContent = uiText("admin.school_teacher.studentRoster",undefined,adminTextHy);
    return empty;
  }
  const list = document.createElement("ul");
  list.className = "teacher-student-roster";
  for (const student of klass.students) {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = student.displayName || uiText("admin.admin.roleLabel.3",undefined,adminTextHy);
    const email = document.createElement("span");
    email.textContent = student.email || uiText("admin.school_teacher.studentRoster.2",undefined,adminTextHy);
    item.append(name, email);
    list.append(item);
  }
  return list;
}

function classAccordion(klass) {
  const details = document.createElement("details");
  details.className = "teacher-class-accordion";
  const summary = document.createElement("summary");
  const title = document.createElement("span");
  title.className = "teacher-class-title";
  const name = document.createElement("strong");
  name.textContent = klass.name || uiText("home.class.kicker");
  const context = document.createElement("span");
  context.textContent = [klass.grade?.label, klass.subject?.name, klass.academicYear]
    .filter(Boolean).join(" · ") || uiText("admin.school_teacher.classAccordion",undefined,adminTextHy);
  title.append(name, context);
  const count = document.createElement("span");
  count.className = "teacher-class-count";
  count.textContent = uiText("admin.school_teacher.classAccordion.2",{value1:String(klass.students?.length ?? 0)},adminTextHy);
  summary.append(title, count);
  details.append(summary, studentRoster(klass));
  return details;
}

function renderTeacher(school, teacher) {
  $("teacherName").textContent = teacher.displayName || uiText("roles.teacher");
  $("teacherEmail").textContent = teacher.email || uiText("admin.school_teacher.studentRoster.2",undefined,adminTextHy);
  $("schoolName").textContent = school.name;
  appendSubjects(teacher);
  const classes = $("teacherClasses");
  classes.replaceChildren();
  if (!teacher.classes?.length) {
    const empty = document.createElement("div");
    empty.className = "teacher-detail-empty";
    empty.textContent = uiText("admin.school_teacher.renderTeacher",undefined,adminTextHy);
    classes.append(empty);
  } else {
    appendClassHistory(classes, teacher.classes, rows => {
      const group=document.createElement('div');
      for(const klass of rows)group.append(classAccordion(klass));
      return group;
    });
  }
  $("loading").classList.add("hidden");
  $("denied").classList.add("hidden");
  $("teacherDetailPanel").classList.remove("hidden");
}

$("signOutBtn").addEventListener("click", async () => {
  await signOutAccount(supabase, { redirect: "./account-access" });
});

const { data: auth } = await supabase.auth.getUser();
const userId = auth.user?.id;
const { data: profile } = userId ? await supabase.from("profiles")
  .select("role,account_status").eq("id", userId).maybeSingle() : { data: null };

if (profile?.account_status !== "active" || profile?.role !== "school_admin") {
  showDenied(uiText("admin.school_teacher.page",undefined,adminTextHy));
} else {
  $("accountAccessLink").classList.add("hidden");
  $("signOutBtn").classList.remove("hidden");
  const params = new URLSearchParams(location.search);
  const schoolId = params.get("school");
  const membershipId = params.get("membership");
  if (!schoolId || !membershipId) {
    showDenied(uiText("admin.school_teacher.page.2",undefined,adminTextHy));
  } else {
    const { data, error } = await invokeRateAware(supabase,"get-school-admin-overview", { body: {} });
    const school = data?.schools?.find((item) => item.id === schoolId);
    const teacher = school?.teachers?.find((item) => item.membershipId === membershipId);
    if (error || !school || !teacher) {
      showDenied(uiText("admin.school_teacher.page.3",undefined,adminTextHy));
    } else {
      renderTeacher(school, teacher);
    }
  }
}
