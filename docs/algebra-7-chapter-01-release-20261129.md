# Algebra 7 Chapter 1: approved pilot release

29 November 2026. **Release in progress: grading backend installed; website merge and course publication pending.** John answered “yes you may” to publishing the [exact learning-only pilot](algebra-7-chapter-01-launch-20261129.md), including the grading database/backend changes, using automated content review now and specialist review later. He separately confirmed no other agent is merging or releasing during this release and its final documentation record. [Exact acceptance](evidence/algebra-7-chapter-01-owner-acceptance-20261129.json).

The accepted manifest is `62c90d0336d8465081c053a220be9ff9dc179338f6c826831c852d742e73d4fa`: 52 Practice questions, 28 provisional starting-check candidates in two disjoint 14-question forms, eight guides and eight optional teacher-task definitions. One completed baseline unlocks learning, with no pass mark. S06 additional transformations remain available without gating that check. Mastery/Review remain unconfigured; the catalogue's empty Mastery placeholder delivers nothing. No real class, enrollment, teacher task or learner record is created by publication.

The acceptance waives individual manual content-review clicks for these exact versions through the existing MVP administrative workflow. It defers independent specialist/exposure validation for this bounded provisional pilot; it does not mark those reviews passed, claim unseen/equivalent forms, calibrate Algebra mastery or complete the Mathematics course. Current source, whole-bank comparison, actual-version QA, normal approval service and preservation checks remain required.

## Installed capability and dependencies

[Sanitized production installation/readback evidence](evidence/algebra-7-chapter-01-backend-installation-20261129.json):

- Exact-number SQL SHA-256 `014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b` is committed on the database: one enum append, twelve replacements, eight private helpers and three triggers. Twenty function bodies match the reviewed source. All 152 existing application tables and existing function owner/ACL/security settings are preserved. No course or policy activation is part of this update.
- Read-only synthetic values confirm `1/2` and `2/4` compare equal, while `9007199254740992` and `9007199254740993` remain distinct. These probes create no answer or learner record.
- All twelve affected Edge services are updated, active and source-readback verified, including transitive runtime dependencies. Every service retains `verify_jwt: true`. One supplied `types.ts` module is erased by Deno: every declaration/import is type-only and TypeScript transpilation is empty. Every runtime file matches; no runtime code is missing. Unchanged teacher analytics was separately read back and matches its pinned source without another deployment.
- Security advisors return no new exact-number notice. The two existing notices (RLS table with no policy, and paid stolen-password protection) remain unchanged.
- The reviewed browser build `4996a89fa91d719dcd66719da30f4933de7332bad0e9bb43abc9936cbef03d15` is registered until **29 December 2026, 22:16:05 Asia/Yerevan**, preserving all fourteen earlier registrations. Registration does not prove that the website serves it; exact-head CI, approved merge and public-source verification remain next.

Automatic approval review rejected a complete production schema catalogue export because it could expose internal source/security metadata. Verification instead returned only bounded affected-function fingerprints and used preservation comparisons wholly inside the database. The first install safety wrapper stopped on an ambiguous variable before any DDL; it was corrected without changing the reviewed SQL, then installation succeeded. Both facts remain in the private operator record.

## Pending completion

1. Required CI and merge of the exact code, then verify all production pages/assets serve the intended build/source.
2. Import the accepted new curriculum, questions and guides as inactive rows; recheck exact draft fields and immutable v1 snapshots.
3. Evaluate actual production-row QA privately, call the existing current-family approval service, and atomically publish only the accepted learning pilot. Recheck source/configuration/version fingerprints and preserve all unrelated rows. Insert the approved immutable model once; no candidate promotion in place.
4. Verify the bounded catalogue/policy/material readback, record final release evidence, synchronize Notion to merged source and reset the existing reporting reminder to 21 days after this registration.

The previous [owned-local student/teacher rehearsal](evidence/algebra-7-chapter-01-launch-local-20261129.json) is reused with its exact source/configuration scope. No broad writing journey or full local suite is repeated for the release records. Production QA remains paused; fresh signed-in production learner acceptance is not claimed.

Affected production QA: mobile, teacher feedback, resource assignments, English Units 1–3, Physics Chapters III–VI, Sprint 14 actions and Sprint 14D analytics. **Production QA not run (paused by owner).** Owner usability acceptance: not given.
