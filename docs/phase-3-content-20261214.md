# Phase 3 · Content administrator

14 December 2026 · [Local test](../tests/browser/phase3-content.browser.test.mjs) · [Phase 2 checkpoint](phase-2-platform-repairs-20261214.md)

All seven Chromium cases passed against both source modules and the final [Phase 3 browser build](phase-3-integration-usability-20261214.md) `8c0fb906b747c61c0e4b82c84ada27c7b83d16db9b339b12ff11bf40b44c6e2a`. The browser used a loopback server with external requests blocked. These checks used fictional data and simulated sign-in. No live question, approval or release changed.

## Journeys

| Check | Observed result |
| --- | --- |
| Review queue, four layouts | The reviewer opened the queue from Home and narrowed six questions to three. Tab moved from search to the first question, Shift+Tab returned to search, and Enter opened it. Dismissing the unsaved-changes prompt preserved the edit. A held save disabled navigation and repeated activation produced only one write. QA for the revised version enabled approval. After the decision, Next opened the second original question and Return restored the search with two outstanding questions. Home resumed the review at position two of three in the original list. |
| Delayed response | A simulated sign-out during QA removed the item. The delayed success did not restore the editor or enable approval. |
| Question bank | The [dashboard handler fixture](../tests/fixtures/content-dashboard-endpoint.mjs) supplied 1,105 items across paged reads. At 390 px the reviewer searched for the final item, opened it with Space and returned to the same one-item selection. No write occurred. |
| Revision and review with SQL | At 1280 px the editor sent a revision, technical QA and approval to the [local handler](../tests/fixtures/phase3-endpoint-harness.mjs). A reload showed the new prompt and disabled repeat approval. The [disposable database](../tests/fixtures/phase3-db-harness.mjs) held version 5, one successful QA and one review for that version. The prior subject-matter review state remained intact. Both learner visibility and pilot readiness stayed off. |

The four queue journeys and delayed response use simulated SDK replies. The large bank uses the dashboard code with synthetic database responses. The SQL journey runs the content management handler against in-memory PostgreSQL. Its dashboard handler reads projected fixture rows. Authentication, transport and the review-history panel remain simulated.

## Usability observations

The four review runs used 1280 px with 16 and 32 px root text, 390 px with 16 px text, and 320 px with 32 px text. None of the 22 layout checks found page-wide horizontal overflow. Chromium reported no uncaught page errors. Visual inspection showed narrow action cards at doubled text. The Armenian approval label wraps within the word at 320 px, and the desktop save label also wraps over several lines at double size. Both controls remained readable and usable in Chromium. Include these labels and the long scroll between the action panel and editing fields in a human walkthrough. This exercise did not measure real reviewer speed or screen reader behavior.

## Repeat locally

With dependencies, local Chromium and the reviewed browser build installed, run these commands from the repository root.

```sh
node --test tests/browser/phase3-content.browser.test.mjs
YEAR_COMPILED=1 node --test tests/browser/phase3-content.browser.test.mjs
```

The first command uses source modules. The second serves `dist-web` and checks the page build identifier against `web-build/current.json`. Set `PHASE3_CONTENT_DIR` to a local scratch directory to capture the 22 viewport images.

Affected production QA: none for this test and documentation addition.

Production QA not run (paused by owner).

Owner usability acceptance: not given.
