# Sprint 18 account messages and presentation readiness

14 December 2026 UTC · Local work based on `da63918`

John chose to continue building on Supabase Free while hosted sign-in remains unresolved. Defer the paid-plan decision and hosted recovery work until presentation preparation. This decision allows local development to continue. Hosted acceptance remains open.

## Scope and behavior

The shared browser interface previously embedded account messages in six modules. These modules now use the existing Armenian formatter with explicit feature catalogues.

| Catalogue | Consumers | Patterns |
| --- | --- | ---: |
| Access | Account access, challenge, authentication feedback | 33 |
| Class joining | Join page and retained dashboard card | 20 |
| Privacy | Account and data page for all roles | 78 |

The admin security console also uses the shared authentication feedback. Timeouts, rejected checks, and rate limits keep their separate messages. The join page still verifies membership before redirecting. Class and course names are inserted as literal values. The retained card escapes its text and placeholder. Privacy inventory labels and values now display literally even if they contain markup. No school, subject, course or grade is assumed.

The localization check now covers 60 modules and 2,230 JavaScript references. The existing 30 HTML pages, 1,233 HTML references and 124 HTML exceptions are unchanged. The six additional modules have no raw Armenian exceptions. The common startup bundle excludes all three new catalogues. Existing mixed-language expressions such as “join code” still await terminology review.

## Local verification

- Substituting the messages back into the six previous sources matched all 149 call sites after accounting for imports, layout and intentional HTML escaping. All 131 patterns are used.
- A synthetic privacy value containing formatting characters rendered as markup before the change. The new regression now verifies literal text and zero nested elements.
- The first isolated Chromium run passed 178 checks covering onboarding, recovery, account switching, sign-out, error feedback, privacy, class entry and request isolation. A second run passed 76 checks covering the compiled site, admin MFA and class entry, including both join controls. The two runs overlap. All 30 compiled pages initialized. The services and accounts were simulated.
- The localization check, teacher bundle check, web asset check and browser QA dependency check passed. The [browser build](../web-build/releases/fe2a1dd7860453dd2c854f65d78e7102bd973545aae1c19c814c447c75ec4838.json) contains 149 assets from 282 inputs. All 149 assets from the previous build retained their hashes in the archive.
- All 2,296 tests in the full Node suite passed. A separate 56-test focused run also passed.

## Release and QA

The production dependency audit identified teacher feedback through privacy and Sprint 14D analytics through account access. Their path filters include the new imports. Existing locators, manual gates and fixture safeguards are unchanged. The QA dependency check covers the common release manifest separately.

Local branch only. No hosted access check, migration, deployment, plan change or remote release was performed. Production QA not run (paused by owner). The [locking change](sprint-18-auth-locks-20261213.md) in [PR #591](https://github.com/johnvanesyan-arch/HaiEdu/pull/591) remains a separate database rollout. The [sign-in incident](auth-timeouts-20261213.md) is open.

## Remaining work

Continue teacher interface, email and notification localization locally. Armenian terminology, in-context human review and release acceptance remain open.

Allow several days before a presentation to rehearse the intended build. Check project status and actual compute capacity, revisit the database change separately, and verify a fresh student sign-in, Home, a lesson, saved progress after reload and sign-out. A plan upgrade alone cannot establish recovery. Keep a recording using fictional data as a fallback.

Owner usability acceptance: not given.
