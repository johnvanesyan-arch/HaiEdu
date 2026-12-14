# HaiEdu web app

This directory contains the browser source for learners, teachers, content reviewers and administrators. The build compiles Armenian interface text and creates versioned JavaScript and CSS files.

## Build and test locally

Run these commands from the repository root with Node.js 22 and npm. The last command runs one isolated browser suite.

```sh
npm ci
npm run build:web
npx playwright install chromium
node --test tests/browser/built-web.browser.test.mjs
```

The build checks the source against the committed asset archive and writes the compiled site to `dist-web/`. Vercel runs `scripts/stamp-release.mjs` to add the release identifier before publishing that directory.

**A local build still connects to the configured Supabase project.** For sign-in and classroom testing, follow `docs/qa/local-staging-20261115.md` in the repository. Keep privileged credentials out of the browser.

## Changing browser files

- Edit the source in `web/`. The build regenerates `dist-web/`.
- If you change modules bundled into teacher pages, run `npm run build:teacher`. For the browser SDK, use `npm run build:browser-sdk`.
- Run `npm run build:web-assets` to update the tracked manifest and add new assets. Keep previous files in `web-build/` so existing tabs can still load them.
- Run `npm run check:teacher-bundle`, `npm run check:web-assets` and `node scripts/check-browser-qa-triggers.mjs`. The archive check compares against the parent commit, so a shallow checkout needs at least two commits. See `AGENTS.md` for the complete pre-release checks.

## Learning sessions

Use `start-learning-session` and `get-session-item` to fetch work. Send the served item identity and the learner's response to `submit-answer` or `submit-mastery-answer`. The server handles grading. See the authentication and workflow section of `docs/api-contract.md` for request fields and session rules.
