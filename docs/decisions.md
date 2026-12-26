# Architecture Decision Log

## ADR-001 — Subject parity
**Decision:** Every subject has equal architectural and product status. Physics is one subject taught and assessed through the platform; it is not the platform default, reference course, reference implementation or privileged path.

**Consequences:**
- shared product language and architecture remain subject-neutral;
- implementation sequence and differences in current content coverage create no subject precedence;
- each subject uses the same identity, tenancy, authorization, curriculum-release, session, provenance, navigation and analytics contracts;
- subject-specific behavior remains inside explicit, versioned extensions.

## ADR-002 — Subject-neutral core and subject-aware extensions
**Decision:** The whole platform core remains subject-neutral. Subject-specific behavior is implemented through explicit, versioned configuration or extension points so Mathematics, Armenian Language, English, Biology, Chemistry and later subjects can be added without redesigning shared identity, tenancy, enrollment, curriculum versioning, sessions, provenance, authorization, navigation or analytics.

**Consequences:**
- shared schemas, services, APIs and UI shells derive subject, grade, scope, counts, labels and capabilities from governed data;
- response formats, content models, renderers, scoring strategies, mastery policies and subject terminology may vary only behind declared extension contracts;
- a subject extension cannot weaken tenant isolation, authorization, evidence provenance or curriculum-release binding;
- every existing subject-specific implementation is an extension or migration concern, not a platform default;
- exceptions require an explicit architecture decision with scope, owner, migration plan and expiry/review condition.

The normative acceptance standard is `docs/subject-neutral-core.md`.

## ADR-003 — Deterministic core
**Decision:** Routine grading, mastery, prerequisite checks, and recommendations do not require generative AI.

## ADR-004 — Supabase backend
**Decision:** Initial backend target is Supabase: PostgreSQL, Auth, RLS, and Edge Functions.

## ADR-005 — Protect answer keys
**Decision:** Correct answers are stored in a separate protected table and are never exposed to student clients.

## ADR-006 — Curriculum before content scale
**Decision:** No official Grade 7 Physics learning outcomes, textbook sections, or curriculum claims will be invented. Curriculum content is populated only after source mapping.

## ADR-007 — Mastery v0.1 is provisional
**Decision:** Use a transparent Beta-evidence update model for the MVP. Validate and revise after pilot data rather than claiming psychometric validity prematurely.

## ADR-008 — Unit-bound learning guidance and mastery verification
**Decision:** Diagnostics are unit-bound learning-guidance assessments; mastery checks are unit-bound verification assessments; practice is skill-bound inside a unit; course progress aggregates unit evidence. A future cumulative/final course assessment must be a separate explicit assessment type.

**Consequences:**
- every diagnostic and mastery-check session must resolve to a `unit_code`;
- a diagnostic does not pass/fail and does not verify the course;
- a mastery check verifies one unit, not the whole course;
- unit skill counts are variable and must not be globally hardcoded to 10;
- the current PHY7-U01 10-skill / 20-item blueprint is a Unit I configuration, not a platform-wide rule.

## ADR-009 — Question types in sent practice (exception to ADR-002)
**Decision (John, 26 December 2026):** Practice a teacher sends accepts only multiple-choice and plain-number questions, and that list stays fixed in the shared code. This covers that one feature and is not a precedent. It ends when another question type is wanted for sent practice; the list then moves to a versioned setting. Scope, impact and review condition are in the [delivery record](results-and-sent-practice-20261226.md#recorded-exception-question-types-in-sent-practice).
