# Stage 3 review: Sprints 23, 24 and 24.5

Date: 26 December 2026. Status: **reviewed, not released.** Nothing changed on production. John has not decided yet.

Reviewed: the three sprints as built at `b755cca4`, plus the later repairs on `codex/phase5-release-preparation` (`e9c6409c`), against `main` at `b78cd639`. All tests used made-up schools. Production was only read, as counts. No Supabase logs were read.

## What each sprint does

| Sprint | What it adds | Size (database, server, page) |
|---|---|---|
| 23 | A pupil's timeline across years, subjects and schools, and links between skills | 290 lines of database code, 115 of page code |
| 24 | Class, school and curriculum reports, a summary download, and a pupil's own history download | 259 database, 590 server, 250 page |
| 24.5 | A teacher picks practice questions, sends them to chosen pupils, sees results and plans a repeat check; the system suggests groups | 897 database, 166 server, 612 page |

## What works

- 92 focused tests pass, and so do the 3 browser walk-throughs, on the sprints' own branch.
- No sideways scrolling at 1280 or 390 pixels, or at 320 pixels with 200% text, on the screens opened: the pupil timeline, the class and school reports, the teacher's work list and the pupil's inbox.

## Findings

| # | Finding | How it was checked |
|---|---|---|
| 1 | None of the three can be released as it stands. Their database code uses the unreleased Sprint 18.5 year switch and sign-in check, and 24 and 24.5 also use its class list. None of these exist on production | Code; production read |
| 2 | Most Sprint 24 measures would be blank today. They need at least 5 pupils; class comparisons need three classes of at least 30. The 4 open classes with pupils have 2, 1, 1 and 1 | Code and documents; production counts |
| 3 | Sprint 24.5's suggestions would be empty too. They need two pupils in a class with two recent completed sessions each. One pupil on production has completed two sessions | Documents; production counts |
| 4 | Sprint 23's timeline largely repeats a released feature. The live pupil history already keeps results with their original year and course, and My work already lists every year. It sits behind two folds, and a row does not name the subject, grade or school year | Code; screen. **Corrected 26 December:** this first said that no page showed all results together |
| 5 | Sprint 23's skill links start empty. Each link needs a curriculum decision, and none has been made | Sprint documents |
| 6 | Sprint 24.5 fills a real gap. A teacher sees which skills need support today, but can only send writing, their own task, or a file or link. They cannot send questions from the bank | Code |
| 7 | The bank could supply it: about 1,016 of 1,543 live practice questions fit, in 22 of 24 units. Armenian has none in 2 units. Only single choice and plain numbers are supported | Production counts, using an approximation of the sprint's filter |
| 8 | Those are the same questions pupils already meet in Practice, so a good result may partly be memory | Code; interpretation |
| 9 | Sprint 24.5 takes three teacher steps to send work: save, approve, assign. The sprint also adds a second pupil inbox beside My work | Code; screens |
| 10 | The class report is long: about 940 words and 6,400 pixels at desktop width with every section open | Measured |
| 11 | Merging conflicts in 53 files outside the built output, including the redesigned teacher, school admin and pupil pages | Trial merge, not kept |

## Results by year

John left this for stage 3. A pupil can already open every past result in My work, but it is hard to find and not grouped by year. Naming the year and subject needs a small addition to the released history read, not Sprint 23. (Corrected 26 December.) The school admin's results page already has a year filter.

## Options

1. **Build two small parts on today's pages; hold the rest (recommended).**
   - All my results: make the released history easy to find, and group it by year and subject.
   - Send practice questions: a teacher picks questions for a skill and sends them in one step to chosen pupils. The pupil finds them in My work, and the teacher sees who answered what. Results stay practice and do not change mastery.
2. **Release the sprints with the Sprint 18.5 parts they need.** Keeps all the features, but brings back what John set aside in stage 2, and most reports would be blank.
3. **Hold all three.** No cost, but the gap in finding 6 stays.

Reconsider Sprint 24 when at least one class has 5 or more pupils completing work regularly. Its definitions still need review by teachers.

## Mock-ups

Drawn on 26 December on today's pages with made-up data, at John's request: the pupil's results, the class skills list, sending practice, its answers, and the pupil's side. None scrolls sideways at 1280 or 390 pixels, or at 390 pixels with 200% text. Nothing is built, and John has not approved them yet.

## Not checked

- The database code on today's database, or merged pages
- The full-database rehearsals from December, which were not repeated
- Armenian wording
- Speed with real numbers of pupils
- A signed-in check on production

Production QA not run (paused by owner). Affected production QA: none; this is a document.

Owner usability acceptance: not given.
