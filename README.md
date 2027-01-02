# HaiEdu

HaiEdu is a learning and school management platform for Armenia’s general education curriculum. Students practice, submit work and track their progress. Teachers manage classes, assign work and give feedback. School staff manage enrollment and access. [Product overview](docs/product-purpose.md)

[Local setup](#local-setup) · [Repository map](#repository-structure) · [Learning API](docs/api-contract.md#authentication-and-workflow) · [Project history](HISTORY.md)

## Project status

The [status register](docs/project-status.md) is the source of truth for delivery, unresolved issues and release decisions. The [roadmap](docs/sprint-roadmap.md) defines scope and sequence. Use the [sprint table](docs/sprint-roadmap.md#roadmap) to find a milestone and the [backlog](docs/backlog.md) for individual tasks.

**2 January 2027** — [Design framework](docs/design-framework.md): one set of rules, shared styles and a visual guide for all pages. Version 1 accepted, seven additions waiting for John's look; no page uses it yet.

**2 January 2027** — [Master admin pages](docs/master-admin-design-20270102.md): a school opens on its results, and Home and the school list show how many pupils take part. Built, not released.

**2 January 2027** — [The teacher's extra pupil details are shorter and say where a status comes from](docs/teacher-pupil-details-20270102.md): built, not released.

**2 January 2027** — [The teacher's work history names each practice](docs/teacher-practice-names-20270102.md): live since 2 January 2027.

**1 January 2027** — [The teacher's pupil page after a final check](docs/teacher-pupil-page-20270101.md): skill names, real status and a clear next step. Live.

**1 January 2027** — [School admin pages](docs/school-admin-dashboard-20270101.md): pupil activity, a grid of class results, a page for each class and compact lists. Live since 2 January 2027.

**1 January 2027** — [The teacher's pupil page after a final check](docs/teacher-pupil-page-20270101.md): skill names, real status and a clear next step. Live since 2 January 2027.

**1 January 2027** — [Results, past work and the next unit](docs/results-and-past-work-20270101.md): clearer results after a final check and a button to the next unit. Live.

**1 January 2027** — [Unit numbers and what the final check still needs](docs/unit-numbers-and-needed-skills-20270101.md): units carry the book's number, and the pupil sees which skills to practise. Live.

**31 December 2026** — [Sent practice beside the pupil](docs/sent-practice-beside-pupil-20261231.md#release): the teacher sees a finished practice next to the pupil and opens its answers. Live.

**31 December 2026** — [Teacher class data](docs/teacher-class-data-20261231.md#release): the class page names who needs help and the next step. Live.

**28 December 2026** — [Regions and the yearly report](docs/regions-yearly-report-20261228.md#release): the master admin groups schools into regions and can publish one report a year. Live.

**28 December 2026** — [Physics 7 help correction](docs/physics-7-hint-marks-20261228.md#release): stray marks removed from one entry. Live.

**28 December 2026** — [Help beside each mistake in sent practice](docs/sent-practice-help-20261228.md#release): a hint, and an example on request. Live.

**28 December 2026** — [Privacy page and contact line](docs/privacy-page-contact-20261228.md#release): readable without signing in. Live.

**28 December 2026** — [Empty-class reminder](docs/empty-class-reminder-20261228.md#release): the school admin's Home names classes without students. Live.

**28 December 2026** — [Pupils tab button](docs/pupils-tab-button-20261228.md#release): offers to send practice only when a listed skill has questions. Live.

**28 December 2026** — [Teacher class page](docs/practice-without-questions-20261227.md#release): "send practice" appears only where there are questions, and English 7 Units 1–3 can be sent. Live.

**27 December 2026** — [Staff question page](docs/staff-question-buttons-20261227.md#release): switched-off steps now look switched off. Live.

**27 December 2026** — [Pupil pages](docs/pupil-inactive-buttons-20261227.md#release): a switched-off button now looks switched off. Live.

**27 December 2026** — [Sign-in page](docs/sign-in-early-press-20261227.md#release): pressing too early no longer reloads it or loses the class code. Live.

**27 December 2026** — [From the pupils tab to sending practice](docs/teacher-pupils-tab-link-20261227.md#release): the teacher class page says what to do next. Live.

**26 December 2026** — [Teacher class page](docs/teacher-class-page-20261226.md#release): weakest skills first and one row of filters. Live.

**26 December 2026** — [Past results by year, and practice a teacher sends](docs/results-and-sent-practice-20261226.md#release) are live.

**26 December 2026** — [Repeating a grade](docs/repeat-year-proposal-20261226.md#release) is live: the school chooses whether the pupil starts the course again.

**25 December 2026** — [School years](docs/school-years-20261225.md#release), [Armenian wording and page repairs](docs/stage-1-messages-repairs-20261225.md#release), [giving a class to another teacher](docs/staff-changes-phase-2-20261225.md#release), [staff changes phase 1](docs/staff-changes-phase-1-20261224.md#release), the [master admin pages](docs/master-admin-pages-20261224.md#release), the [school admin pages](docs/school-admin-pages-20261224.md#release), four rounds of student page improvements ([one](docs/student-round-one-20261224.md#release), [two](docs/student-round-two-20261224.md#release), [three](docs/student-round-three-20261224.md#release), [four](docs/student-round-four-20261224.md#release)), the [simplified student course page](docs/student-course-page-20261224.md#release) and [teacher screens](docs/teacher-screen-clarity-20261223.md#release) are live. The [four database lock fixes](docs/project-status.md#dated-updates) were installed on 23 December. The cause of the 13 December sign-in timeouts is still unknown.

When status changes, update the register first. Keep one summary here and move older entries to [project history](HISTORY.md) with their evidence links. Check the source commit before relying on a Notion summary.

## Local setup

Use Node.js 22 to match [CI](.github/workflows/ci.yml). Run these commands from the repository root.

```sh
npm ci
npm run check:core-parity
npm run typecheck
npm test
```

The parity check compares shared TypeScript modules in the core and Edge Functions. The test command compiles the core and runs the Node test suite. For isolated browser tests, see [the web guide](web/README.md).

**For a local sign-in or classroom exercise**, use [local staging](docs/qa/local-staging-20261115.md#run-locally) with synthetic accounts. Serving the frontend locally alone still uses the configured Supabase project. The [fresh database guide](supabase/baseline/README.md) covers disposable databases and explains why the historical migrations must stay separate.

## Repository structure

| Where | What lives there |
| --- | --- |
| [`web/`](web/) | Student, teacher, reviewer and administrator pages, shared components and Armenian interface text |
| [`backend/core/`](backend/core/) | Grading, mastery, recommendations and progress calculations |
| [`supabase/functions/`](supabase/functions/) | Edge Functions and their [shared modules](supabase/functions/_shared/) |
| [`supabase/`](supabase/) | [Baseline](supabase/baseline/), [forward updates](supabase/updates/), [migration history](supabase/migrations/), [seed data](supabase/seed/) and [release packages](supabase/releases/) |
| [`scripts/`](scripts/) and [`tests/`](tests/) | Build tools, verification scripts, automated tests and fixtures |
| [`web-build/`](web-build/) | Append-only browser assets and release manifests. Older tabs can still request earlier files. |
| [`docs/`](docs/) | Design decisions, curriculum records, [workspace defects](docs/workspace-defect-register.md#defects-and-investigations) and [verification evidence](docs/evidence/) |

## Working learning loop

1. The learner selects an authorized course and unit. The client calls `start-learning-session` to start or resume a session.
2. The client requests an item with `get-session-item`. The server records which item the learner saw.
3. The client sends the response to `submit-answer` or, for Mastery, `submit-mastery-answer`. The server grades the response and records the result.

See the [API contract](docs/api-contract.md) for hints, retries, duplicate submissions and [compatibility for older clients](docs/api-contract.md#legacy-endpoint-compatibility). The retired `get-practice-item` endpoint returns HTTP 410 after successful access checks.

The same core supports Armenian Language, English, Mathematics and Physics. Each course defines its own content and assessment policies. Routine grading, mastery updates and recommendations are deterministic.

## Further reading

- [Architecture](docs/architecture.md), [domain model](docs/domain-model.md) and [design decisions](docs/decisions.md)
- [Subject-neutral core](docs/subject-neutral-core.md), [curriculum sources](docs/curriculum-sources.md) and [assessment policy](docs/assessment-evidence-blueprint-policy.md)
- [Grade 7 Physics textbook map](docs/grade7-physics-textbook-map.md), [Chapter I curriculum](docs/grade7-physics-chapter1-curriculum-architecture.md) and [original pilot baseline](HISTORY.md#chapter-i-implemented-baseline)
- [Project change policy](AGENTS.md) and [release requirements](AGENTS.md#release-reliability-policy)
