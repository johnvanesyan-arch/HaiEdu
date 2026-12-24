# School admin audit — 24 December 2026

John asked for a design and wiring audit of the school admin pages. John approved items 1–7 later the same day; see [what was built](school-admin-pages-20261224.md). Item 8 is not approved.

## What was checked

- `school-admin.html` (Home, School year, Teachers, Invite teacher, Pending invitations) and `school-teacher.html`, with real page code and made-up data.
- 390 px and 1280 px wide, 200% text at 390 px, an empty school, a school with 34 active teachers, an account with two schools, failed requests and refused forms.
- Server functions were read in the repository. Production was read for counts only, without personal data.
- No page errors or sideways page scrolling were found in the checked states. Text contrast was measured on the Teachers section only and passed.

Not checked: a signed-in school admin, real emails, and the accuracy of results.

## Facts

### Wrong or missing

| # | Finding | Evidence |
|---|---|---|
| F1 | When the school years and invitations fail to load, Home still says the school's main settings are ready and shows 0 pending invitations. | Reproduced; `renderOverview` in `web/school-admin.js` |
| F2 | Opening a year that overlaps another one shows a general “check the dates and permission” message. The specific message exists but cannot appear, because the page reads the reason from the wrong place. | Reproduced with the server's 409 reply |
| F3 | No page can give an existing teacher another subject. The invitation refuses someone who already has a school role. A server function for adding a subject exists (`manage-teacher-subject`), but no page calls it. | Code search; migrations 0093 and 0094 |
| F4 | After a teacher stops working at a school, their classes stay without a teacher. The server lists such classes, but no page shows them, and no function can give a class to another teacher. | `unassignedClasses` is unused; only class creation adds an assignment. Production has none today |
| F5 | For an account with two schools, sending an invitation resets the school but leaves the other school's subject selected. | Reproduced. No current admin has two schools |
| F6 | An expired invitation can only be cancelled; the email must then be typed again. | Page and resend rule |

### Clutter

| # | Finding | Evidence |
|---|---|---|
| C1 | Home is 5,819 px tall on a phone (about 7 screens), 15,466 px at 200% text. An empty school still has 4,062 px. | Measured |
| C2 | Four Home shortcuts repeat the four menu entries. The one line saying what to do next is below them. | Rendered |
| C3 | The four result totals come last, after six filters and long notes about versions and rules. Each kind of work shows one class and hides the others under “other separate results”. | Rendered |
| C4 | Each teacher card shows two red buttons, archive and stop work, without explaining the difference on the page. With 34 teachers the list is 15,607 px on a phone, with no search. | Measured |
| C5 | Every section repeats a “School accounts” card. On a phone the section's own title starts at 574 px of an 844 px screen. The browser tab title never changes. | Measured |
| C6 | The phone menu scrolls sideways; two of five entries are outside the screen. Account and Sign out take a second row. | Rendered |
| C7 | The school list appears in four places although each current admin has one school. | Rendered; production count |
| C8 | The form for opening a year stays open when a year is active. Year dates are shown as 2026-09-01, not 01.09.2026. | Rendered |
| C9 | Result cards have no inner space; text touches the edge. Two filters are styled differently from the rest. | Rendered |
| C10 | A teacher, their invitation and the invitation form are three separate sections. | Menu |

## Proposed changes

Ranked by whether the problem blocks or misleads the admin, then how often it is met, then effort.

1. **Correct wrong messages** (F1, F2, F5). Show “could not load” instead of a zero or “ready”; show the overlap message; keep school and subject together.
2. **Give a teacher another subject** from the teacher's page (F3). The server function exists. Removing a subject also needs a small server change.
3. **Short Home** (C1, C2): what needs action first, then four numbers that link to their pages. No repeated shortcuts.
4. **Results on their own page** (C3, C9): totals first, then one row per class, with filters and technical notes folded. Results stay separate as the rules require.
5. **One Teachers page** (C4, C10, F6): invite button, waiting invitations, then one compact row per teacher with search. An expired invitation offers “Invite again” (found impossible without a server change; see the build record). Archive and stop work move to the teacher's page, each with one line on what it does.
6. **Clear titles and menu** (C5–C7): each page has its own title; four menu entries, Home, Teachers, Results and School year, in one phone row; the school list appears once, only for accounts with several schools.
7. **School year** (C8): current year first; the form folded behind “Open a new year”; dates as 01.09.2026.
8. **Classes without a teacher** (F4): show them on Home and give a class to another teacher. This needs a new server function and separate approval.

Items 1–7 need no database change, apart from removing a subject in item 2. Old links such as `#pendingPanel` must keep working.

## Affected production QA

None now. If built, `sprint-14-actions-qa` and `sprint-14d-analytics-qa` open these pages and need their scripts checked in the same change.

Production QA not run (paused by owner). Owner usability acceptance: not given.
