# Sign-in timeouts on 13 December 2026

**Open service incident.** A student sign-in report led to four failed production password requests between 14:12 and 14:25 UTC. No request in that interval reached profile lookup or student loading. The sign-in service is shared by all roles. We have no per-role counts for rejected requests. The feedback patch is separate from service recovery.

## Supabase support draft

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

On the deployed build, a failed submission starts a fresh security check while the previous prompt stays below the form. The green check belongs to the current widget. It cannot confirm the previous sign-in. The public form rendered without credentials. The isolated regression reproduced the stale Armenian prompt using synthetic Auth and challenge responses. This report contains no account identifiers, request IDs or sign-in material.

The proposed change clears only challenge prompts when the current check completes. Explicit timeouts use a service-delay message. A pending login shows progress. Login, registration, password reset and signed-in password recovery use the same behavior. Credentials, CAPTCHA enforcement, profile checks, role routing and retry policy are unchanged. There are no automatic submissions. No database, Edge Function or service configuration change is included.

**Recovery check.** A fresh, authorized student sign-in must receive a successful Auth response, load the active profile and reach student Home. A completed widget, public page read or synthetic test cannot establish production recovery. Check for renewed 504/400 pairs if the issue recurs.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
