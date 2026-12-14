# School directory import rehearsal

14 December 2026 UTC · Sprint 26.1–26.2 · Local only

The [adapter](../scripts/national-directory-import.mjs) accepts an institutional manifest with 1–50 links between existing schools and existing regions. It has no transport or credentials. The caller supplies an asynchronous function that sends one national command to the isolated administrator handler, returns its successful data and throws on any unsuccessful response. Only the master administrator may preview or confirm.

Run `node --test tests/national-import.test.mjs` for the [complete working example](../tests/national-import.test.mjs) using fictional records, simulated sign-in and the local Edge and SQL handlers.

## Reviewing a manifest

A caller with an existing local command function and two known IDs can preview a mapping as follows.

```js
import {previewDirectoryImport,confirmDirectoryImport} from './scripts/national-directory-import.mjs';

const manifest = {
  version: 'haiedu-school-regions-v1',
  links: [{schoolId,regionId}]
};
const review = await previewDirectoryImport(call,manifest);
```

Every school may occur once. The input accepts no names, account fields or delegation choices. Preview resolves the institution and region labels for review. It checks up to 40 pages of 25 schools per pass. Missing IDs, repeated schools, unresolved pages and incompatible existing links stop the pass before any link is written.

The master checks each target and keeps the reviewed SHA-256 fingerprint. It covers the version, identifiers and labels in school ID order. Confirming requires an explicit action and the original fingerprint.

```js
const result = await confirmDirectoryImport(call,manifest,{
  confirm: 'linkSchools',
  fingerprint: reviewedFingerprint
});
```

## Resuming after interruption

Each confirmation checks the whole input against the current directory, then submits at most ten pending links individually. A matching link is skipped. A name or target change requires a fresh review. Existing links are immutable. Receipts use deterministic request IDs and ordinary administrator rate limits apply.

A batch can commit partially. If a reply is lost or a concurrent change interrupts the run, preview again and compare the fingerprint. An unchanged fingerprint allows the same confirmation to resume. Continue until `result.complete` is true. The adapter cannot create a school, alter an account or grant a role.

Four local tests passed, including a lost response after the second committed link, a conflict on a later page, replay, changed labels and refusal of a delegated national administrator. No external institution, hosted database or production identity was connected.

Production QA not run (paused by owner).
