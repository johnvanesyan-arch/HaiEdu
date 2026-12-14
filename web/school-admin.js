import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {appendClassHistory,analyticsClassOptions,analyticsClassLabel} from './class-history.mjs';
import { signOutAccount } from './account-signout.mjs';
import { renderEvidenceGroups } from "./analytics-provenance.mjs";
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { schoolMembershipStatus } from "./school-membership-status.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
const dashboardState = {
  schools: [], invitations: [], years: new Map(), teachers: new Map(), analyticsOptions: null,
};
let teacherRosterLoadVersion = 0;
let analyticsLoadVersion = 0;
let invitationVersion = 0, subjectVersion = 0;
let retired = false, betaTools, nationalTools;
async function syncBetaTools(hint, version) {
  const current=()=>!retired && invitationVersion===version;
  if(!current())return;
  if(!id || hint?.actorId!==id) {
    betaTools?.dispose();
    betaTools=null;
    nationalTools?.dispose();
    nationalTools=null;
    return;
  }
  const school=profile.role==='school_admin';
  const anchor=school?$('overviewMessage'):$('schoolForm');
  if(hint.national!==true){
    nationalTools?.dispose();
    nationalTools=null;
  }
  if(betaTools&&(!hint.national||nationalTools))return;
  try {
    const {mountBetaTools}=await import('./institutional-beta.mjs');
    if(!current())return;
    betaTools??=mountBetaTools({anchor,client:supabase,role:profile.role,actor:id,
      school:()=>school?dashboardState.schools.find(s=>s.id===$('overviewSchool').value):null});
    if(hint.national===true&&!nationalTools){
      const {mountNational}=await import('./national.mjs');
      if(current()&&!nationalTools)nationalTools=mountNational({anchor,client:supabase,actor:id});
    }
  }catch{
    if(current())message('pendingMessage',uiText('admin.school_admin.loadPendingInvites.2',undefined,adminTextHy),true);
  }
}


function message(id, text, error = false) {
  const element = $(id);
  element.textContent = text;
  element.classList.toggle("is-error", error);
  element.classList.toggle("is-success", Boolean(text) && !error);
}

async function emailLimitExceeded(error) {
  if (error?.context?.status !== 429) return false;
  try { return (await error.context.clone().json())?.error === "email_rate_limited"; }
  catch { return false; }
}

async function functionErrorCode(error) {
  try { return (await error?.context?.clone().json())?.error || ""; }
  catch { return ""; }
}

function setButtonBusy(button, busy, busyText) {
  if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent;
  button.disabled = busy;
  if (busy) button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
  button.textContent = busy ? busyText : button.dataset.defaultLabel;
}

function renderOverview() {
  const schoolId = $("overviewSchool")?.value;
  const school = dashboardState.schools.find((item) => item.id === schoolId);
  const years = dashboardState.years.get(schoolId);
  const teachers = dashboardState.teachers.get(schoolId);
  const activeYear = Array.isArray(years) && years.find(year => year.status === "active");
  const activeTeachers = Array.isArray(teachers) ? teachers.filter(teacher =>
    teacher.membership_status === "active" && teacher.account_status === "active") : null;
  const invitations = dashboardState.invitations.filter((invite) => invite.school_id === schoolId);
  $("overviewSchoolCode").textContent = school?.school_code ? uiText("admin.school_admin.renderOverview",{value1:String(school.school_code)},adminTextHy) : "";
  $("overviewYear").textContent = Array.isArray(years)
    ? (activeYear?.label || uiText("admin.school_admin.renderOverview.2",undefined,adminTextHy)) : "—";
  $("overviewTeachers").textContent = activeTeachers ? String(activeTeachers.length) : "—";
  $("overviewClasses").textContent = activeTeachers
    ? String(activeTeachers.flatMap(teacher => Array.isArray(teacher.classes) ? teacher.classes : [])
      .filter(klass => klass.isActive).length) : "—";
  $("overviewInvites").textContent = dashboardState.invitations.length
    ? String(invitations.length) : (schoolId ? "0" : "—");
  if (!schoolId) return message("overviewMessage", uiText("admin.school_admin.renderOverview.3",undefined,adminTextHy), true);
  if (years === null) return message("overviewMessage", uiText("admin.school_admin.loadYears",undefined,adminTextHy), true);
  if (teachers === null) return message("overviewMessage", uiText("admin.school_admin.loadTeacherRoster",undefined,adminTextHy), true);
  if (!Array.isArray(years) || !activeTeachers)
    return message("overviewMessage", uiText("admin.school_admin.loadSchoolAnalytics",undefined,adminTextHy));
  if (!activeYear)
    return message("overviewMessage", uiText("admin.school_admin.renderOverview.4",undefined,adminTextHy));
  if (!activeTeachers.length)
    return message("overviewMessage", uiText("admin.school_admin.renderOverview.5",undefined,adminTextHy));
  message("overviewMessage", uiText("admin.school_admin.renderOverview.6",undefined,adminTextHy));
}

function displayPercent(value) {
  return value !== null && value !== undefined && Number.isFinite(Number(value))
    ? `${Number(value).toLocaleString("hy-AM", { maximumFractionDigits: 1 })}%` : "—";
}

function renderRateMetric(valueId, detailId, progressId, rate, detail) {
  const numeric = Number(rate);
  const available = rate !== null && rate !== undefined && Number.isFinite(numeric);
  $(valueId).textContent = available ? displayPercent(numeric) : "—";
  $(detailId).textContent = detail;
  const progress = $(progressId);
  if (!progress) return;
  progress.hidden = !available;
  progress.value = available ? Math.min(100, Math.max(0, numeric)) : 0;
}

function replaceAnalyticsOptions(select, rows, allLabel, selectedValue = "") {
  select.replaceChildren();
  if (allLabel) select.add(new Option(allLabel, ""));
  for (const row of rows) select.add(new Option(row.label || row.name, row.id));
  const available = [...select.options].some((option) => option.value === selectedValue);
  select.value = available ? selectedValue : "";
}

function renderSchoolAnalytics(payload) {
  const analytics = payload?.analytics;
  if (!analytics) return;
  const enrolledStudents = Number(analytics.enrollment?.students ?? 0);
  const enrollmentContexts = Number(analytics.enrollment?.contexts ?? 0);
  renderRateMetric("analyticsParticipation", "analyticsParticipationDetail", "analyticsParticipationBar",
    analytics.participation?.rate,
    uiText("admin.school_admin.renderSchoolAnalytics",{value1:String(Number(analytics.participation?.students ?? 0)),value2:String(enrolledStudents)},adminTextHy));
  const diagnosticAccuracy = analytics.diagnostic?.averageAccuracy;
  renderRateMetric("analyticsDiagnostic", "analyticsDiagnosticDetail", "analyticsDiagnosticBar",
    analytics.diagnostic?.completionRate,
    uiText("admin.school_admin.renderSchoolAnalytics.3",{value1:String(Number(analytics.diagnostic?.completedContexts ?? 0)),value2:String(Number(analytics.diagnostic?.eligibleContexts ?? enrollmentContexts)),value3:String(diagnosticAccuracy !== null && diagnosticAccuracy !== undefined && Number.isFinite(Number(diagnosticAccuracy)) ? uiText("admin.school_admin.renderSchoolAnalytics.2",{value1:String(displayPercent(diagnosticAccuracy))},adminTextHy) : "")},adminTextHy));
  renderRateMetric("analyticsMastery", "analyticsMasteryDetail", "analyticsMasteryBar",
    analytics.mastery?.passRate,
    uiText("admin.school_admin.renderSchoolAnalytics.4",{value1:String(Number(analytics.mastery?.passedContexts ?? 0)),value2:String(Number(analytics.mastery?.attemptedContexts ?? 0))},adminTextHy));
  $("analyticsReview").textContent = String(Number(analytics.chapterReview?.completedSessions ?? 0));
  $("analyticsReviewDetail").textContent = uiText("admin.school_admin.renderSchoolAnalytics.5",{value1:String(Number(analytics.chapterReview?.students ?? 0)),value2:String(Number(analytics.chapterReview?.qualifyingSessions ?? 0))},adminTextHy);

  renderEvidenceGroups($("analyticsEvidenceGroups"),payload);
  if (!enrollmentContexts) message("analyticsMessage", uiText("admin.school_admin.renderSchoolAnalytics.6",undefined,adminTextHy));
  else if (!Number(analytics.evidence?.exactSessions ?? 0)) message("analyticsMessage", uiText("admin.school_admin.renderSchoolAnalytics.7",undefined,adminTextHy));
  else message("analyticsMessage", "");
}

async function loadSchoolAnalytics({ resetFilters = false } = {}) {
  const version = ++analyticsLoadVersion;
  const schoolId = $("overviewSchool")?.value;
  if (!schoolId) return;
  const refresh = $("refreshAnalyticsBtn");
  if (resetFilters) {
    for (const id of ["analyticsYearFilter", "analyticsProgrammeFilter", "analyticsClassFilter","analyticsReleaseFilter","analyticsUnitFilter"]) $(id).replaceChildren();
    dashboardState.analyticsOptions = null;
    $("analyticsArchivedClasses").checked=false;
  }
  const requestedYearId = resetFilters ? "" : $("analyticsYearFilter").value;
  const requestedProgrammeId = resetFilters ? "" : $("analyticsProgrammeFilter").value;
  const requestedClassId = resetFilters ? "" : $("analyticsClassFilter").value;
  const requestedReleaseId = resetFilters ? "" : $("analyticsReleaseFilter").value;
  const requestedUnitId = resetFilters ? "" : $("analyticsUnitFilter").value;
  for (const id of ["analyticsParticipation","analyticsDiagnostic","analyticsMastery","analyticsReview","analyticsParticipationDetail","analyticsDiagnosticDetail","analyticsMasteryDetail","analyticsReviewDetail"]) $(id).textContent = "—";
  for (const id of ["analyticsParticipationBar","analyticsDiagnosticBar","analyticsMasteryBar"]) $(id).hidden=true;
  $("analyticsEvidenceGroups").replaceChildren();
  message("analyticsMessage", uiText("admin.school_admin.loadSchoolAnalytics",undefined,adminTextHy));
  setButtonBusy(refresh, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));

  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"get-school-performance-analytics", {
      body: {
        schoolId,
        academicYearId: requestedYearId || undefined,
        subjectProgramId: requestedProgrammeId || undefined,
        classId: requestedClassId || undefined,
        curriculumReleaseId: requestedReleaseId || undefined, unitId: requestedUnitId || undefined,
      },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    if (version === analyticsLoadVersion) setButtonBusy(refresh, false, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  }
  if (version !== analyticsLoadVersion || $("overviewSchool").value !== schoolId) return;
  if (error || !data?.analytics || !data?.options) {
    const code = await functionErrorCode(error);
    if (version !== analyticsLoadVersion || $("overviewSchool").value !== schoolId) return;
    message("analyticsMessage", (rateLimitMessage(error) ?? (code === "analytics_scope_unavailable"
      ? uiText("admin.school_admin.loadSchoolAnalytics.3",undefined,adminTextHy)
      : uiText("admin.school_admin.loadSchoolAnalytics.4",undefined,adminTextHy))), true);
    return;
  }

  dashboardState.analyticsOptions = data.options;
  replaceAnalyticsOptions($("analyticsYearFilter"), data.options.academicYears ?? [], null, data.scope?.academicYearId ?? "");
  replaceAnalyticsOptions($("analyticsProgrammeFilter"), data.options.programmes ?? [], uiText("admin.school_admin.loadSchoolAnalytics.5",undefined,adminTextHy), data.scope?.subjectProgramId ?? "");
  const selectedProgrammeId = data.scope?.subjectProgramId ?? "";
  const selectedClassId = data.scope?.classId ?? "";
  if((data.options.classes ?? []).some(row=>row.id===selectedClassId&&row.isActive===false))$("analyticsArchivedClasses").checked=true;
  const classRows = analyticsClassOptions(data.options.classes ?? [], {
    programmeId:selectedProgrammeId,includeArchived:$("analyticsArchivedClasses").checked,selectedId:selectedClassId,
  }).map(row=>({...row,label:analyticsClassLabel(row)}));
  replaceAnalyticsOptions($("analyticsClassFilter"), classRows, uiText("admin.school_admin.loadSchoolAnalytics.6",undefined,adminTextHy), data.scope?.classId ?? "");
  replaceAnalyticsOptions($("analyticsReleaseFilter"),data.options.releases ?? [],uiText("admin.school_admin.loadSchoolAnalytics.7",undefined,adminTextHy),data.scope?.curriculumReleaseId ?? "");
  replaceAnalyticsOptions($("analyticsUnitFilter"),(data.options.units ?? []).filter(row=>row.curriculumReleaseId===data.scope?.curriculumReleaseId),uiText("admin.school_admin.loadSchoolAnalytics.8",undefined,adminTextHy),data.scope?.unitId ?? "");
  renderSchoolAnalytics(data);
}

async function invite(kind, values, messageId, form) {
  const button = form.querySelector("button[type=submit]");
  const teacher=kind==='teacher';
  if (retired || button.disabled || (teacher && ($('teacherSubject').disabled || !values.subjectId))) return;
  const version=subjectVersion;
  const current=()=>!retired && (teacher
    ? version===subjectVersion && $('teacherSchool').value===values.schoolId &&
      $('teacherSubject').value===values.subjectId && $('teacherEmail').value.trim()===values.email
    : $('schoolAdminEmail').value.trim()===values.email && $('schoolName').value.trim()===values.schoolName);
  setButtonBusy(button, true, uiText("admin.school_admin.invite",undefined,adminTextHy));
  message(messageId, "");

  let error = null;
  try {
    ({ error } = await invokeRateAware(supabase,"provision-staff-account", {
      body: { kind, ...values },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    setButtonBusy(button, false, uiText("admin.school_admin.invite",undefined,adminTextHy));
  }

  if (!current())return;
  if (error) {
    const code=await functionErrorCode(error);
    if (!current())return;
    if (code === "mfa_required") {
      message(messageId, (rateLimitMessage(error) ?? (uiText("admin.school_admin.invite.2",undefined,adminTextHy))), true);
      window.setTimeout(() => current() && location.assign("./admin-security.html"), 700);
      return;
    }
    if (error?.context?.status === 429 && code === "email_rate_limited")
      return message(messageId,
        (rateLimitMessage(error) ?? (uiText("admin.school_admin.invite.3",undefined,adminTextHy))), true);
    return message(messageId,
      (rateLimitMessage(error) ?? (uiText("admin.school_admin.invite.4",undefined,adminTextHy))), true);
  }

  if(teacher)$("teacherEmail").value="";
  else form.reset();
  message(messageId, uiText("admin.school_admin.invite.5",undefined,adminTextHy));
  await loadPendingInvites();
}

async function loadPendingInvites() {
  if(retired)return;
  const version=++invitationVersion;
  const list = $("pendingInvites");
  const refreshButton = $("refreshInvitesBtn");
  list.replaceChildren();
  message("pendingMessage", uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy));
  setButtonBusy(refreshButton, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));

  let data;
  let error = null;
  try {
    ({ data, error } = await invokeRateAware(supabase,"manage-staff-invitation", {
      body: { action: "list" },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    if(version===invitationVersion)setButtonBusy(refreshButton, false, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  }

  if(retired||version!==invitationVersion)return;
  if (error || !Array.isArray(data?.invitations)) {
    void syncBetaTools(null,version);
    message("pendingMessage", (rateLimitMessage(error) ?? (uiText("admin.school_admin.loadPendingInvites.2",undefined,adminTextHy))), true);
    return;
  }

  void syncBetaTools(data.betaTools,version);
  const invitations = data.invitations;
  dashboardState.invitations = invitations;
  renderOverview();
  message("pendingMessage", invitations.length ? "" : uiText("admin.school_admin.loadPendingInvites.3",undefined,adminTextHy));

  for (const invite of invitations) {
    const row = document.createElement("article");
    row.className = `invite-row${invite.expired ? " expired" : ""}`;

    const main = document.createElement("div");
    main.className = "invite-main";

    const title = document.createElement("div");
    title.className = "invite-title";

    const roleBadge = document.createElement("span");
    roleBadge.className = "invite-role";
    roleBadge.textContent = invite.kind === "teacher" ? uiText("roles.teacher") : uiText("admin.school_admin.loadPendingInvites.4",undefined,adminTextHy);

    const email = document.createElement("strong");
    email.className = "invite-email";
    email.textContent = invite.recipient_email;

    const scope = document.createElement("p");
    scope.className = "invite-meta";
    scope.textContent = [invite.school_name, invite.subject_name].filter(Boolean).join(" · ") || uiText("admin.school_admin.loadPendingInvites.5",undefined,adminTextHy);

    const expiry = document.createElement("p");
    expiry.className = "invite-expiry";
    const expiresAt = new Date(invite.expires_at).toLocaleString("hy-AM");
    expiry.textContent = invite.expired ? uiText("admin.school_admin.loadPendingInvites.6",undefined,adminTextHy) : uiText("admin.school_admin.loadPendingInvites.7",{value1:String(expiresAt)},adminTextHy);

    title.append(roleBadge, email);
    main.append(title, scope, expiry);

    const actions = document.createElement("div");
    actions.className = "invite-actions";

    if (!invite.expired) {
      const resendButton = document.createElement("button");
      resendButton.type = "button";
      resendButton.className = "ghost";
      resendButton.textContent = uiText("admin.school_admin.loadPendingInvites.8",undefined,adminTextHy);
      resendButton.addEventListener("click", async () => {
        setButtonBusy(resendButton, true, uiText("admin.school_admin.invite",undefined,adminTextHy));
        let result, resendError;
        try {
          ({ data: result, error: resendError } = await invokeRateAware(supabase,"manage-staff-invitation", {
            body: { action: "resend", invitationId: invite.invitation_id },
          }));
        } catch (requestError) {
          resendError = requestError;
        }
        if (resendError || result?.resendRequested !== true) {
          setButtonBusy(resendButton, false, uiText("admin.school_admin.invite",undefined,adminTextHy));
          if (await emailLimitExceeded(resendError))
            return message("pendingMessage", (rateLimitMessage(resendError) ?? (uiText("admin.school_admin.loadPendingInvites.9",undefined,adminTextHy))), true);
          return message("pendingMessage", (rateLimitMessage(resendError) ?? (uiText("admin.school_admin.loadPendingInvites.10",undefined,adminTextHy))), true);
        }
        await loadPendingInvites();
        message("pendingMessage", uiText("admin.school_admin.loadPendingInvites.11",undefined,adminTextHy));
      });
      actions.append(resendButton);
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "ghost danger-ghost";
    button.textContent = uiText("control.cancel");
    button.addEventListener("click", async () => {
      if (!window.confirm(uiText("admin.school_admin.loadPendingInvites.12",undefined,adminTextHy))) return;
      setButtonBusy(button, true, uiText("admin.school_admin.loadPendingInvites.13",undefined,adminTextHy));
      const { data: result, error: revokeError } = await invokeRateAware(supabase,"manage-staff-invitation", {
        body: { action: "revoke", invitationId: invite.invitation_id },
      });
      if (revokeError || result?.revoked !== true) {
        setButtonBusy(button, false, uiText("admin.school_admin.loadPendingInvites.13",undefined,adminTextHy));
        return message("pendingMessage", uiText("admin.school_admin.loadPendingInvites.14",undefined,adminTextHy), true);
      }
      await loadPendingInvites();
      message("pendingMessage", uiText("admin.school_admin.loadPendingInvites.15",undefined,adminTextHy));
    });

    actions.append(button);
    row.append(main, actions);
    list.append(row);
  }
}

function rosterField(label, value) {
  const line = document.createElement("p");
  line.className = "roster-field";
  const heading = document.createElement("strong");
  heading.textContent = label;
  const text = document.createElement("span");
  text.textContent = value;
  line.append(heading, text);
  return line;
}

async function offboardTeacher(teacher, schoolId, button) {
  setButtonBusy(button, true, uiText("admin.school_admin.offboardTeacher",undefined,adminTextHy));
  try {
    const body = { schoolId, membershipId: teacher.membership_id, reason: "administrative" };
    const preview = await invokeRateAware(supabase,"manage-school-teacher", {
      body: { ...body, action: "preview_offboard" },
    });
    if (!preview.error && preview.data?.yearAccess) {
      const access = preview.data.yearAccess;
      if ($("rosterSchool").value !== schoolId) return;
      if (access.actorId !== id || access.schoolId !== schoolId) throw new Error("preview_failed");
      $("yearSchool").value = schoolId;
      if ($("yearSchool").value !== schoolId) throw new Error("preview_failed");
      await loadYears({departureMember: teacher.membership_id});
      if ($("yearSchool").value === schoolId && $("rosterSchool").value === schoolId)
        $("yearPanel").scrollIntoView({block:"start"});
      return;
    }
    const impact = preview.data?.offboarding;
    if (preview.error || !impact?.revision) throw (rateLimitMessage(preview.error) ? preview.error : (new Error("preview_failed")));
    if ($("rosterSchool").value !== schoolId) return;
    const confirmed = window.confirm(
      uiText("admin.school_admin.confirmed.2",{value1:String(teacher.display_name || uiText("admin.school_admin.confirmed",undefined,adminTextHy))},adminTextHy)
      + uiText("admin.school_admin.confirmed.3",{value1:String(impact.activeAssignments),value2:String(impact.activeSubjectGrants)},adminTextHy)
      + uiText("admin.school_admin.confirmed.4",{value1:String(impact.unusedInvitations),value2:String(impact.unusedJoinCodes)},adminTextHy)
      + uiText("admin.school_admin.confirmed.5",undefined,adminTextHy),
    );
    if (!confirmed || $("rosterSchool").value !== schoolId) return;
    setButtonBusy(button, true, uiText("admin.school_admin.offboardTeacher.2",undefined,adminTextHy));
    const result = await invokeRateAware(supabase,"manage-school-teacher", {
      body: { ...body, action: "offboard", revision: impact.revision },
    });
    if (result.error || result.data?.offboarding?.ended !== true) {if(rateLimitMessage(result.error))throw result.error;
      let code = result.data?.error;
      try { code = (await result.error?.context?.clone().json())?.error ?? code; } catch { /* Fall back to general message. */ }
      if (code === "teacher_offboarding_preview_changed") {
        return message("rosterMessage", uiText("admin.school_admin.offboardTeacher.3",undefined,adminTextHy), true);
      }
      throw new Error("offboarding_failed");
    }
    if ($("rosterSchool").value !== schoolId) return;
    await loadTeacherRoster();
    message("rosterMessage", uiText("admin.school_admin.offboardTeacher.4",undefined,adminTextHy));
  } catch(rateError) {
    if ($("rosterSchool").value === schoolId)
      message("rosterMessage", (rateLimitMessage(rateError) ?? (uiText("admin.school_admin.offboardTeacher.5",undefined,adminTextHy))), true);
  } finally {
    setButtonBusy(button, false, "");
  }
}

function teacherCard(teacher, schoolId) {
    const card = document.createElement("article");
    card.className = "roster-card";
    const membership = schoolMembershipStatus(teacher.membership_status);
    const active = membership.key === "active" && teacher.account_status === "active";
    const head = document.createElement("div");
    head.className = "roster-card-head";
    const identity = document.createElement("div");
    const name = document.createElement("h3");
    const nameText = teacher.display_name || uiText("admin.school_admin.nameText",undefined,adminTextHy);
    if (active) {
      const detailLink = document.createElement("a");
      detailLink.className = "roster-teacher-link";
      detailLink.href = `./school-teacher.html?school=${encodeURIComponent(schoolId)}&membership=${encodeURIComponent(teacher.membership_id)}`;
      detailLink.textContent = nameText;
      detailLink.setAttribute("aria-label", uiText("admin.school_admin.teacherCard",{value1:String(nameText)},adminTextHy));
      name.append(detailLink);
    } else {
      name.textContent = nameText;
    }
    const email = document.createElement("p");
    email.className = "roster-email";
    email.textContent = teacher.email || uiText("admin.school_admin.teacherCard.2",undefined,adminTextHy);
    identity.append(name, email);
    const stateBox = document.createElement("div");
    stateBox.className = "roster-state-actions";
    const state = document.createElement("span");
    state.className = `roster-status roster-status-${membership.key}`;
    state.textContent = membership.label;
    stateBox.append(state);
    if (teacher.account_status !== "active") {
      const accountState = document.createElement("span");
      accountState.className = "roster-account-status";
      accountState.textContent = teacher.account_status === "suspended"
        ? uiText("admin.school_admin.teacherCard.3",undefined,adminTextHy)
        : teacher.account_status === "archived"
          ? uiText("admin.school_admin.teacherCard.4",undefined,adminTextHy)
          : uiText("admin.school_admin.teacherCard.5",undefined,adminTextHy);
      stateBox.append(accountState);
    }
    if (teacher.membership_status === "active" || teacher.membership_status === "archived") {
      const archiveButton = document.createElement("button");
      const archived = teacher.membership_status === "archived";
      archiveButton.type = "button";
      archiveButton.className = `ghost roster-archive-button${archived ? "" : " danger-ghost"}`;
      archiveButton.textContent = archived ? uiText("admin.admin.actionButtons.7",undefined,adminTextHy) : uiText("admin.admin.actionButtons.4",undefined,adminTextHy);
      archiveButton.disabled = archived && teacher.account_status !== "active";
      if (archiveButton.disabled) archiveButton.title = uiText("admin.school_admin.teacherCard.6",undefined,adminTextHy);
      archiveButton.addEventListener("click", async () => {
        if (!archived && !window.confirm(
          uiText("admin.school_admin.teacherCard.7",undefined,adminTextHy),
        )) return;
        const version = teacherRosterLoadVersion;
        setButtonBusy(archiveButton, true, archived ? uiText("admin.school_admin.teacherCard.8",undefined,adminTextHy) : uiText("admin.school_admin.teacherCard.9",undefined,adminTextHy));
        const { data, error } = await invokeRateAware(supabase,"manage-school-teacher", {
          body: { action: archived ? "restore" : "archive", schoolId, membershipId: teacher.membership_id },
        }).catch(error => ({error}));
        if (retired || version !== teacherRosterLoadVersion || $("rosterSchool").value !== schoolId) return;
        if (error || data?.updated !== true) {
          setButtonBusy(archiveButton, false, "");
          return message("rosterMessage", (rateLimitMessage(error) ?? (archived
            ? uiText("admin.school_admin.teacherCard.10",undefined,adminTextHy)
            : uiText("admin.school_admin.teacherCard.11",undefined,adminTextHy))), true);
        }
        await loadTeacherRoster({notice: archived
          ? uiText("admin.school_admin.teacherCard.12",undefined,adminTextHy)
          : uiText("admin.school_admin.teacherCard.13",undefined,adminTextHy)});
      });
      stateBox.append(archiveButton);
      const offboardButton = document.createElement("button");
      offboardButton.type = "button";
      offboardButton.className = "ghost danger-ghost roster-archive-button";
      offboardButton.textContent = uiText("admin.school_admin.teacherCard.14",undefined,adminTextHy);
      offboardButton.addEventListener("click", () => offboardTeacher(teacher, schoolId, offboardButton));
      stateBox.append(offboardButton);
    }
    head.append(identity, stateBox);
    card.append(head);

    const subjects = Array.isArray(teacher.subjects) ? teacher.subjects : [];
    card.append(rosterField(uiText("admin.school_admin.teacherCard.15",undefined,adminTextHy), subjects.length
      ? subjects.map((subject) => subject.nameHy).filter(Boolean).join(" · ")
      : uiText("admin.school_admin.teacherCard.16",undefined,adminTextHy)));

    const classes = Array.isArray(teacher.classes) ? teacher.classes : [];
    const classList = document.createElement("div");
    classList.className = "roster-classes";
    const title = document.createElement("strong");
    title.textContent = uiText("nav.classes");
    classList.append(title);
    if (!classes.length) {
      const empty = document.createElement("p");
      empty.textContent = uiText("admin.school_admin.teacherCard.17",undefined,adminTextHy);
      classList.append(empty);
    } else {
      appendClassHistory(classList, classes, rows => {
      const listElement = document.createElement("ul");
      for (const klass of rows) {
        const item = document.createElement("li");
        const scope = [klass.subjectName, klass.gradeNumber ? uiText("admin.school_admin.scope",{value1:String(klass.gradeNumber)},adminTextHy) : ""]
          .filter(Boolean).join(" · ");
        item.textContent = `${klass.name || uiText("home.class.kicker")}${scope ? ` — ${scope}` : ""}${klass.isActive ? "" : uiText("admin.school_admin.teacherCard.18",undefined,adminTextHy)}`;
        listElement.append(item);
      }
      return listElement;
      });
    }
    card.append(classList);
    return card;
}

function appendRosterGroup(container, titleText, teachers, schoolId, archived = false) {
  if (!teachers.length) return;
  const group = document.createElement(archived ? "details" : "section");
  group.className = `roster-group${archived ? " roster-group-archived" : ""}`;
  const title = document.createElement(archived ? "summary" : "h3");
  title.className = "roster-group-title";
  title.textContent = `${titleText} · ${teachers.length}`;
  group.append(title);
  for (const teacher of teachers) group.append(teacherCard(teacher, schoolId));
  container.append(group);
}

function appendRosterHistory(container, teachers, schoolId) {
  if (!teachers.length) return;
  const details = document.createElement("details");
  details.className = "roster-history";
  const summary = document.createElement("summary");
  summary.textContent = uiText("admin.school_admin.appendRosterHistory",{value1:String(teachers.length)},adminTextHy);
  const body = document.createElement("div");
  body.className = "roster-history-body";
  for (const teacher of teachers) body.append(teacherCard(teacher, schoolId));
  details.append(summary, body);
  container.append(details);
}

// The roster and year selectors can move independently of the overview.
// Keep each school's newest read, even if its panel has since moved on.
// A unique token means loading, null means unavailable, [] means empty.
function beginOverviewRead(cache, schoolId) {
  const pending = Symbol();
  cache.set(schoolId, pending);
  renderOverview();
  return rows => {
    if (retired || cache.get(schoolId) !== pending) return;
    cache.set(schoolId, Array.isArray(rows) ? rows : null);
    renderOverview();
  };
}

async function loadTeacherRoster({notice} = {}) {
  const version = ++teacherRosterLoadVersion;
  const schoolId = $("rosterSchool").value;
  const list = $("teacherRoster");
  const refresh = $("refreshTeachersBtn");
  list.replaceChildren();
  if (!schoolId) {
    setButtonBusy(refresh, false, "");
    return;
  }
  const complete = beginOverviewRead(dashboardState.teachers, schoolId);
  message("rosterMessage", uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy));
  setButtonBusy(refresh, true, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  let data, error;
  try {
    ({ data, error } = await invokeRateAware(supabase,"get-school-teachers", {
      body: { schoolId },
    }));
  } catch (requestError) {
    error = requestError;
  } finally {
    if (version === teacherRosterLoadVersion) setButtonBusy(refresh, false, uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  }
  complete(error ? null : data?.teachers);
  if (version !== teacherRosterLoadVersion) return;
  if ($("rosterSchool").value !== schoolId) return;
  if (error || !Array.isArray(data?.teachers)) {
    message("rosterMessage", (rateLimitMessage(error) ?? (uiText("admin.school_admin.loadTeacherRoster",undefined,adminTextHy))), true);
    return;
  }
  message("rosterMessage", notice ?? (data.teachers.length ? "" : uiText("admin.school_admin.loadTeacherRoster.2",undefined,adminTextHy)));
  appendRosterGroup(list, uiText("admin.admin.cards.3",undefined,adminTextHy),
    data.teachers.filter((teacher) => teacher.membership_status === "active"), schoolId);
  appendRosterGroup(list, uiText("admin.school_admin.loadTeacherRoster.3",undefined,adminTextHy),
    data.teachers.filter((teacher) => teacher.membership_status === "archived"), schoolId, true);
  appendRosterHistory(list,
    data.teachers.filter((teacher) => !["active", "archived"].includes(teacher.membership_status)), schoolId);
}

async function loadTeacherSubjects(schoolId) {
  const version=++subjectVersion;
  const subjectSelect = $("teacherSubject");
  subjectSelect.replaceChildren();
  subjectSelect.disabled = true;
  const loadingOption = new Option(uiText("admin.school_admin.loadPendingInvites",undefined,adminTextHy), "");
  loadingOption.disabled = true;
  loadingOption.selected = true;
  subjectSelect.add(loadingOption);

  let options,error;
  try {
    ({data:options,error}=await invokeRateAware(supabase,"get-school-subject-options",{body:{schoolId}}));
  }catch(e){ error=e; }
  if(retired || version!==subjectVersion || $("teacherSchool").value!==schoolId)return null;
  const subjects = options?.subjects;
  subjectSelect.replaceChildren();

  if (error || !Array.isArray(subjects) || !subjects.length) {
    const emptyOption = new Option(uiText("admin.school_admin.emptyOption",undefined,adminTextHy), "");
    emptyOption.disabled = true;
    emptyOption.selected = true;
    subjectSelect.add(emptyOption);
    return false;
  }

  for (const subject of subjects) {
    subjectSelect.add(new Option(subject.nameHy || subject.code, subject.id));
  }
  subjectSelect.disabled = false;
  return true;
}

// The legacy management form stays available only on schools without the
// controlled-year capability. Retire the old view before requesting another.
let yearLoadVersion=0, disposeYear, controlledYear=false;
function releaseYear(){
  yearLoadVersion++;
  disposeYear?.();
  disposeYear=null;
}
async function loadYears({departureMember, notice} = {}) {
  releaseYear();
  const version=yearLoadVersion;
  controlledYear=true;
  message("yearMessage", "");
  setButtonBusy($("yearForm").querySelector("button[type=submit]"), false, "");
  const panel=$('yearPanel');
  panel.classList.add('year-controlled');
  const schoolId = $("yearSchool").value;
  const list = $("yearList");
  list.replaceChildren();
  if (!schoolId) return;
  const current=()=>!retired&&version===yearLoadVersion&&$('yearSchool').value===schoolId;
  const complete = beginOverviewRead(dashboardState.years, schoolId);
  const { data, error } = await invokeRateAware(supabase,"manage-school-academic-year", {
    body: { action: "list", schoolId },
  }).catch(error => ({error}));
  complete(error ? null : data?.years);
  if(!current())return;
  if (error || !Array.isArray(data?.years)) {
    message("yearMessage", (rateLimitMessage(error) ?? (uiText("admin.school_admin.loadYears",undefined,adminTextHy))), true);
    return;
  }
  if (notice) message("yearMessage", notice);
  controlledYear=Boolean(data.yearAccess);
  panel.classList.toggle('year-controlled',controlledYear);
  if(controlledYear){
    try{
      if(data.yearAccess.actorId!==id||data.yearAccess.schoolId!==schoolId)throw Error('year_unavailable');
      const {attachYearWorkspace}=await import('./year-workspace.mjs');
      if(current())disposeYear=attachYearWorkspace({
        root:$('schoolYearWorkspace'),client:supabase,access:data.yearAccess,role:'school_admin',isCurrent:current,
        initial:departureMember?'transfers':'current',departureMember,
        onMembershipChange:()=>{
          if(current()&&$('rosterSchool').value===schoolId)void loadTeacherRoster();
          if(current()&&$('overviewSchool').value===schoolId)void loadSchoolAnalytics({resetFilters:true});
        },
        onChange:context=>{
          dashboardState.years.set(schoolId,[{id:context.yearId,label:context.label,status:'active'}]);
          renderOverview();
          if($('overviewSchool').value===schoolId)void loadSchoolAnalytics({resetFilters:true});
        }
      });
    }catch{if(current())message('yearMessage',uiText('admin.school_admin.loadYears',undefined,adminTextHy),true);}
    return;
  }
  if (!data.years.length) {
    const empty = document.createElement("p");
    empty.className = "subtle";
    empty.textContent = uiText("admin.school_admin.loadYears.2",undefined,adminTextHy);
    list.append(empty);
  }
  const groups = [
    [uiText("admin.school_admin.groups",undefined,adminTextHy), data.years.filter((year) => year.status === "active"), false],
    [uiText("admin.school_admin.groups.2",undefined,adminTextHy), data.years.filter((year) => year.status !== "active"), true],
  ];
  const today = new Date().toISOString().slice(0, 10);
  for (const [titleText, years, archived] of groups) {
    if (!years.length) continue;
    const group = document.createElement(archived ? "details" : "section");
    group.className = `year-group${archived ? " year-group-archived" : ""}`;
    const title = document.createElement(archived ? "summary" : "h3");
    title.className = "year-group-title";
    title.textContent = `${titleText} · ${years.length}`;
    group.append(title);
    for (const year of years) {
      const item = document.createElement("article");
      item.className = "year-row";
      const details = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = year.label;
      const dates = document.createElement("span");
      dates.textContent = `${year.starts_on} – ${year.ends_on}`;
      details.append(name, dates);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `ghost${archived ? "" : " danger-ghost"}`;
      button.textContent = archived ? uiText("admin.admin.actionButtons.7",undefined,adminTextHy) : uiText("admin.admin.actionButtons.4",undefined,adminTextHy);
      const canRestore = year.starts_on <= today && today <= year.ends_on;
      button.disabled = archived && !canRestore;
      if (button.disabled) button.title = uiText("admin.school_admin.loadYears.3",undefined,adminTextHy);
      button.addEventListener("click", async () => {
        if (!archived && !window.confirm(
          uiText("admin.school_admin.loadYears.4",undefined,adminTextHy),
        )) return;
        setButtonBusy(button, true, archived ? uiText("admin.school_admin.teacherCard.8",undefined,adminTextHy) : uiText("admin.school_admin.teacherCard.9",undefined,adminTextHy));
        const { data: result, error: updateError } = await invokeRateAware(supabase,"manage-school-academic-year", {
          body: { action: archived ? "restore" : "archive", schoolId, yearId: year.id },
        }).catch(error => ({error}));
        if (!current()) return;
        if (updateError || result?.updated !== true) {
          setButtonBusy(button, false, "");
          return message("yearMessage", (rateLimitMessage(updateError) ?? (archived
            ? uiText("admin.school_admin.loadYears.5",undefined,adminTextHy)
            : uiText("admin.school_admin.loadYears.6",undefined,adminTextHy))), true);
        }
        const notice = archived
          ? uiText("admin.school_admin.loadYears.7",undefined,adminTextHy)
          : uiText("admin.school_admin.loadYears.8",undefined,adminTextHy);
        if ($("rosterSchool").value === schoolId) void loadTeacherRoster();
        else dashboardState.teachers.set(schoolId, null);
        if ($("overviewSchool").value === schoolId) void loadSchoolAnalytics({ resetFilters: true });
        await loadYears({notice});
      });
      item.append(details, button);
      group.append(item);
    }
    list.append(group);
  }
}

$("overviewSchool").addEventListener("change", async (event) => {
  const schoolId = event.currentTarget.value;
  betaTools?.reset();
  nationalTools?.reset();
  message("teacherMessage","");
  for (const id of ["yearSchool", "rosterSchool", "teacherSchool"]) $(id).value = schoolId;
  message("overviewMessage", uiText("admin.school_admin.loadSchoolAnalytics.2",undefined,adminTextHy));
  const [subjectsLoaded] = await Promise.all([
    loadTeacherSubjects(schoolId), loadYears(), loadTeacherRoster(), loadSchoolAnalytics({ resetFilters: true }),
  ]);
  if (subjectsLoaded===false) message("teacherMessage", uiText("admin.school_admin.page",undefined,adminTextHy), true);
  renderOverview();
});
$("refreshAnalyticsBtn").addEventListener("click", () => loadSchoolAnalytics());
$("analyticsYearFilter").addEventListener("change", () => {
  $("analyticsProgrammeFilter").value = "";
  $("analyticsClassFilter").value = "";
  $("analyticsReleaseFilter").value = ""; $("analyticsUnitFilter").value = "";
  loadSchoolAnalytics();
});
$("analyticsProgrammeFilter").addEventListener("change", () => {
  $("analyticsClassFilter").value = "";
  $("analyticsReleaseFilter").value = ""; $("analyticsUnitFilter").value = "";
  loadSchoolAnalytics();
});
$("analyticsArchivedClasses").addEventListener("change", () => {
  const selected=(dashboardState.analyticsOptions?.classes??[]).find(row=>row.id===$("analyticsClassFilter").value);
  if(!$("analyticsArchivedClasses").checked&&selected?.isActive===false){
    $("analyticsClassFilter").value="";$("analyticsReleaseFilter").value="";$("analyticsUnitFilter").value="";
  }
  loadSchoolAnalytics();
});
$("analyticsClassFilter").addEventListener("change", () => { $("analyticsReleaseFilter").value="";$("analyticsUnitFilter").value="";loadSchoolAnalytics(); });
$("analyticsReleaseFilter").addEventListener("change", () => { $("analyticsUnitFilter").value="";loadSchoolAnalytics(); });
$("analyticsUnitFilter").addEventListener("change", () => loadSchoolAnalytics());
$("yearSchool").addEventListener("change", () => loadYears());
$("yearForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  if (retired || controlledYear || button.disabled) return;
  const version = yearLoadVersion, schoolId = $("yearSchool").value;
  const current = () => !retired && version === yearLoadVersion && $("yearSchool").value === schoolId;
  setButtonBusy(button, true, uiText("admin.school_admin.page.2",undefined,adminTextHy));
  message("yearMessage", "");
  const { data, error } = await invokeRateAware(supabase,"manage-school-academic-year", {
    body: {
      action: "create", schoolId,
      label: $("yearLabel").value.trim(), startsOn: $("yearStart").value, endsOn: $("yearEnd").value,
    },
  }).catch(error => ({error}));
  if (!current()) return;
  if (error || !data?.yearId) {
    const code = data?.error ?? await functionErrorCode(error);
    if (!current()) return;
    setButtonBusy(button, false, "");
    message("yearMessage", rateLimitMessage(error) ?? (code === "school_year_overlap"
      ? uiText("admin.school_admin.page.3",undefined,adminTextHy)
      : uiText("admin.school_admin.page.4",undefined,adminTextHy)), true);
    return;
  }
  if ($("overviewSchool").value === schoolId) void loadSchoolAnalytics({ resetFilters: true });
  await loadYears({notice:uiText("admin.school_admin.page.5",undefined,adminTextHy)});
});

$("refreshTeachersBtn").addEventListener("click", loadTeacherRoster);
$("rosterSchool").addEventListener("change", loadTeacherRoster);
$("refreshInvitesBtn").addEventListener("click", loadPendingInvites);
$("schoolForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await invite("school_admin", {
    schoolName: $("schoolName").value.trim(),
    email: $("schoolAdminEmail").value.trim(),
  }, "schoolMessage", event.currentTarget);
});
$("teacherForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await invite("teacher", {
    schoolId: $("teacherSchool").value,
    subjectId: $("teacherSubject").value,
    email: $("teacherEmail").value.trim(),
  }, "teacherMessage", event.currentTarget);
});
$("teacherSchool").addEventListener("change", async (event) => {
  message("teacherMessage", "");
  const loaded = await loadTeacherSubjects(event.currentTarget.value);
  if (loaded===false) message("teacherMessage", uiText("admin.school_admin.page",undefined,adminTextHy), true);
});
let schoolActor=null;
supabase.auth.onAuthStateChange((event,session) => {
  if(event === "SIGNED_OUT" || (schoolActor && session?.user?.id && session.user.id!==schoolActor)) {
    retired=true;
    releaseYear();
    betaTools?.dispose();
    nationalTools?.dispose();
    ++analyticsLoadVersion;
    ++teacherRosterLoadVersion;
    ++invitationVersion;
    ++subjectVersion;
    for(const key of ["masterPanel","overviewPanel","teachersPanel","yearPanel","teacherPanel","pendingPanel"])
      $(key).classList.add("hidden");
    for(const key of ["analyticsEvidenceGroups","teacherRoster","yearList","pendingInvites","teacherSubject"])
      $(key).replaceChildren();
    $("teacherForm").reset();
    $("schoolForm").reset();
    $("denied").classList.remove("hidden");
  }
});
$("signOutBtn").addEventListener("click", async () => {
  await signOutAccount(supabase, { redirect: "./account-access" });
});

const { data: sessionData } = await supabase.auth.getSession();
const id = sessionData.session?.user?.id;
schoolActor=id;
const { data: profile } = id ? await supabase.from("profiles")
  .select("role,account_status").eq("id", id).maybeSingle() : { data: null };
$("loading").classList.add("hidden");

if (retired || profile?.account_status !== "active" || !["admin", "school_admin"].includes(profile?.role)) {
  $("denied").classList.remove("hidden");
} else {
  $("accountAccessLink").classList.add("hidden");
  $("signOutBtn").classList.remove("hidden");

  if (profile.role === "admin") {
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!retired && assurance?.currentLevel !== "aal2") {
      location.replace("./admin-security.html");
    } else if(!retired) {
      $("masterPanel").classList.remove("hidden");
    }
  }

  if (profile.role === "school_admin") {
    const { data: schools, error: schoolError } = await supabase.from("schools")
      .select("id,name,school_code").order("name");

    if (retired || schoolError || !schools?.length) {
      $("denied").classList.remove("hidden");
    } else {
      dashboardState.schools = schools;
      for (const school of schools) {
        $("overviewSchool").add(new Option(school.name, school.id));
        $("teacherSchool").add(new Option(school.name, school.id));
        $("yearSchool").add(new Option(school.name, school.id));
        $("rosterSchool").add(new Option(school.name, school.id));
      }
      $("overviewPanel").classList.remove("hidden");
      $("yearPanel").classList.remove("hidden");
      $("teacherPanel").classList.remove("hidden");
      $("teachersPanel").classList.remove("hidden");
      const [, subjectsLoaded] = await Promise.all([
        loadYears(),
        loadTeacherSubjects(schools[0].id),
        loadTeacherRoster(),
        loadSchoolAnalytics({ resetFilters: true }),
      ]);
      if (subjectsLoaded===false) message("teacherMessage", uiText("admin.school_admin.page",undefined,adminTextHy), true);
    }
  }

  if (!retired && (profile.role === "admin" || !$("teacherPanel").classList.contains("hidden"))) {
    $("pendingPanel").classList.remove("hidden");
    void loadPendingInvites();
  }
}
