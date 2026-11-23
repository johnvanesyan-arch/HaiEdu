# Class journey, stage 2a — code entry, 23 November 2026

**Historical candidate record, superseded for release status.** Owner-approved PR537 merged as `1a1c6a2bfb482ea870237f1cfbe41f2058d0aa66`, with the reviewed source tree preserved. The candidate checkpoints below remain unchanged as history; their pending-CI and not-released statements describe that earlier checkpoint. Reviewed-head CI and connected isolated acceptance subsequently passed. See the [dated release record](class-entry-journey-release-20261123.md) for exact evidence and remaining release gates. No fresh signed-in production journey or owner usability acceptance is claimed.

**Implementation candidate; not released.** Based on merged main `e80e4b860d07ab0702ff866e636545ee314a0522`. John asked to continue the class journey using 6.1 Sol. The assignment loop released in PR535 remains the preceding stage. This slice covers school class creation, one-use code entry, exact governed course navigation and teacher roster readback. Email invitation acceptance, learning/progress continuity and whole-class usability are later stages.

Owner usability acceptance: not given.

## Reproduced problem and correction

A native browser test used the actual join page and Home with fictional service replies. The learner had an older Physics selection and joined an English class. The join receipt named English; Home reopened Physics. The original source failed the expected English course-selection assertion.

Join now carries its verified class and joining-account IDs to Home. They are navigation hints only. Home resolves them against the current account's fresh server-authorized contexts; the hints grant no access. An unambiguous course is selected. A single available unit may open; multiple units/releases require the existing unit selector. A missing, malformed, duplicated, ambiguous, revoked or wrong-account hint cannot silently reopen an unrelated remembered course. A valid single-unit choice is remembered for the next ordinary Home visit. Changing the account or receiving an old join response cannot restore the preceding account's view.

A membership without a governed learning context still confirms the class join, but omits the inaccurate promise that a course is opening. The layout, controls and approved Armenian wording are retained. The only text adjustment removes that existing clause when it is false. No assessment, recommendation, curriculum-release or backend permission rule changes.

The initial rendered audit reproduced the wrong-course handoff. Candidate native checks also measure single- and multiple-unit Home at 390 and 1280 px, normal and doubled root text, including document width and control clipping. These checks use actual HTML/modules with synthetic responses; they are not fresh signed-in production checks or browser zoom/Safari/device qualification.

## Connected isolated acceptance

The `class-entry` profile in `scripts/run-local-staging.py` owns a disposable two-school database and real local Auth, Edge and PostgREST services. Its browser uses actual teacher/student pages and unmodified application services. Host, source, build, network and teardown guards are retained. No production target or credential is accepted.

The baseline has two existing enrolled learners. Two additional Auth students start with **no** school membership, enrollment or legacy membership. The fixture seeds only two expired negative-control codes; it does not seed the classes or enrollments the browser must create.

For each fictional school/subject the runner:

1. Refuses teacher class creation with another school's year or programme; creates a real class through the teacher form.
2. Issues a one-use code through the Invitations tab, revokes it, then issues a replacement. Another school's invitation scope is refused.
3. Opens the join link while signed out, follows its normal login link and verifies the code survives login.
4. Establishes that the fresh learner has no class/course contexts and cannot read another enrollment. Expired, revoked and malformed codes are refused.
5. Joins through the actual form, reads back the new exact enrollment/class/programme/release/unit and checks Home. Another school's context remains refused. The fixture's unconfigured assessments stay unavailable; no learning session is started.
6. Confirms a used code neither duplicates enrollment nor admits the pre-existing learner; verifies the new learner alone appears in the teacher's exact roster after reload.

The parent independently queries PostgreSQL for exact class, assignment, membership, invitation and enrollment bindings; the original enrollments; expired/revoked/consumed code states; and zero learning writes, open Auth sessions, rate-budget buckets or legacy memberships. Six accounts sign in; eight fictional users exist in the fixture. Success is saved only after browser/network shutdown and owned-container cleanup.

The required CI database job runs this profile. The runner and fixture source syntax and all 37 offline service bundles are checked locally. **Connected execution is pending CI:** local Docker startup was not retried because the workspace has under 100 MB free and the preceding stage already failed before database startup for that reason. Source review and building bundles are not described as a successful backend rehearsal.

## Verification checkpoints

| Check | Result |
| --- | --- |
| Original wrong-course reproduction | Failed as expected: remembered older course opened. |
| New native handoff suite | 23/23 pass, including exact release choice, invalid/ambiguous hints, account changes, ordinary Home reopening and history navigation. |
| Existing Home native suite | 46/46 pass unchanged. |
| Request isolation, rate-budget UI and learning-context native suites | 33/33 pass unchanged. |
| Existing join/navigation source checks | 16/16 pass. |
| Local gateway/target guards | 13/13 pass. |
| Complete code tests | `npm test`: 1,927/1,927 pass; zero failures, skips or cancellations. |
| Generated teacher/browser parity, archive and QA dependencies | Pass. Browser build `74964bebafcda47269fe78b06d4ee76760a38bf6b4aa67a1d68fc5825974c48d`; 29 pages, 137 assets. |
| Connected class-entry profile and all required CI jobs | Pending exact-head CI; no backend success claimed yet. |

Chromium is `/usr/bin/chromium`. An external temporary launch shim supplies that executable to older retained suites; it changes no test assertions or product modules. Checks do not establish Safari, screen-reader, real-device or BFCache qualification.

## Production QA currency

**Production QA not run (paused by owner).** Direct Home consumers: mobile, teacher feedback, resource assignments, English Units 1–3 pilot reads, and Chapters II–VI pilot reads. Static dependency traversal maps ten suites; Chapter II's computed route is checked manually. Existing explicit enrollment/release/unit URLs, page controls, selectors and service response shapes are retained. The live scripts do not exercise code joining or assert its old exact redirect URL, so none needs a locator/behavior rewrite for this slice. Their dependency triggers and the shared designated-fixture serialization guard pass. The isolated source assertion for the old redirect is updated alongside the new native behavior regression.

When production QA is resumed, prefer a targeted mobile/Home and applicable pilot read, rather than a full round. A future fresh-join live check would need its own designated fixture/cleanup plan; this candidate does not dispatch one.

## Remaining boundaries

- School email invitations still need connected new/existing-recipient acceptance, including recipient and expiry controls. Code entry uses an existing confirmed Auth account; it does not qualify sign-up/email delivery.
- The current one-use code policy refuses replay even for the student who already consumed it. A lost successful response therefore needs a separately designed reconciliation/recovery path. This candidate records and tests the current refusal; it does not claim that risk is repaired.
- Personal-account class creation still assumes a fixed subject/grade in its legacy service. This is existing migration debt, outside school class creation. The shared join/Home handoff avoids opening an unrelated governed course for that route; it does not qualify multi-subject personal setup.
- Diagnostic, practice, audio, checks, student history and teacher progress need a later connected sequence starting from this newly created enrollment. Existing learning evidence does not alone establish that whole sequence.
- No I-2 activation, teacher-account migration, production backend deployment, schema/settings change, release, reporting registration or reminder change is included. The original unexplained Home warning remains open.

Merge/release approval, fresh merge coordination, exact merged-source CI, build-specific reporting registration approval and public static verification remain separate gates. Notion is synchronized only after an approved merge with verified source.
