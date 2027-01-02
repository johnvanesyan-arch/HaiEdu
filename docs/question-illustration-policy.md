# Platform-wide question illustration requirement

Approved by John: 2026-10-05. Applies to question authoring and finalization across every subject, grade, chapter and curriculum release, including Diagnostic, Practice, Chapter Review and Mastery Check. The central question bank follows the same requirement wherever schools, teachers or classrooms use it.

Include relevant illustrations from the applicable source textbook wherever they support the question's task. Preserve scientific meaning and necessary labels; record the textbook edition, page and figure. Include the image in the governed question/version review rather than publishing an unreviewed attachment separately.

Content QA must check desktop/mobile readability, appropriate Armenian alternative text and whether the crop, labels or captions reveal the answer. Protected diagnostic/mastery content must also retain its exposure and separation rules when a textbook stimulus is reused. An illustration is required when it materially supports or is necessary to interpret the task; a purely verbal question need not receive an unrelated picture.

## Native pictures — John's rule of 2 January 2027

Every picture taken from a book is made native before it is used on the platform. This covers every subject and every place a picture appears: questions, hints, worked examples, guides and pages. It replaces the earlier practice of publishing exact crops. Opening a whole book or PDF as reading material is not affected.

**Native means the book's picture, adapted to the platform.** There are two ways:

- **A drawing, diagram, graph or table is redrawn**, as close to the book's as the task needs. It may be exactly the same picture in our colours, font and line.
- **A photograph stays the same photograph**, adapted: cut cleanly, without page text, caption or book background, sharp enough and the right size for a phone.

A raw crop or scan of a page is not native, also when it sits inside an SVG file.

| A native picture | Detail |
| --- | --- |
| Keeps the facts | Every value, scale, direction, proportion, label and relation the task needs is the same and is compared with the book |
| Leaves out the rest | No book background, caption, figure number, page text or decoration. Nothing that gives the answer away |
| Looks like HaiEdu | For a drawing: white background, the framework's font, line and figure colours. Colour is never the only difference between two things |
| Is readable on a phone | A drawing is an SVG with a `viewBox`; labels at least 16 in a drawing 360 wide, which is 14 px on a 320 px screen |
| Uses our words | Armenian terms from the approved textbook and the same letters and units as the question. English content keeps English labels |
| Has a description | Armenian alternative text that says what is needed to answer, without giving the answer |
| Records its source | Authors, book, edition, page and figure, in the question record and in the file or the list of photographs |

`scripts/native_figure.py` has the drawing helpers and three worked examples; the [visual guide](design/framework/index.html) shows them beside the book versions. Labels are saved as outlines because a question shows its picture as a separate file, which cannot use the page's font.

**Photographs.** Add the file to [`photographs.json`](design/framework/photographs.json) with its source; the check refuses an unlisted one. Do not turn a photograph that is evidence, such as the microscope picture of atoms (figure 29), into a drawing that looks like a photograph.

**Rights.** John stated on 2 January 2027 that Armenian law allows the platform to use the book's photographs and to redraw its pictures exactly, adapted to the platform. This records the owner's statement; it is not a legal review.

**Existing pictures.** On 2 January 2027 the repository held 46 files cropped or copied from *Ֆիզիկա 7*, including older versions. They stay in place because saved question versions refer to them. A replacement changes what the pupil sees, so each one is a new question version with the usual comparison, checks and fresh approval. Existing approvals do not carry over.

**Check.** `node scripts/check-design-framework.mjs` refuses a new scan, a wrapped scan or an unlisted photograph under `web/assets`. It does not see pictures stored elsewhere, and it cannot tell whether a drawing is correct; a person compares it with the book.

Any scope exception must be explained to John for a decision. This document records the authoring requirement; it does not claim that existing images were audited, that media infrastructure is complete, or that any question or curriculum release has been published.
