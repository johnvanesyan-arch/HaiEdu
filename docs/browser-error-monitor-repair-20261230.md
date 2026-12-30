# Browser error monitor repair — 30 December 2026

**Both repairs are live since 30 December 2026.** Automatic registration is confirmed on the live site. The repaired scheduled read has succeeded once. [PR 657](https://github.com/johnvanesyan-arch/HaiEdu/pull/657) merged as `40a9fee5`. John chose automatic registration and approved each release step.

The monitor collects error reports from signed-in pages and opens a GitHub notice when several arrive. The check found two separate faults.

## Fault 1: the scheduled read gives up too early

| Observation | Value |
| --- | --- |
| Last 100 scheduled runs | 40 failed, 59 passed, 1 cancelled |
| Failed runs | In nearly all of the 60 newest runs read, a failure came about 2.5 seconds after the start |
| Limit in the server function | 2 seconds for the database read, one try |
| Database time for the query itself | 92 ms on average, 1.2 s at most, 96 recorded calls |
| Monitor runs over about the same period | About 130 |

**Interpretation:** most failed reads never reached the query. The time is probably lost while a connection opens after a quiet period. The exact stage was not proven, because no Supabase logs were read.

**Repair:** the function allows two tries of up to 4 seconds each. The read is safe to repeat. The job waits up to 15 seconds and now names a fixed reason (`timeout`, `status_503`), so a later failure can be told apart. A lasting outage still fails.

## Fault 2: reports from the current pages are refused

The collector accepts reports only from page builds registered in the database, for 30 days each. Registration is a manual step after each release. It was last done for PR 560 on 2 December. The page builds released since then were not registered, including the current one (`ad40c351…`). The table held that one build, which expires on 31 December at 20:10 UTC.

So until this release a green monitor did not mean that pages have no errors. The website and CI alerts are separate and are not affected. Past missed reports cannot be recovered.

**Repair:** the monitoring job registers the page build committed on `main`, after each completed CI run on `main` and on every scheduled run. Each registration lasts 30 days and is renewed. This replaces the manual step and its per-build approval.

| Part | Change |
| --- | --- |
| Database package `client-build-registration-1` | One new function. It saves one build number for 30 days, never shortens an expiry and refuses new builds once 200 are listed. Browser roles cannot call it. `restore.sql` removes it. |
| Edge Function `register-client-failure-build` | New. Accepts only the monitor's existing dedicated key and one build number. Returns no data. Gateway JWT check off, because the job is not a signed-in person. |
| Job `register_build` | New, in the existing workflow. A failure turns the run red and does not stop the collection of reports. |

**New permission:** the monitor's key could only read totals. It can now also add a build number. It gives no access to pupil data.

## Release

All times are 30 December 2026, UTC.

| Step | Result |
| --- | --- |
| Checks on PR 657 | All required checks passed on `6c319238` |
| Database package, 07:01 | Migration `20261230070148_client_build_registration_1`; the recorded SQL matches the repository (`3751a834…`) |
| `register-client-failure-build` | Version 1, all 4 files identical to the repository |
| `get-client-failure-summary` | Version 5, all 3 files identical to the repository |
| Requests without a key or with a wrong key | Refused with 401 by both functions |
| Merge, 07:05 | `40a9fee5`; CI on `main` passed |
| First registration, 07:36 | The job registered the build `ad40c351…`, which expires on 29 January 2027 |
| Domains | `haiedu.am` and `www.haiedu.am` serve that same build |

No Supabase logs were read.

**Rollback:** `restore.sql` removes the database function. The registration job then fails visibly, so revert the workflow job as well.

## Verification

- The database test, on a private local database, covers: a new build refused before registration and accepted after it, renewal, the ceiling, invalid values, access and removal.
- Unit tests cover the key check, request limits, fixed address, failure reasons and which events may register.
- The new Edge Function was not run in the local Edge runtime before release. Its first full run was the live registration at 07:36.

## Not covered

- Only one scheduled read has run since the release: [30 December, 09:27 UTC](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/52721163552), successful, no reports found. Several runs are needed to show that the timeout repair works.
- No signed-in page has sent a report since the registration, so acceptance of a live report is not shown.
- GitHub starts the hourly schedule only a few times a day, and each read covers the last 70 minutes. Reports between reads are stored for up to seven days but raise no notice. This gap is not changed here.

- The size of the first fault was read from job logs; its cause is an interpretation.

Affected production QA: none. Production QA not run (paused by owner). Owner usability acceptance: not given.
