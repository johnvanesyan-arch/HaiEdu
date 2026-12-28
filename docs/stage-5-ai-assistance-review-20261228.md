# Stage 5 review: Sprint 25, AI assistance

Date: 28 December 2026. Status: **reviewed, not released.** Nothing changed on production. John chose option 1 on 28 December; the [help beside each mistake](sent-practice-help-20261228.md#release) is live.

Reviewed: Sprint 25 as built at `ac17d929`, plus the later repairs on `codex/phase5-release-preparation` (`e9c6409c`), against `main` at `3c2852e8`. Tests and screens used made-up schools. Production was only read, as counts, seven sample help texts and object names. No Supabase logs were read.

## What the sprint contains

| For | Buttons |
|---|---|
| Teacher | Summarise the class, suggest how to help a group, draft feedback on sent work, draft an eight-minute class activity |
| Pupil | Explain my result, how to practise. Only after the work is handed in |

It also adds daily limits, a private store of drafts and replies, and a usage view.

## What works

- 36 focused tests and the browser walk-through pass on the sprint's own later branch.
- That walk-through finds no sideways scrolling at 390 and 1280 pixels, or at 320 and 1280 pixels with doubled text.
- Pupils get no help on a question sheet that is still open. No reply changes a result.

## Findings

| # | Finding | How it was checked |
|---|---|---|
| 1 | There is no AI in it. Every reply is one of 20 prepared text patterns, filled with names and counts | Code |
| 2 | Connecting a real AI model would change little. The model may only choose between at most two prepared patterns each time; it cannot write a word or see the work | Code |
| 3 | A pupil's explanation does not explain the mistake. It gives the score, one general hint if there is one, and study advice that would suit any subject | Code; screen |
| 4 | That general hint is available for only 8 skills on production | Production count, using the sprint's own rule |
| 5 | The class activity is the same text for every skill and subject; only the names change | Code |
| 6 | It cannot be released as built. It uses the full Sprints 18.5 and 24.5, and none of the database functions checked exists on production. A trial merge of the whole chain conflicts in 63 files, not counting generated ones | Code; production read; trial merge |
| 7 | Every reply and draft is stored, with no rule for deleting them | Code; sprint documents |
| 8 | **Live gap.** After sent practice, a pupil sees each mistake and the right answer, but not why | Code |
| 9 | **The bank already holds published help.** Of the 989 questions a teacher can send today, 912 have help written for that question type, with a strategy and a worked example. Another 33 have help for the skill. 44 have none | Production counts |

The help in finding 9 is what pupils can already open in Practice. Some texts are long, and some help for English is in English. Only seven were read.

## Options

| Rank | Option | For | Against |
|---|---|---|---|
| 1 | Hold Sprint 25. Build one small part: "Why?" under each mistake in finished sent practice, showing the published help | Fixes 8 with existing texts; no AI, no running cost, no pupil data sent out | Needs a small database change; 44 questions would show nothing; the help teaches the method and does not analyse the pupil's own answer |
| 2 | Hold Sprint 25 and build nothing | No cost | The gap in finding 8 stays |
| 3 | Start a real AI trial, for example draft feedback on writing for a teacher to check | Could save teachers time | Needs a provider, a budget, a privacy decision about children's work and an Armenian quality check by teachers. One pupil completed learning sessions in the last 30 days, too few to judge it |
| 4 | Release the sprint as built | Uses finished work | Labels fixed texts as simulated AI, and needs the full Sprints 18.5 and 24.5 |

**Recommendation: option 1.** Reconsider option 3 when several teachers are marking writing regularly. Sprint 25's limits and access checks could be reused then, but its replies could not.

## Not checked

- Whether the Armenian wording reads naturally to teachers
- The full-database rehearsals from December, which were not repeated
- All 912 help texts, or how each looks beside a particular mistake
- A signed-in check on production

Production QA not run (paused by owner). Affected production QA: none; this is a document. Owner usability acceptance: not given.
