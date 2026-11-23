# Tablet student-header readability — 23 November 2026

**Verified product release — 23 November 2026.** Owner-approved PR543 merged as `86247d2a44d53b37f9b556ecb9c48e800e34d7b4`, preserving the reviewed tree. Reviewed/exact-main CI and CodeQL pass; fresh full public static verification and approved build registration/readback are complete. See the [release record](tablet-header-readability-release-20261123.md). The candidate statements below preserve the earlier implementation checkpoint; they do not describe the current product release status. This documentation branch's publication and Notion synchronization remain separate.

## Historical implementation candidate

John approved repairing the tablet readability defect identified by the paired teacher/student audit. This candidate is based on released main `28204fcb44c8445ddea552e44eaaba7a980324b8` (PR542). It is a separate browser repair, not a new learning rule or backend release. This is a release candidate; exact-head CI, merge, browser-build reporting registration and hosted verification remain release gates. PR metadata tracks publication.

Owner usability acceptance: not given.

## Before and after

At 768 px with doubled root text (32 px), the student course/progress header kept its controls in a nonwrapping row. The title yielded to **zero layout width**: its Armenian words painted character by character across about 25 lines. The header became 4,181 px tall, despite passing the old document-width check.

The shared tablet rule now wraps the header and its actions when they no longer fit. A text-relative title flex basis reserves useful space before the actions move below. The same fictional title now occupies two intact lines at 626 px width; the header is 457 px tall. No font size, text, action, route or tab order changed. Normal-text Home still satisfies its existing same-row and 110 px header-height check.

The change is limited to the existing 761–1100 px tablet rule. It applies to ordinary student headers on Home, My work, courses, legacy course/assessment/progress pages and materials. The stylesheet's fourteen HTML consumers were reviewed: utility pages retain their explicit exclusion, staff library/workflow headers do not match this selector, and the existing phone, desktop and focused-player rules remain in place. It contains no subject, grade, class or assessment assumption.

## Verification

- The new 768 px / 200% regression failed against the prior stylesheet: title width 0, approximately 25 lines, no document overflow. Its assertions check actual title width, line count, word ranges, action overlap/clipping, page width and focusability rather than checking a CSS declaration.
- Sixteen new course/progress cases pass across 761, 768, 960 and 1100 px, normal and doubled root text, using two existing fictional subject contexts. The existing normal-text tablet header check passes unchanged.
- The combined and fallback My work word-readability matrix now includes 768 px, alongside its phone and desktop cases.
- A fresh independent rendered review confirms the original tablet failure is repaired, its title words stay intact, and native keyboard traversal still reaches the visible controls. Phone and desktop comparison captures retain their earlier title geometry.
- All 262 checks in seven affected native-browser suites pass, with no failures, skips or cancellations: student workspace, Home, course page, My work, utilities, Forest font and class-entry handoff. The complete `npm test` run also passes: 1,929 code tests, zero failures/skips/cancellations. [Bounded before/after and verification receipt](evidence/tablet-header-readability-20261123.json).
- Teacher-bundle parity, the browser build/archive checks, and the production-QA dependency/serialization audit pass. Build: `e4f555bb4148f8fec0f57948073f9e8a68f980ba3b0132bbbaa891abaaa3e02a` (29 pages, 137 current assets). The generated student-shell asset changes because it names the new stylesheet asset; no source JavaScript changed.

These checks use actual repository pages, modules and styles with intercepted fictional service replies in Chromium. Doubled root text is not browser zoom. No fresh backend rehearsal, live account sign-in, production QA, Safari, screen-reader or real-device qualification is claimed. Earlier unchanged backend evidence remains separate.

## Production QA and release boundary

Affected production QA: mobile; teacher feedback; resource assignments; English Units 1–3 pilot reads; Chapters II–VI pilot reads; Sprint 14 actions; Sprint 14D analytics — 13 suites. Twelve are static dependency consumers; Chapter II additionally follows computed course routes. Some shared-stylesheet consumers do not match the bounded selector, but their dependency triggers remain covered. No wording, navigation hook, locator or confirmation contract changed, so no acceptance-script update is required.

Production QA not run (paused by owner). After an approved release, a targeted manual tablet course/progress/My work check is appropriate if John requests it. Production settings and registered builds have not changed; this candidate is not live. Other findings from the audit (library failure counts, school identification, enlarged-phone navigation density and material explanations) remain separate.
