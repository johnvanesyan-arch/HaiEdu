# Sprint 18 Armenian interface, notifications and account mail

14 December 2026 UTC · Local development following [the account work](sprint-18-account-copy-20261214.md) at `fd8a5a1`

## Changes

The previous inventory covered 60 modules. Staff labels remained embedded in shared learner pages. Teacher, material, content, review, dashboard and service feedback modules also contained inline messages. Supabase delivered the account messages without a tracked Armenian template set.

The new [inventory](../web/interface-copy-inventory.json) checks 99 browser modules and 4,708 JavaScript references. Nine new catalogues cover the teacher workspace and previews, reviews and tasks, the content editor and guides, dashboard and service feedback. Six shared modules now use the existing workspace catalogue for staff actions, including recipient selection, file handling, publishing, grading and assignment history. These changes remove 310 previously exempt staff entries. Scope follows roles and workflows across subjects and grades. Curriculum approvals, thresholds and access stay unchanged.

The browser catalogues contain 4,993 keys. All 30 authored HTML pages contribute 1,233 references. The 124 declared HTML exceptions cover branding, runtime data, technical values and curriculum. The remaining 14 JavaScript entries are authored curriculum topics or measurement stimuli. Their exact source context is checked. The [regression tests](../tests/localization-completeness.test.mjs) also detect a new Armenian-bearing module outside the inventory, missing catalogue entries, misplaced markup, unwanted English fallbacks and inconsistent terms. These static checks cannot evaluate naturalness or every string supplied by a provider.

The [working glossary](../web/terminology.hy.mjs) provides account actions, role names and the ten rollover labels. Reviewers should check these terms in context.

| Context | Armenian wording for review |
| --- | --- |
| Platform administrator in the role filter and dashboard | Հարթակի ադմինիստրատոր |
| School administrator | Դպրոցի ադմին |
| Content reviewer | Բովանդակության ստուգող |
| Authenticator app | Հաստատող հավելված |
| Classroom entry | Միանալու կոդ |
| Mastery check | Յուրացման ստուգում |
| Required remediation | Վերականգնողական վարժանք |

The [message and mail record](sprint-18-message-localization-20261214.md) lists the 13 affected Edge Functions, their 90 references, and nine draft messages with synthetic rendering checks. No new notification sender was added. API codes and contract fields remain stable.

## Local evidence

- Before the wording pass, source substitution matched 1,836 expressions with 2,114 references in newly covered modules and 319 expressions with 361 references in existing shared workspaces. The follow-up pass localized three further dashboard labels, updated mixed-language phrases and preserved machine values.
- Browser testing caught a closing quote inside a teacher editor heading pattern. The delimiter now stays with the markup. The authoring test exercises the control and the catalogue check rejects markup in these patterns. Test fixtures now resolve static labels from the same scoped dictionaries as the application.
- The [browser build](../web-build/releases/4c48ed4b089d0934ef351bd8a27eacf9765783ae5a3e03eb1ef3f65b8a531729.json) has 292 inputs and 151 immutable assets. All 151 current and all 149 preceding assets matched their recorded hashes. Both teacher bundles, the web build, interface inventory and production QA dependency checks passed. The focused Node run passed 115 checks.
- The 20-suite Chromium run passed 272 local checks with synthetic data. It covered compiled startup, teacher tasks, review and assignment flows, administrative errors, content, recovery, mail rendering and responsive layouts. This run spanned a workspace key rename. It does not establish live account or provider behavior.
- A full Node run caught a catalogue convention error in the staff keys. They now use the existing `learn.workspace.` namespace. All 21 focused checks passed after the fix with the original namespace assertion intact. The 361 staff references still reconstruct their previous text exactly. A separate Chromium run on the final keys passed all 125 checks covering compiled pages, teacher workspaces, resources, writing, grading and learner activity. This overlaps the broader run above. The final archive check verified 1,417 immutable files across 84 retained releases. The full follow-up Node run passed all 2,370 discovered tests. Restoring commit `fc90850` into a fresh checkout reproduced the 151 browser asset hashes and the nine-message review packet.

## QA and release

The affected production suites are mobile, teacher feedback, resource assignments, English Units 1–3, Chapters III–VI, Sprint 14 actions and Sprint 14D analytics. Seven dependency filters changed. Job permissions, event gates and fixture handling remain unchanged. After an approved release, target only affected suites if requested.

Production QA not run (paused by owner). No deployment, hosted mail, live login, provider configuration or database action was part of this work. The [pending database fix](sprint-18-auth-locks-20261213.md), provider comparison, human Armenian review and authenticated presentation rehearsal remain separate. The current production login problem is unresolved.

Owner usability acceptance: not given.
