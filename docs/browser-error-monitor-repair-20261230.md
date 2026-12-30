# Browser error monitor repair — 30 December 2026

**Part 1 is prepared and tested locally. Nothing is deployed. Part 2 needs John's decision.**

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

**Release order:** deploy `get-client-failure-summary` (gateway JWT check stays off, as now). The job works with either version of the function.

## Fault 2: reports from the current pages are refused

The collector accepts reports only from page builds registered in the database, for 30 days each. Registration is a manual step after each release. It was last done for PR 560 on 2 December. The page builds released since then were not registered, including the current one (`ad40c351…`). The table holds that one build, which expires on 31 December at 20:10 UTC.

So a green monitor currently does not mean that pages have no errors. The website and CI alerts are separate and are not affected. Past missed reports cannot be recovered.

## Not covered

- No signed-in browser report was sent on the live site.
- The size of the first fault was read from job logs; its cause is an interpretation.

Affected production QA: none. Production QA not run (paused by owner). Owner usability acceptance: not given.
