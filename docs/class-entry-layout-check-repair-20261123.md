# Class-entry layout check — 23 November 2026

**23 November 2026 — Layout-measurement protocol: reviewed-source qualification checkpoint.** [PR540](https://github.com/johnvanesyan-arch/HaiEdu/pull/540) implements a test-only styles/fonts/stable-geometry protocol while retaining the one-pixel overflow failure. Reviewed source `87e414955320b2a0105320ca31c0b9fbabd600b7` is pinned to [CI 45139738569](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45139738569): all five required jobs and [CodeQL 45139733105](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45139733105) pass, with 1,927 code checks and 889 native browser checks, zero failures/skips/cancellations. Fresh connected class-entry passes in both fictional schools, including all eight settled layout measurements and owned cleanup. The original `c96bc54f` failure remains historical with its cause unconfirmed. Application build `74964beb` and the separately verified PR537 product release are unchanged. This is a reviewed-source checkpoint; PR540 is the record for eventual merge/main/public-source verification and Notion closure, none of which is asserted here. [Pinned source, controls and evidence](class-entry-layout-check-repair-20261123.md). Production QA not run (paused by owner); this test-only repair affects no production QA suite.

**Historical test-only repair candidate.** The class-entry product release remains `1a1c6a2b`, with its reviewed/main checks and complete public static proof retained. Documentation PR538 merged as `c96bc54f`, but its final main CI failed. The new record is not described as fully verified, and Notion synchronization remains on hold. No unchanged CI rerun was requested.

## Failure and investigation

[CI 45136362410](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/45136362410) failed in the real isolated `class-entry` journey at **08:18:45 UTC**. School A completed its teacher/join/roster checks; School B completed its teacher creation and learner join checks, then the Home width assertion failed. The B roster readback and the parent's independent SQL validator were not reached. The aggregate release check correctly failed. Independently, 1,927 code tests, 885 native browser checks, concurrency and all three CodeQL analyses passed. Production QA was not triggered by this documentation-only merge. [Sanitized failure receipt](evidence/class-entry-record-ci-failure-20261123.json).

The original assertion did not log the viewport, text scale or measured width. Therefore it cannot establish whether this was a persistent page defect or a transitional measurement. The investigator ran 160 actual-Home width/text measurements with synthetic reads and a separate controlled delayed-stylesheet case; neither reproduced overflow. These failed reproduction attempts are retained as limits, not evidence that a real defect is impossible.

Source inspection does establish a check-readiness gap: the runner measured immediately after viewport and root-font changes. An already-visible class name did not await required styles, font completion or the shell's scheduled resize/animation-frame layout. The exact cause of the original CI overflow remains unconfirmed.

## Repair and failure controls

`scripts/class-entry-layout.mjs` is test infrastructure. It waits for required loaded stylesheets and the actual shell, awaits `document.fonts.ready`, and requires three identical geometry samples on consecutive animation frames. It then applies the original **one-pixel horizontal-overflow limit**. It does not keep retrying a failed width assertion until the page fits.

Missing styles, fonts that never become ready, unstable geometry and steady overflow remain hard failures with a finite timeout. Diagnostics report requested width/text scale, actual viewport/document width, font status, navigation geometry and up to eight overflowing element rectangles. They contain tag names and numbers, without page text, URLs, accounts or tokens. Timers and animation frames are disposed on success and failure; late font readiness cannot restart a finished probe.

The connected runner and existing native layout matrix use the same helper. Its source hash is included in the owned runner manifest. No application page, CSS, generated asset, API, schema, deployed service, assessment rule or production setting changes.

Native verification passes **27/27**, including four new controls: delayed real stylesheet, deliberate steady overflow, a stylesheet that stays unavailable, and font readiness arriving after timeout. The four controls fail against an adapter containing the prior runner's exact immediate viewport/font/width-check sequence. That negative run establishes the old check's missing readiness/diagnostics contract; it does not reproduce or identify the cause of the original CI overflow. The steady-overflow control remains a rejection. One first control version imposed minimum width on the entire document and caused the shell to keep changing geometry, correctly timing out; the final control imposes width on the course panel to test a genuinely steady overflow.

**Historical candidate qualification boundary:** teacher/browser bundle and immutable-archive parity pass with unchanged build `74964bebafcda47269fe78b06d4ee76760a38bf6b4aa67a1d68fc5825974c48d`. The existing reporting registration and 14 December reminder need no new write. Required CI, including fresh connected execution, supplies the next qualification checkpoint; until then this is a prepared repair, not a confirmed resolution of the original page-width observation.

**Affected production QA: none for this test-only repair. Production QA not run (paused by owner).** PR537's eleven affected Home consumers remain recorded in its release record. Existing public static proof covers the delivered application; a later source identity needs bounded verification after proving application/build/configuration equivalence. No current-source hosted or final-CI success is inferred from an earlier run.

**Historical candidate gate:** merge approval and coordination remain subject to AGENTS.md. The failed `c96bc54f` run stays in the record after a successful repair; the original failure is never reclassified as passed.

## Pinned reviewed-source qualification

The checkpoint above applies to reviewed H1 `87e414955320b2a0105320ca31c0b9fbabd600b7`, tree `29cd1580676974d3225f60417b094d5bda46626b`. Its test infrastructure is pinned by Git blob IDs:

| File | Git blob |
| --- | --- |
| `scripts/class-entry-layout.mjs` | `6c5c64db6fc7ed333e819517f4d1bdf6dd2d2671` |
| `scripts/local-staging-class-entry.mjs` | `47d20052abce446320afa0676dfacef30162774a` |
| `scripts/run-local-staging.py` | `1b660451860ea216685f5c480f657d172938e0dc` |
| `tests/browser/class-entry-handoff.browser.test.mjs` | `47a6ed5d93a226e633448435026d7c31dcca7f34` |

The [sanitized reviewed-source receipt](evidence/class-entry-layout-repair-reviewed-ci-20261123.json) records all five required CI jobs and all three CodeQL analyses passing, with 1,927/1,927 code checks and 889/889 native browser checks, zero failures, skips or cancellations. CI used synthetic merge `c8657d193f7691c21a5a6732552bf90bc15645de`, whose tree equals the reviewed source; it does not substitute for eventual exact-main verification.

The real isolated class-entry step passed at **08:44:33–08:45:08 UTC** (**12:44:33–12:45:08 Asia/Yerevan**). Both fictional schools completed class creation, code entry, exact context and roster checks. All eight settled width/text measurements passed: 390 and 1280 px at 100% and 200% text in each school, with document widths exactly matching the viewport and fonts loaded. Owned containers, network and temporary credentials were removed at `08:45:08.6367377Z`. The successful unchanged parent runner calls its independent SQL validator and cleanup assertions before success. This is CI-log/source evidence; full `result.json` was not uploaded or separately inspected. No production QA workflow triggered for this pull-request head; it is neither skipped nor passed production acceptance. Local 27-check verification and four failing old-sequence controls retain the distinct scope described above. A passing new connected run qualifies this measurement protocol on that exact source; it does not retrospectively determine why the original width check failed.

Subsequent documentation commits can retain this pinned qualification only while these files and the application/build/configuration remain unchanged. Required CI still applies to the eventual PR head and merged source. PR540's merge/release record is the place to record the actual merged commit, final CI, bounded public source identity/equivalence verification and source-verified Notion synchronization. This document does not invent those future results, transfer the old PR537 static receipt to a new source identity, or claim fresh signed-in production acceptance. Approval and coordination for PR540 remain required until actually supplied.
