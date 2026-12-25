# Review of older pull requests

25 December 2026 UTC. John asked for the five open non-dependency pull requests to be reviewed before the unreleased December sprints. Nothing in this record has been deployed, and no production data was changed.

| Pull request | Finding | Disposition |
| --- | --- | --- |
| [580](https://github.com/johnvanesyan-arch/HaiEdu/pull/580) Guide list reads | Still needed. The problem has grown. | Refreshed on current `main`; see below |
| [556](https://github.com/johnvanesyan-arch/HaiEdu/pull/556) English 7 Unit 6 records and phone spacing | The unit is live but its records and QA scope were never merged. Later page updates made the spacing change unnecessary. | Records and QA scope kept; spacing change and its browser build dropped |
| [553](https://github.com/johnvanesyan-arch/HaiEdu/pull/553) Teacher sidebar release record | The sidebar order was released on 26 November, but the registers still said "not released". | Records kept; registers corrected |
| [407](https://github.com/johnvanesyan-arch/HaiEdu/pull/407) Code ownership and independent review | Needs a second reviewer, and John recorded on 5 November that none is available. The branch no longer shares history with `main`. | Not taken. BF-01 stays open |
| [43](https://github.com/johnvanesyan-arch/HaiEdu/pull/43) Chapter Review coverage | The behaviour it describes still exists, but the branch cannot be applied: the Review start has since gained a second, governed path. | Not taken. Kept as an open item below |

## Guide list

The content guides page asks `manage-remediation-guides` for every guide with its full text. Production now has 1,304 guides (Algebra 290, Armenian 256, English 230, Physics 528).

- **Size.** Read-only measurement on production: the current list is 5,505 kB of JSON, the new one 1,279 kB.
- **Missing rows, likely.** The hosted data API returns at most 1,000 rows per request by default. The current list makes one request, so the last 304 Physics guides would not appear. The project's configured limit was not read, and no signed-in check was made. The new list reads 500 rows at a time until it has them all.
- **Same information.** The new query was run read-only against production and compared with the current catalogue: 1,304 of 1,304 rows carry identical list fields and titles.

Students are not affected; only content staff use this list. Opening one guide still loads its full text through the unchanged detail request.

**To release, with separate approvals:** install `20261205091018_admin_guide_list_io.sql` (one new service-only view), then deploy `manage-remediation-guides` and read both back. Installing the view first matters: without it the new function cannot list guides. The earlier [design and rollback notes](admin-query-io-20261205.md) still apply.

## Chapter Review coverage, open item

A Review counts a question as covered once it is handed out, even if the student abandons the session without answering it. Both `start_chapter_review_atomic` and `private.prepare_governed_lifecycle` do this. Production has two Review sessions and none abandoned, so nobody is affected yet. Changing it alters a learning rule and needs John's decision and a new design covering both paths.

## Production QA

Affected production QA: `sprint-15a3-authenticated-qa` (guide list). The Unit 6 scope is also added to the shared QA allowlist. No page, class name, control or wording changes.

Production QA not run (paused by owner). Owner usability acceptance: not given.
