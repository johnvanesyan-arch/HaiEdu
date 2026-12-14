# Phase 2 admission rehearsal

14 December 2026 · R3 · Local only

The local run passed all 12 checkpoints. Hiding school beta tools leaves existing admission decisions in force. A replayed approval reports the original decision, even if an operator later cancelled it. Use a new preview and a new request for any replacement approval.

Run `node tests/beta-onboarding.mjs` from the repository root with the project dependencies and cached `postgres:17.6` image. The [rehearsal](../tests/beta-onboarding.mjs) creates two fictional managed schools and a separate legacy school. It runs the existing dashboard discovery and beta handlers with simulated Auth against an isolated PostgreSQL database. No hosted setting changes.

| Stage | Observed behavior |
| --- | --- |
| Before hiding | School A had an approved invitation. School B had an approved one-use code. Neither offer had granted a placement. |
| While hidden | The school administrator’s staff list remained available. The beta tools disappeared and the configuration endpoint returned 503. Replaying the original decisions left both offers pending. The operator cancelled A’s approval during redemption. The student received no placement. B’s approved code still enrolled its intended student exactly once. |
| After restoring | Discovery and configuration returned. Replaying A’s first approval left the cancellation in force. A fresh preview and replacement approval allowed the original invitation to be redeemed once. B’s consumed code stayed used. |

The fixture checked each earlier audit row by ID and SHA-256 throughout the exercise. The final six records represent three approvals, one cancellation and two completed enrollments. Each offer produced one placement and one active enrollment. No approval remained pending. The legacy school continued to use its ordinary enrollment flow.

The [operator procedure](sprint-19-onboarding-20261214.md) used `service_beta_admission_19` for a verified school administrator. The two offers followed the ordinary invitation and join workflows. The fixture knew both offer IDs and read the audit records without editing them. It did not test collecting a production backlog, a live identity provider or a browser tool for operator decisions. Keep hosted activation deferred.
