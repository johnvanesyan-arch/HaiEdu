# School admin: three display fixes from rehearsal step 9 — 2 January 2027

**Status:** built, not released. John asked for them on 2 January 2027 ("Fix all three").

## Where they come from

John opened the live school admin pages for Գլուխ III with the test school. Every number matched the saved data: one pupil of one in the diagnostic, the practice and the final check, although that pupil took the check twice. Three display problems remained.

| Page | Before | After |
|---|---|---|
| Class page, «Որտեղ է դասարանը» | Long words broke in the middle: «փոխազդեցություն-ը» | The chapter column is wider and its text slightly smaller, so words stay whole. Where two cards side by side leave too little room, they stand one under the other |
| Home, «Ձեր ուշադրությանը» | The button took half the card and squeezed the text | The button goes under the text when the card is too narrow for both |
| Results, final check card | «Ստուգումը հանձնել են», with «փորձածներից» only in small text, beside a grid that counts the whole class | «Ստուգումը հանձնել են փորձածներից»; the small text now says only «ամեն գլուխը հաշվվում է առանձին» |

No number or calculation changes. The card still counts the pupils who tried the check and the grid everyone who was in the class during the year.

## Limits

- The progress bars on the class page are shorter on a computer of about 1,280 px, because the chapter names take the space. The numbers beside them are unchanged.
- On a phone with doubled text the chapter names are slightly smaller than the text around them; the longest word does not fit otherwise.

## Consumers

`web/school-admin.css` is shared. The attention list of the master admin's Home follows the same button rule; it is the only other user of these styles. This is shared core and names no subject.

## Affected production QA

None. No production suite reads these parts.

## Verification

- A new browser test opens the class page, Results and Home with the longest live chapter names at nine sizes: 390 to 1,630 px, three of them with doubled text. All nine fail on the previous source and pass now.
- Rendered pages looked at: class page, Results and Home at 1,280 px, and the class page at 768 px.
- Wider test runs: in progress when this was first committed.

Production QA not run (paused by owner). Affected suites: none.

Owner usability acceptance: not given.
