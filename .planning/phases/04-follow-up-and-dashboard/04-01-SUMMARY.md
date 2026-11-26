---
phase: 04-follow-up-and-dashboard
plan: "01"
provides: [same-case-correction, vendor-revision-history, demo-replacement-evidence]
requirements-completed: [VENDOR-01, VENDOR-02, DEMO-01]
---

# 04-01 execution summary

The correction draft is separate from the published decision and is keyed to the current run and revision. It starts with the prior edits and exact file selections. Replacement preserves the old object and switches the draft selection on successful finalization. The same submit endpoint creates the revised snapshot and run and retains idempotent submission receipts.

The owned case response exposes `runId`, `revisionId`, `currentDecision`, `history`, and an active `correctionId` when available. `IntakeRun` shows the saved notice reason and action for the non-approved run. The Vendor 3 correction chooser supplies the companion bank letter with the original account and IFSC.

Type checking, lint, and the focused emulator-backed browser correction test passed. The Playwright walkthrough observed Pending, corrected the case through the ordinary workflow, and verified Approved and the previous Pending evidence after resubmission. The full regression run and the added invalid and stale replacement assertions are included in phase verification. Implementation `70f7474`.
