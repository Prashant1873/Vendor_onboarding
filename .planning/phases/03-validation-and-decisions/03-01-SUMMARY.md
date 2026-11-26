---
phase: 03-validation-and-decisions
plan: "01"
provides: [owned-run-decision, atomic-publication, visible-evidence-findings]
requirements-completed: [CHECK-01, CHECK-02, DECISION-01, DECISION-02, DECISION-03]
---

# 03-01 execution summary

The vendor submission flow now saves an Approved decision and its supporting findings through the existing recovery endpoint. The vendor and procurement case views read the same result. The recovery endpoint can finalize an evidence-ready run after an interruption, and a repeat request returns the original result without starting another recovery call or creating another notice.

The browser test first failed at the missing Approved result (`f2dd208`). After implementation (`7bfdd70`), both the complete-company walkthrough and the evidence-ready retry test passed against Firebase emulators. The Approved run had zero provider attempts and zero notices. Earlier runs without a revision preserve their existing read shape.

Document category metadata was added to the parser in this wave to distinguish the evidence supporting each finding. Older stored candidates remain supported through the scoped page reader.
