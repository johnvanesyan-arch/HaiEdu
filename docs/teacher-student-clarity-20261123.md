# Teacher/student clarity — 23 November 2026

**Verified product release — 23 November 2026.** Owner-approved PR545 merged as `7b36fe4e`, preserving the reviewed tree. Reviewed/exact-main CI, all three security analyses, fresh full public static verification and approved reporting registration/readback pass. See the [release record](teacher-student-clarity-release-20261123.md). The candidate statements below preserve the earlier local checkpoint; they do not describe current product status. Publication/merge of this separate documentation record remain separate.

## Historical implementation candidate

## Scope and delivery boundary

John approved audit items 1–3 together: accurate Library failure counts, clearer student assignment context, and an explanation that opening/downloading materials does not record completed work. This candidate starts from released main `fbb74b1feec1e59ddc7bd1dd7175574b92f1e6e4`. The separate phone-navigation proposal is outside this change. The preceding tablet-header repair remains released.

This is a browser-only candidate. No backend schema, function, permission, learning rule, submission state or assessment policy changes. Publication, exact-head CI, owner release approval, merge coordination, build-specific reporting registration and hosted verification remain separate release gates. Production is unchanged. The exact-build [reporting registration statement](evidence/teacher-student-clarity-registration-20261123.sql) is prepared for review only and has not been executed.

Owner usability acceptance: not given.

## Before and after

1. **Library counts:** a failed or unfinished read previously showed zero and could become a false empty result when a filter changed. Unloaded, loading and failed reads now show “—”; a successful empty read still shows zero. Existing refresh/retry behavior remains available. Account/context changes clear previous counts, and late replies cannot supply a new context's totals. This shared behavior covers embedded and standalone teacher Library, content staff and learner materials.
2. **Assignment identity:** My work's course options and assignment cards include the school when supplied, preserving the exact enrollment keys. A teacher-created task keeps the school/class/subject/unit and actual assigning teacher in its opened and saved views. The course header includes its authorized school, including when an assigned writing task opens by deep link. An external-material confirmation retains the title, assignment context and actual sender from the authorized assignment row.
3. **Material expectations:** current available assigned PDF/link cards, their inert teacher previews and external-link confirmation use one shared explanation. Opening or downloading is not presented as submitting or completing work. Cancellation/unavailability messages and existing work states remain separate.

The core changes are subject-neutral display/state handling. Display names do not grant access or substitute for enrollment/release/unit IDs. User-supplied names are escaped or rendered with `textContent`; absent labels are not invented.

## Actual data contracts

The three existing assignment inboxes supply school, class, subject, unit and teacher names. They do **not** supply an academic-year label. Optional year text is displayed only if present; the real course navigation does supply school/class/year/unit, but no teacher name. The separate course-writing editor relies on that authorized course header; this change does not invent a teacher label or cache one across navigation/accounts.

Teacher-task open/save/submit responses preserve their authorized assignment labels (`20261030203408_teacher_task_student_work.sql`, context helper and response construction). Material assignments use status `assigned`, not `active` (`20261027200600_sprint_16_5b_resource_assignments.sql`). Their public open response contains a URL or PDF bytes, so confirmation labels come from the already-authorized row, never assumed fields in that response. The assigning teacher and material author are distinct. No new API or background lookup is needed.

## Verification

- `npm test`: **1,932/1,932** code tests pass, zero failures/skips/cancellations.
- Eleven affected native-browser suites: **312/312** pass, zero failures/skips/cancellations. They include Library role/context/account states, actual task open/save, private drafts and submission recovery, teacher sending/previews, course/writing deep links, the previous tablet-header regressions, and student Home/My work.
- Phone/tablet/desktop checks cover 390, 768 and 1280 px with normal and 32 px root text; existing suites additionally retain their narrower/larger-width controls. Names remain escaped, exact request selectors and external-link safety are unchanged, and the material dialog starts at its readable heading.
- The material dialog needs less padding at widths up to 680 px to keep the new Armenian note intact at doubled text. The previous stylesheet fails the word-range control even with the new module; the bounded spacing correction passes. No font size or navigation layout changes.
- Teacher bundles, browser assets/archive and production-QA dependency/concurrency checks pass. Build: `ff303f55d48ede4ba9bdbae5b3294a90e950079ebd74528ddeb27306517f3012` (29 pages, 137 current assets).
- [Sanitized local verification receipt](evidence/teacher-student-clarity-20261123.json).

The bounded regression controls retain failures on prior source for Library counts, indistinguishable school labels, missing task/course context and material explanations. The independent contract review caught an incorrect synthetic material status; source and fixtures now use the real SQL value `assigned`. Before/after checks use that actual contract. New names containing markup remain literal text.

Native checks use actual repository pages/modules/styles in Chromium with fictional intercepted reads; teacher-task detail also uses the actual isolated SQL/handler fixture through open/save. They are not live account sign-ins or fresh production/backend acceptance. Doubled text means a 32 px root font, not browser zoom. Safari, screen-reader and real-device qualification are not claimed. Earlier unchanged backend journey evidence remains separate.

## Production QA and remaining gates

Affected production QA: mobile; teacher feedback; resource assignments; English Units 1–3 pilot reads; Chapters II–VI pilot reads; Sprint 14 actions — 12 suites. Eleven are direct static dependency consumers; Chapter II additionally follows computed course routes. Sprint 14D analytics is not a consumer of this bounded change. The existing dependency and concurrency checks pass.

No changed production acceptance locator, route, state expectation or copy matcher was found; existing hooks and per-source open attributes are retained. Production QA not run (paused by owner). After an approved release, a targeted manual Library failure/retry and student assignment/material check is appropriate if John requests it. Do not dispatch these workflows automatically. Phone-navigation density and owner usability review remain open.
