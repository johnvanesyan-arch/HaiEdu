# Class-entry layout check — 23 November 2026

**Test-only repair candidate.** The class-entry product release remains `1a1c6a2b`, with its reviewed/main checks and complete public static proof retained. Documentation PR538 merged as `c96bc54f`, but its final main CI failed. The new record is not described as fully verified, and Notion synchronization remains on hold. No unchanged CI rerun was requested.

## Failure and investigation

[CI 45136362410](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45136362410) failed in the real isolated `class-entry` journey at **08:18:45 UTC**. School A completed its teacher/join/roster checks; School B completed its teacher creation and learner join checks, then the Home width assertion failed. The B roster readback and the parent's independent SQL validator were not reached. The aggregate release check correctly failed. Independently, 1,927 code tests, 885 native browser checks, concurrency and all three CodeQL analyses passed. Production QA was not triggered by this documentation-only merge. [Sanitized failure receipt](evidence/class-entry-record-ci-failure-20261123.json).

The original assertion did not log the viewport, text scale or measured width. Therefore it cannot establish whether this was a persistent page defect or a transitional measurement. The investigator ran 160 actual-Home width/text measurements with synthetic reads and a separate controlled delayed-stylesheet case; neither reproduced overflow. These failed reproduction attempts are retained as limits, not evidence that a real defect is impossible.

Source inspection does establish a check-readiness gap: the runner measured immediately after viewport and root-font changes. An already-visible class name did not await required styles, font completion or the shell's scheduled resize/animation-frame layout. The exact cause of the original CI overflow remains unconfirmed.

## Repair and failure controls

`scripts/class-entry-layout.mjs` is test infrastructure. It waits for required loaded stylesheets and the actual shell, awaits `document.fonts.ready`, and requires three identical geometry samples on consecutive animation frames. It then applies the original **one-pixel horizontal-overflow limit**. It does not keep retrying a failed width assertion until the page fits.

Missing styles, fonts that never become ready, unstable geometry and steady overflow remain hard failures with a finite timeout. Diagnostics report requested width/text scale, actual viewport/document width, font status, navigation geometry and up to eight overflowing element rectangles. They contain tag names and numbers, without page text, URLs, accounts or tokens. Timers and animation frames are disposed on success and failure; late font readiness cannot restart a finished probe.

The connected runner and existing native layout matrix use the same helper. Its source hash is included in the owned runner manifest. No application page, CSS, generated asset, API, schema, deployed service, assessment rule or production setting changes.

Native verification passes **27/27**, including four new controls: delayed real stylesheet, deliberate steady overflow, a stylesheet that stays unavailable, and font readiness arriving after timeout. The four controls fail against an adapter containing the prior runner's exact immediate viewport/font/width-check sequence. That negative run establishes the old check's missing readiness/diagnostics contract; it does not reproduce or identify the cause of the original CI overflow. The steady-overflow control remains a rejection. One first control version imposed minimum width on the entire document and caused the shell to keep changing geometry, correctly timing out; the final control imposes width on the course panel to test a genuinely steady overflow.

Teacher/browser bundle and immutable-archive parity pass with unchanged build `74964bebafcda47269fe78b06d4ee76760a38bf6b4aa67a1d68fc5825974c48d`. The existing reporting registration and 14 December reminder need no new write. Required CI, including fresh connected execution, supplies the next qualification checkpoint; until then this is a prepared repair, not a confirmed resolution of the original page-width observation.

**Affected production QA: none for this test-only repair. Production QA not run (paused by owner).** PR537's eleven affected Home consumers remain recorded in its release record. Existing public static proof covers the delivered application; a later source identity needs bounded verification after proving application/build/configuration equivalence. No current-source hosted or final-CI success is inferred from an earlier run.

Merge approval and coordination remain subject to AGENTS.md. The failed `c96bc54f` run stays in the record after a successful repair; the original failure is never reclassified as passed.
