# Repeating a grade: proposal

**Status:** proposal, 26 December 2026. Nothing is built or changed. Based on reading the source and read-only queries on production; no repeat year has been run.

## Problem

A school admin can place a pupil in the same grade again. If the class uses the same programme release, the pupil's earlier progress still counts. The [rollover policy](academic-year-rollover-localization-policy.md) (section 11) says the opposite: prior-year evidence "never automatically satisfies new-year mastery".

| What the pupil meets | Cause in the database |
|---|---|
| The starting check counts as done | One completed starting check per pupil, programme and unit; the launcher returns the old one |
| Skills already count as ready | `student_skill_mastery_by_release` is keyed by release, pupil and skill; `governed_skill_ready` also reads old answers |
| Passed units stay passed; used final-check attempts stay used | `chapter_mastery_states` is keyed by pupil, release and unit |
| Some checks have no unseen questions left | Audio and shared-text questions, and fixed final-check forms, are refused once seen |

The last row means that removing the one-check rule alone would not work. In 6 of 24 live units every starting-check form contains once-only questions. Eight of 24 final checks use three fixed forms, and a pupil who used all three attempts has seen all three.

**Exposure now:** no school has saved a placement, a transfer or a pupil added from the school list. One pupil record has enrolments in the same programme in two schools' years; whether that is a test account was not checked.

## Options

| Option | For | Against |
|---|---|---|
| A. Warning only on the Pupils page | Small; no database change | Informs the admin but the pupil still cannot start again |
| **B. Numbered course starts** | Earlier work stays intact and separate; affects only repeaters | Largest change: touches the learning core |
| C. New programme release every year | Separates skills and unit results without new keys | Starting checks are still blocked across releases; needs a full release of every unit each year |
| D. Clear old progress when a pupil repeats | Simple | Breaks the rule that history is never overwritten |

**Recommendation: A first, then B.**

## Option B

1. A pupil has a numbered start for each programme. Everything existing is start 1.
2. Skill progress, unit state, starting checks and final-check attempts carry the start number, and their one-per-pupil rules become one per start.
3. Learning, readiness and dashboards read only the current start. Earlier starts remain readable as history.
4. A new start is created when a pupil recorded as repeating joins a class in the new year, by any route, before any work there. It is created once.
5. Once-only questions are judged within the current start.
6. The core stores only pupil, programme and start number, with no subject or grade assumption.

Scope, from a name search that still needs a full audit: about 19 database functions and 9 Edge Functions read or write these records, plus pupil data erasure, the privacy count and curriculum-change tools.

### Cases to handle

- **Repeating after changing school.** The new school has no previous year for the pupil, so the placement is recorded as "placed", not "repeated". The admin needs an explicit choice there.
- **Changing school during a year** keeps progress.
- **Decision corrected later.** Before the pupil works, the start can be withdrawn. After that it needs a deliberate correction, never deletion.
- **Unfinished work** from the earlier start stays in history and is not resumed.

### Delivery

1. Warning on the Pupils page (website only).
2. Database package, tested with a full simulated repeat year, a promoted pupil, a mid-year transfer, erasure and undo.
3. Functions, then pages. Each production step is approved separately.

The undo package can work only until the first pupil has a second start.

## Decisions for John

1. May a repeating pupil see last year's questions again? Recommended: yes. Otherwise new forms must be written and approved for at least the six units above.
2. Does a pupil who changes school during the year keep their progress? Recommended: yes.
3. May teachers see that a pupil has an earlier start? Recommended: only a pupil's own school admin, until class-history access is decided.
