# Platform-wide question illustration requirement

Approved by John: 2026-10-05. Applies to question authoring and finalization across every subject, grade, chapter and curriculum release, including Diagnostic, Practice, Chapter Review and Mastery Check. The central question bank follows the same requirement wherever schools, teachers or classrooms use it.

Include relevant illustrations from the applicable source textbook wherever they support the question's task. Preserve scientific meaning and necessary labels; record the textbook edition, page and figure. Include the image in the governed question/version review rather than publishing an unreviewed attachment separately.

Content QA must check desktop/mobile readability, appropriate Armenian alternative text and whether the crop, labels or captions reveal the answer. Protected diagnostic/mastery content must also retain its exposure and separation rules when a textbook stimulus is reused. An illustration is required when it materially supports or is necessary to interpret the task; a purely verbal question need not receive an unrelated picture.

## Native pictures — John's rule of 2 January 2027

Every picture taken from a book is made native before it is used on the platform. This covers every subject and every place a picture appears: questions, hints, worked examples, guides and pages. It replaces the earlier practice of publishing exact crops. Opening a whole book or PDF as reading material is not affected.

**Native means redrawn for HaiEdu from the same facts.** A crop, a cleaned-up scan, a recoloured scan or a scan inside an SVG file is not native.

| A native picture | Detail |
| --- | --- |
| Keeps the facts | Every value, scale, direction, proportion, label and relation the task needs is the same and is compared with the book |
| Leaves out the rest | No book background, caption, figure number, page text or decoration. Nothing that gives the answer away |
| Is its own drawing | Drawn from the facts, not traced over the scan |
| Looks like HaiEdu | White background, the framework's font, line and figure colours. Colour is never the only difference between two things |
| Is readable on a phone | SVG with a `viewBox`; labels at least 16 in a drawing 360 wide, which is 14 px on a 320 px screen |
| Uses our words | Armenian terms from the approved textbook and the same letters and units as the question. English content keeps English labels |
| Has a description | Armenian alternative text that says what is needed to answer, without giving the answer |
| Records its source | Book, edition, page and figure, in the file and in the question record |

`scripts/native_figure.py` has the drawing helpers and three worked examples; the [visual guide](design/framework/index.html) shows them beside the book versions. Labels are saved as outlines because a question shows its picture as a separate file, which cannot use the page's font.

**When redrawing would be wrong.** A photograph that is itself the evidence, such as the microscope picture of atoms (figure 29), must not be replaced by a drawing that looks like a photograph. Use a photograph we have the right to use, or change the task. Such a case is an exception and needs John's decision.

**Rights.** Redrawing does not by itself settle the rights to a picture. Facts and a plain diagram of them are different from an artist's particular drawing, which is why tracing is not allowed. This is a working rule, not legal advice.

**Existing pictures.** On 2 January 2027 the repository held 46 files cropped or copied from *Ֆիզիկա 7*, including older versions. They stay in place because saved question versions refer to them. A replacement changes what the pupil sees, so each one is a new question version with the usual comparison, checks and fresh approval. Existing approvals do not carry over.

**Check.** `node scripts/check-design-framework.mjs` refuses a new photo, scan or wrapped scan under `web/assets`. It does not see pictures stored elsewhere, and it cannot tell whether a drawing is correct; a person compares it with the book.

Any scope exception must be explained to John for a decision. This document records the authoring requirement; it does not claim that existing images were audited, that media infrastructure is complete, or that any question or curriculum release has been published.
