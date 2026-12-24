# Writing task notes: new wording — 24 December 2026

Status: **John approved the wording on 24 December 2026. The new versions are on production as drafts since 13:21 UTC. None is approved, so students still see the old notes.** The current text was read from production with read-only lookups on 24 December 2026.

Only the help note under each task changes. Titles, prompts, word ranges, marking criteria and outcomes stay the same.

## Proposed notes

### Unit 1 — A note to a new classmate
- **Now:** No model answer or translation during the proposed reviewed submission. Record actual support; teacher-returned revisions retain their history. External assistance cannot be guaranteed absent.
- **Proposed:** Write the note yourself. Do not use a model answer or a translation. If you had help, tell your teacher.

### Unit 2 — Introduce a style and a musical work
- **Now:** Use the supplied fact cards. No model answer, translation or external text generation during the reviewed submission. Record actual support; keep returned revisions in history. External assistance cannot be guaranteed absent.
- **Proposed:** Use the facts on the card you choose. Write the entry yourself. Do not use a model answer, a translation or AI-written text. If you had help, tell your teacher.

### Unit 3 — Introduce a natural wonder
- **Now:** Use the supplied fact cards. No model answer, translation or external text generation during the reviewed submission. Record actual support and preserve returned revisions; absence of external assistance cannot be guaranteed.
- **Proposed:** the same note as Unit 2.

### Unit 4 — An imagined visit to the past
- **Now:** Use the supplied cards, guides and a dictionary while preparing. Write the submitted diary yourself. Do not copy a model or ask another person or AI to compose it. Tell your teacher if substantial help was used, through the normal classroom process. The platform records this task policy; it has no separate personal help-declaration field.
- **Proposed:** You can use the fact cards, the guides and a dictionary while you prepare. Write the diary yourself. Do not copy a model or ask another person or AI to write it. If you had a lot of help, tell your teacher.

## How the old text was read

- **“Record actual support” (Units 1–3)** does not say who records it. The teacher checklists for Units 2 and 3 tell the teacher to keep the “actual assistance”, so this was a teacher instruction. “Tell your teacher” gives the teacher what to record, as Units 4 and 5 already do.
- **“External text generation” (Units 2–3)** is written as “AI-written text”. This is an interpretation John accepted with the wording.
- **Dictionary (Units 1–3):** the current notes do not mention one. The drafts do not add a rule.
- **Removed:** the sentences about keeping history and not being able to rule out outside help. They describe the system and the evidence to staff, not a rule for students. The old versions keep them.

## Units 5 and 6

- Unit 5 needs no change.
- Unit 6 has no help note, so students see no rule about help. Its prompt also ends with “Adapted from the textbook and current programme.”, which is a staff remark. The audit did not list either point. Adding a rule is a teaching decision, so none is drafted.

## Why this cannot be released as a simple edit

- The live approval service refuses a revision that changes the help note. It treats the note as assessment policy and allows changes only to the title, text, example, prompt, word range and criteria. This is deliberate.
- Each submission stores a copy of the note that applied, so past evidence keeps the old text.
- A new version retires the old one. A student who finished the old version keeps that work and also sees the new version as not started.

State on 24 December 2026: no drafts, no work waiting for a teacher and no returned work in any of the six tasks. Four pieces are marked (Unit 1: two, Unit 2: one, Unit 4: one). One Unit 4 assignment is active and would stop being available when its version is retired; a teacher would need to send the new one. All 68 Unit 1 assignments are canceled.

## Possible release routes

1. **One approved data change (recommended).** Add four draft versions with only the note changed, then run the existing quality check and approval on each. The approval rules stay as they are. It needs John's approval for the production change and his sign-in with two-step verification to approve the versions.
2. **Let the service revise the note.** Useful if notes will change often, but it loosens a deliberate safeguard and changes a production function.
3. **Replace the text only on the page.** Quick, but the page would then differ from the note stored with each submission. Not recommended.

A new version also needs the whole-bank comparison record that the authoring policy requires. The prompts do not change, so the earlier comparisons should still apply, but that must be recorded.

## Prepared install

`supabase/releases/english-7-writing-notes/forward.sql` adds version 2 of the four tasks as **drafts**. Students see no change until each draft is approved.

- It copies version 1 and replaces only the help note.
- It stops without writing if any task, version or text differs from what was read on 24 December 2026.
- It approves nothing. Each draft still needs the quality check and an administrator signed in with two-step verification.
- `restore.sql` withdraws the drafts while none is approved. After an approval, returning to the old wording needs a version 3, because a retired version cannot be made current again.

`tests/english-writing-notes.test.mjs` runs both scripts with the project's real approval code on a throwaway database with made-up tasks: drafts only, only the note changes, the check and two-step approval are still required, the old version is kept, and a changed task or a second run stops everything.

## Comparison record

- **Changed:** `assistance.policy` in ENG7-U01-W01, ENG7-U02-W01, ENG7-U03-W01 and ENG7-U04-W01.
- **Unchanged:** title, prompt, fact cards, word range, criteria, outcomes, sources and spell-check setting.
- **Question coverage:** a help note holds no scenario, solution step, inference, answer or distractor. The version 1 comparison references therefore still describe these tasks, and are kept in each draft. No new reasoning coverage is claimed.
- **Before installing:** repeat the read-only check that the four live fingerprints still match.

## Production evidence

John approved installing the drafts. `forward.sql` (SHA-256 `b8590f5048d7e03f88b6da3531f5f93c7d40234724daa8edef857a7200cf333a`) was applied at 13:21:33 UTC through the SQL connection. It is a content change, so the migration history is unchanged.

| Task | Draft version 2 |
|---|---|
| ENG7-U01-W01 | `92947bfb-7a3e-4b4b-b796-da418f1d1b4f` |
| ENG7-U02-W01 | `52e8fd79-3aec-49e5-b989-2e399dd1164e` |
| ENG7-U03-W01 | `69c0adda-7fb1-40ec-90ea-cc2c5ffea1f5` |
| ENG7-U04-W01 | `4dfbfc68-547c-4a08-9a53-79f40a79bd39` |

Readback at 13:21:41 UTC: four drafts, each identical to version 1 except for the note, with no structural issues and no quality check recorded yet. All 156 earlier materials and every student-facing writing task are byte-for-byte unchanged. Four history records were added.

Still open: the quality check and John's approval of each draft.
