# Staff changes, phase 1

Date: 24 December 2026. Status: **built and tested on the branch. Not merged, not installed, not deployed.** John approved building parts A and B of the [proposal](staff-changes-proposal-20261224.md) and the access rule fix. Part C, giving a class to another teacher, is not approved and not built.

## What changes

| Who | Before | After |
|---|---|---|
| Master admin, page of a school | No way to add an admin | “Invite another admin”. The new admin joins that school beside the present one. The page also lists who is already invited |
| Master admin and school admin, expired invitation | “Not possible, use another address” | “Invite again” in the same row, valid for 7 days |
| Same, cancelled invitation | The address was refused | Typing the address again works |
| Master admin, teacher invitations | “Send again” was shown but always refused | Only “Cancel”. Only the school's own admin can send these |
| School admin, teacher page | Subjects could be added, not removed | Each subject shows its open classes. One without any can be removed |
| Invited person | A short busy moment could end in a wrong message or the student page | The server tries again. If it is still busy, the page says so and the same button continues |

An address can be invited again only if it had an earlier staff invitation, none was ever accepted, and the account is active, has no place in a school, no student invitation and no learning history. Every other existing account is still refused.

A class counts as open while it is active and its school year is active and not over. The server refuses to remove a subject with an open class. Before, it silently ended those classes. After a removal the teacher cannot open the old closed classes of that subject; their records stay, and adding the subject again gives them back.

To replace an admin: invite the new one, wait until they accept, then suspend the old account. The rule that a school keeps at least one active admin is unchanged.

## Access rule fix

The rule `assignments_class_access` on the old `assignments` table compared a value with itself, so any class member would have matched any class. The table and `class_memberships` are empty and no page reads them, so nothing was exposed. The rule now compares the right class. An undo keeps the correction.

## Production changes that need separate approval

In this order:

1. Install `supabase/releases/staff-changes-1/forward.sql`: one constraint, six replaced functions, three new functions, one rule. It changes no user data and stops if the live source differs from what was read on 24 December.
2. Deploy four Edge Functions: `provision-staff-account`, `manage-staff-invitation`, `manage-teacher-subject`, `accept-staff-account`. Compare each live bundle with the source first and read it back afterwards.
3. Merge the pages.

The present pages keep working after steps 1 and 2. The new pages must not go first: their new buttons would be refused.

Two new shared files, `_shared/staff-invitation-email.mjs` and `_shared/curriculum-busy-retry.mjs`, are imported only by these four functions. No existing shared file changed.

`restore.sql` undoes the database step. It refuses once an admin has been invited to an existing school, because the old rule forbids that record.

## Verification

- `tests/staff-changes-integration.py`, on a disposable local copy with real Postgres and the real sign-in service, now also in CI. It covers wrong roles, wrong school, two acceptances at once, two renewals at once, lapsed and cancelled addresses, an email that was already opened, refused accounts, subjects with open classes, install, failed install, undo and rights.
- Server function tests with a simulated sign-in service, and browser tests with made-up accounts.
- Results on the final code: 2,319 standard tests, all 93 browser test files and nine local journeys pass. The seven new browser tests fail on the previous source.
- The four live Edge Functions matched the repository byte for byte on 24 December 2026.
- Pages viewed at 1280 and 390 pixels and at 200% text; no sideways scrolling.

Not proven: that the live email service delivers these messages, and that the live sign-in service sends the password link without its security check for server requests. The local sign-in service has that check off. Test both with one real invitation after installation.

The SQL functions are not subject-, grade- or programme-specific.

Affected production QA: `sprint-14-actions-qa` and `sprint-14d-analytics-qa` use the changed functions or pages. Neither script needs a change: they grant a subject but never remove one, and no element they look for moved. Production QA not run (paused by owner).

Owner usability acceptance: not given.
