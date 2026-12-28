# Physics 7: stray marks removed from one help entry

Prepared 28 December 2026, not installed. John asked for it with "Prepare hint fix". Installing changes production content and needs his separate approval.

## What pupils see now

The marks around "0 °C" show as plain characters. One published help entry holds this text, and it serves four questions: `PHY7-U02-S08-I01` to `I04`. Pupils meet it in course practice and in finished sent practice. The marks came in with an Armenian wording edit in October 2026.

| | Text |
|---|---|
| Before | Ընդ որում, մի՛ մոռացիր, որ `**0 °C**` ջերմաստիճանում մասնիկների շարժումը կանգ չի առնում։ |
| After | Ընդ որում, մի՛ մոռացիր, որ `0 °C` ջերմաստիճանում մասնիկների շարժումը կանգ չի առնում։ |

Four characters go. No word, number or other sign changes. A read-only search on production found these marks in no other published help entry and in no question.

## What the package does

`supabase/releases/physics-7-hint-marks/forward.sql`:

- Changes the text pupils see, and adds the same text as the newest version in the content editor. Otherwise the next edit there would bring the marks back.
- Keeps every earlier version. The new one is recorded as made by the system on the owner's decision, with no reviewer named.
- Stops without writing if the text, or its latest version in the editor, differs from what was checked here.
- `restore.sql` publishes the earlier text again as a further version.

No question, answer, score, student record, page or Edge Function changes. It takes effect as soon as it is installed.

## Verification

- `tests/physics-7-hint-marks.test.mjs`, in an isolated database with the platform's own guide tables, version rules and history protection: exact text, history, repeat refused, undo and reinstall, and three changed states refused.
- The expected fingerprints of the text before and after were computed on production, read-only.
- Whole-bank comparison: not repeated. No question, meaning or wording changes.
- **Affected production QA:** none.

Owner usability acceptance: not given.
