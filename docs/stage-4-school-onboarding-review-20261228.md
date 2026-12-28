# Stage 4 review: Sprint 19, school onboarding and support

Date: 28 December 2026. Status: **reviewed, not released.** Nothing changed on production. John chose option 1 on 28 December; the [Home reminder](empty-class-reminder-20261228.md) and the [privacy page and contact line](privacy-page-contact-20261228.md) are live.

Reviewed: Sprint 19 as built at `b07db94a`, plus the later repairs on `codex/phase5-release-preparation` (`e9c6409c`), against `main` at `3428c0d6`. Tests and screens used made-up schools. Production was only read, as counts and table names. No Supabase logs were read.

## What the sprint contains

| Part | What it does |
|---|---|
| Readiness check | A school admin compares classes, teachers and approved pupils, then records or withdraws a review |
| Support requests | A school admin picks one of six problem types. Privacy and outage requests go straight to the master admin; others when the school passes them on |
| Late arrivals | An operator approves a pupil before an invitation or class code works |
| Teacher end dates | Preparation for the Sprint 18.5 year switch |
| Guides | Onboarding steps, a support guide and a draft Armenian privacy notice for families |

## What works

- 37 focused tests and 22 browser tests pass on the sprint's own later branch. The browser count includes a few tests for Sprint 26.
- The three screens opened at 390 pixels show no sideways scrolling. Other widths and 200% text were not rechecked in this review.

## Findings

| # | Finding | How it was checked |
|---|---|---|
| 1 | It cannot be released as built. All five database files use parts of the full Sprint 18.5, and none of those checked exists on production. A trial merge conflicts in 54 files, not counting generated ones | Code; production read; trial merge |
| 2 | The readiness check depends on Sprint 18.5's list of approved pupils per subject, which the released version does not have. Approving it changes nothing: it opens no access and closes none | Code; sprint documents |
| 3 | The live Home page already covers most of the useful checks: no year, year ending, expired invitations, teacher without a class, waiting transfers. It does not flag a class without pupils. 2 of the 6 open classes have none | Code; production counts |
| 4 | A support request cannot say what is wrong. It has a problem type and nothing else, so the master admin still has to contact the school | Code; screen |
| 5 | A support request alerts nobody. The master admin must open the page to see it, including for an outage | Sprint documents |
| 6 | Teachers, pupils and parents cannot send one, and neither can a school admin who cannot sign in | Code; sprint documents |
| 7 | Late arrivals duplicates a released path (pupils added from the school list) and would block class codes and invitations in every school using the year switch until an operator approves each pupil | Code; sprint documents |
| 8 | No contact address was found on the live pages searched. Someone who is stuck is told to contact an administrator, without saying how | Search of the page sources |
| 9 | **Live gap.** A pupil accepting an email invitation must tick “I have read the privacy information”. The link opens the account settings page, which needs a sign-in and is not a notice written for families. A parent without the pupil's account cannot read it | Code. Not opened as an invited pupil |

## Options

| Rank | Option | For | Against |
|---|---|---|---|
| 1 | Small build: a public privacy page and a contact line, plus a Home reminder for a class without pupils | Fixes 3, 8 and 9. No database change expected | Requests are not tracked; needs a contact address and approved notice wording |
| 2 | Option 1 plus a rebuilt support request with a short description and an email alert | Tracked requests | New database tables, functions and email; free text can contain personal data; little use with two schools |
| 3 | Release the sprint as built | Uses finished work | Needs the full Sprint 18.5, which was replaced by a smaller version |

**Recommendation: option 1.** Keep support requests until several schools are active. Do not carry over the readiness approval, late arrivals or teacher end dates.

## Decisions needed from John

1. Which contact address may be published, and who answers it.
2. Who is responsible for privacy questions, and the notice wording. The draft was not checked by a lawyer, and retention periods are not set. This review does not judge legal compliance.

Production QA not run (paused by owner). Owner usability acceptance: not given.
