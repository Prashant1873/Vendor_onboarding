---
phase: 03-validation-and-decisions
plan: "03"
provides: [historical-decisions, atomic-publication, scoped-notice-contract]
requirements-completed: [DECISION-02, DECISION-03]
---

# 03-03 execution summary

An evidence-ready older run can save its decision for history. Only the current revision and run can change the case decision pointer or create a notice. An unfinished, superseded run cannot start recovery. The old and new decisions remain separately readable through their owned run endpoints.

The Firestore emulator tests finalized the new Approved revision first, then the older Pending revision. The current case pointer stayed unchanged and the older run created no notice. Five concurrent requests for a current Pending run created one notice and one decision. A fixture collision at the notice ID rolled back publication and the same request then succeeded. Foreign and wrong-parent requests returned 404. Implementation `eafb29b`.

All 43 foundation tests and three runtime contract tests passed. Type checking, linting, and the production build passed. [Phase verification](03-VERIFICATION.md)

## Phase 4 handoff

Read the decision from `cases/{caseId}/runs/{runId}`. The case points to the published result through `currentDecision`. An eligible Pending or Rejected outcome creates `cases/{caseId}/notices/{runId}` in the same transaction. The notice supplies `caseId`, `revisionId`, `runId`, `status`, `reasonCode`, `reason`, `action`, a stable `idempotencyKey`, and the initial `queued` state. A sender checks the case’s current revision and run before dispatch. The decision and notice share their commit time.
