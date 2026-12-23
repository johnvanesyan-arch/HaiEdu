# Page and role audit — 23 December 2026

Phase 1 of the clarity plan John approved starting. **Read-only: no page, setting or data was changed.**

## Method and limits

- Read all 30 pages, their menus and links, and which page calls each server function.
- Rendered the teacher, school admin and master admin pages with real page code and made-up data at 390 px and 1280 px (32 screens). Student pages reuse the review of the same day.
- Content team pages were seen only partly: the review queue and question bank rendered fully; Home, materials, guides, evidence and misconceptions did not. Their verdicts are provisional.
- The handoffs between roles were traced in code, not performed live. Production counts were read without personal data.

## Main findings

| # | Finding | Evidence | Role |
|---|---|---|---|
| A1 | The “awaiting review” card sits above every teacher view, including Profile, Library and Archive. On a phone it fills most of the first screen, so the page's own content starts at or below the bottom menu. | `web/teacher.html:62` places it outside the views; `web/teacher.js:478` mounts it for every school teacher. The [approved November proposal](assignment-alerts-and-freshness-audit-20261125.md) named Home and the Review entry only. It also stays visible when nothing is waiting; the student version hides | Teacher |
| A2 | The Review page shows two “awaiting review” counts and two refresh buttons. | Card plus `Ստուգման հերթ` panel | Teacher |
| A3 | On a phone, Classes is hidden under “More”, while Home, Assignments and Review are visible. | Phone menu | Teacher |
| A4 | School admin Home is about 5 phone screens. It joins a summary, four shortcuts that repeat the menu, five filters and detailed result groups with technical wording about separate results. | 4,885 px at 390 px wide | School admin |
| A5 | `school-admin.html` is also the master admin's “School invite” page and is titled “School accounts” for both. | `web/school-admin.js`, `web/role-layout.js` | Both admins |
| A6 | Every master admin section repeats the page header and a permanent warning about deletion before its own content. | Six sections rendered | Master admin |
| A7 | No page can create a content team account. The invitation accepts only school admins and teachers; the role editor only switches between content team and master admin. | `provision-staff-account`, `manage-admin-account` | Master admin → content team |
| A8 | Browser and service failures are recorded, but no page shows them. | `get-client-failure-summary` has no page | Master admin |
| A9 | Six older Physics pages remain in use for mapped Physics courses, so one subject can look different from the rest. | `web/learning-extensions.mjs`; 13 recorded sessions, last on 6 November | Student |
| A10 | `teacher-workspace-preview.html` is a public design sample that no page links to. | Link search | None |

Earlier student findings still stand: the course page is about 4.4 phone screens, and “Needs strengthening” appears before any answer.

## Handoffs between roles

| Handoff | Pages connected in code | State |
|---|---|---|
| Master admin invites a school; its admin gets access | `school-admin.html` → `account-access.html` | Connected |
| School admin invites a teacher | `school-admin.html` → `account-access.html` | Connected |
| Teacher creates a class; student joins | `teacher.html` → `join.html` or invitation | Connected |
| Teacher sends work; student submits; teacher reviews | `teacher.html` ↔ `index.html` My work | Connected; one writing assignment confirmed live today |
| Results reach the teacher and school admin | `teacher.html`, `school-admin.html` | Connected; result accuracy not checked |
| Master admin adds a content team member | None | **Missing (A7)** |
| Content team publishes; student sees it | `content-*.html` → course pages | Connected; not performed |
| Failures reach someone who can act | None | **Missing (A8)** |

“Connected” means the pages call matching services. It does not mean the whole journey was tested live.

## Page verdicts

| Page | One purpose | Verdict |
|---|---|---|
| `index.html` | Student: what to do next | Keep |
| `course.html` | Student: study one unit | Simplify |
| `join.html` | Student: join a class | Keep |
| `materials.html` | Student: optional materials | Keep |
| `physics-7`, `practice`, `diagnostic`, `mastery`, `assessment`, `progress` | Older Physics course | Merge into `course.html` after a data check |
| `teacher.html` Home | Teacher: what needs attention today | Simplify; the review card belongs here |
| `teacher.html` Classes | Teacher: open a class | Simplify; show in the phone menu |
| `teacher.html` Review | Teacher: check submitted work | Simplify; one count, one refresh |
| `teacher.html` Assignments | Teacher: prepare and send work | Simplify |
| `teacher.html` Library | Teacher: manage materials | Simplify |
| `teacher.html` Archive | Teacher: old classes | Merge into Classes as a filter |
| `teacher.html` Profile | Teacher: displayed name | Merge into `privacy.html` (My account) |
| `teacher-workflows.html` | Teacher: how-to guide | Keep |
| `teacher-workspace-preview.html` | Design sample | Remove |
| `school-admin.html` | School admin: run the school | Simplify; separate Home from Results; move the school invitation out |
| `school-teacher.html` | School admin: one teacher | Keep |
| `admin.html` | Master admin: run the platform | Simplify; add school invitation, content team invitation and failures |
| `admin-security.html` | Master admin: sign-in security | Keep |
| `curriculum-transition.html` | Change programme versions | Keep; rare specialist task |
| `account-access.html`, `privacy.html` | Sign in; my account | Keep |
| `content.html` | Content team Home | Keep (provisional) |
| `content-review`, `content-bank`, `content-item` | Check, find and edit questions | Keep |
| `content-materials.html`, `resource-library.html` | Unit materials; optional library | Consider merging (provisional) |
| `content-guides`, `content-misconceptions` | Help texts; common mistakes | Consider merging (provisional) |
| `content-curriculum`, `content-evidence` | Coverage; pilot data | Keep (provisional) |

## Proposed changes, ranked

Ranked by how many people meet the problem and how often, then by effort and risk. **None is approved yet.**

1. **Teacher screens:** show the full review card only on Home; elsewhere show only a number beside “Review”. Remove the duplicate count and refresh button. Put Classes in the phone menu. (A1–A3)
2. **Student course page:** one main next step first, clear unavailable cards, no “Needs strengthening” before any answer.
3. **School admin Home:** a short summary and actions; move results to their own page with filters folded. (A4)
4. **Master admin:** its own school invitation page; one short header; the deletion warning only where deletion happens. (A5, A6)
5. **Missing links:** invite a content team member; show recent failures. These need server changes and separate approval. (A7, A8)
6. **Clean-up:** remove the design sample; move Archive and Profile; retire the older Physics pages last because saved work depends on them. (A9, A10)

Every merge or removal needs a redirect, updated tests and an updated list of affected production QA suites.

Production QA not run (paused by owner). Owner usability acceptance: not given.
