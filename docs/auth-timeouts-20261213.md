# Sign-in timeouts on 13 December 2026

**Sign-in feedback deployed. Service recovery unverified.** After a student sign-in problem was reported, we identified four failed production password requests between 14:12 and 14:25 UTC. No request in that interval reached profile lookup or student loading. The sign-in service is shared by all roles. We have no per-role counts for rejected requests. The browser change addresses the misleading prompt. It cannot establish whether the underlying timeouts have ended.

## Supabase support report

Supabase confirmed receipt of a high-severity request on 13 December 2026 at 15:40 UTC. The request covered Authentication and Database. We sent the timeline below without student details or attachments and left optional project access off. Support will reply by email. The confirmation screen did not display a ticket number.

**Subject — Password sign-in times out before returning a duplicate CAPTCHA error in eu-central-1**

Please investigate Auth and gateway handling of password grants for our project in eu-central-1 on 13 December 2026, 14:12–14:25 UTC. Four browser-facing POSTs to `/auth/v1/token` each returned HTTP 400 `captcha_failed`. All four Auth request IDs have two entries each, a 504 `request_timeout` followed by a 400 `captcha_failed` with `timeout-or-duplicate`. The public form displays a completed Turnstile check.

| Gateway request UTC | Gateway origin time | Auth 504 logged UTC | Auth duration before timeout | Auth 400 logged UTC |
| --- | ---: | --- | ---: | --- |
| 14:12:32.962 | 30.383 s | 14:12:56 | 11.091 s | 14:13:02 |
| 14:13:12.704 | 14.114 s | 14:13:22 | 10.001 s | 14:13:26 |
| 14:19:17.679 | 14.157 s | 14:19:30 | 10.000 s | 14:19:31 |
| 14:24:09.979 | 19.926 s | 14:24:27 | 10.496 s | 14:24:29 |

We correlated the two Auth events by request ID and aligned them to the gateway by time. We saw no invalid-credential response or HTTP 402/429 during this interval. A database snapshot at 14:21:07 UTC had five clients out of 60 connections, zero lock waiters and zero I/O waiters. PostgreSQL logged 11 canceled statements (57014) from 14:00 to 14:30, ten referring to `pg_stat_statements`. A separate read-only activity check timed out through the management integration. Similar Auth timeouts occurred at about 20:54 UTC on 12 December, before the current rollout.

At 14:32 UTC a single table-free read of `statement_timestamp()` and `clock_timestamp()` returned 14:32:47.783154 and 14:32:52.104377 UTC respectively. The 4.321-second difference includes server scheduling and processing before the expression was evaluated. The management request took about 88 seconds end to end. This is a separate observation, not a measurement of time spent by the failed sign-ins.

Please check where Auth spent the first 10 seconds, whether the gateway repeated a request after its verification had already been processed, and whether compute, disk, pool wait or upstream verification latency affected this project. Please advise on immediate recovery while keeping CAPTCHA enabled. The aggregate logs alone do not identify the cause.

## HaiEdu verification and change scope

Before this release, a failed submission started a fresh security check while the previous prompt stayed below the form. The green check showed that the new verification succeeded. It gave no information about the previous sign-in. The public form rendered without credentials. The isolated regression reproduced the stale Armenian prompt using synthetic Auth and challenge responses. This report contains no account identifiers, request IDs or sign-in material.

Sign-in, registration, password reset and signed-in password recovery now clear stale verification prompts when a new check completes. Other errors stay visible. Direct timeouts show a service delay message. The sign-in form also shows progress while a request is pending. Credentials, CAPTCHA enforcement, profile checks, role routing and retry policy are unchanged. There are no automatic submissions. No database, Edge Function or service configuration changed.

## Release verification

[PR #588](https://github.com/johnvanesyan-arch/HaiEdu/pull/588) merged at [`88dffdb1`](https://github.com/johnvanesyan-arch/HaiEdu/commit/88dffdb1cb44c37363d911f2d5ae25ec9ec2f627). Its files matched the tested commit. All five jobs passed in [PR CI](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/49122322439) and on [main](https://github.com/johnvanesyan-arch/HaiEdu/actions/runs/49128038956). Six new cases reproduced the old feedback problems. Local checks passed 2,296 tests and 139 isolated Chromium cases across six suites. A synthetic retry reached student Home.

At 2026-12-13 15:56:12 UTC, [haiedu.am](https://haiedu.am) and [www.haiedu.am](https://www.haiedu.am) pointed to the same automatically assigned Vercel deployment. We verified the commit marker, full manifest, sign-in, privacy and admin security HTML and all five changed JavaScript files against the [release receipt](evidence/auth-feedback-20261213.json). These public reads required no credentials. They do not verify an authenticated session.

All 13 affected workflows skipped on the main push. These cover Chapters II–VI, English Units 1–3, mobile, resource assignments, Sprint 14 actions, Sprint 14D analytics and teacher feedback. If requested, start with the mobile and Sprint 14D authenticated workflows. The shared login form also needs a normal student sign-in to confirm recovery.

**Recovery check.** A fresh, authorized student sign-in must receive a successful Auth response, load the active profile and reach student Home. A completed widget, public page read or synthetic test cannot establish production recovery. Check for renewed 504/400 pairs if the issue recurs.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
