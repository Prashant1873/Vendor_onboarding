# Phase 4 Follow-up and dashboard

**Gathered** 2026-11-26

**Status** Ready for planning

**Source** Phase 4 of `.planning/ROADMAP.md` and the matching requirements in `.planning/REQUIREMENTS.md`, using the GSD PRD express path.

<domain>
## Phase Boundary

Complete the vendor correction and email loop and the read-only procurement workflow on the existing Next.js app. Both views use the same saved revisions, decisions, run events, and evidence. Phase 04.1 owns the full visual and accessibility pass. Phase 04.2 owns profiling and optimization. Phase 5 owns public deployment and the release evaluation.
</domain>

<decisions>
## Implementation Decisions

- **D-01 (VENDOR-01):** Show the current saved business decision, its specific reason, and the next action. Keep the last published decision visible and label its revision while the next run is processing.
- **D-02 (VENDOR-02):** Support evidence replacement and field correction on the existing case. The missing-holder cheque stays visible in the first Pending revision after a matching bank letter makes the second revision Approved. Both runs and their evidence remain readable.
- **D-03 (NOTICE-01):** Use the atomically saved notice for the in-app request and Resend email for eligible current Pending and Rejected decisions. Carry through the same reason and action and an authenticated vendor case link. Use the configured controlled recipient.
- **D-04 (NOTICE-02):** Record acceptance and failures separately from observed inbox delivery. Preserve the portal request on failure and deduplicate retries and competing sends. Verify a real delivery in a controlled inbox during execution when the sender, inbox, and authorization are available. Phase 5 repeats the release delivery checks.
- **D-05 (VIEW-01):** The live timeline and in-app Run Log read the same persisted events and show actual stages, calls and skips, timestamps, durations where measured, and outcomes. Open findings and evidence in the exact revision and page.
- **D-06 (VIEW-02):** Procurement can search and filter the current browser's submitted cases, compare submitted, extracted, and simulated reference results, and see each revision and run in read-only mode.
- **D-07 (DEMO-01):** **Upload Document** opens **Vendor’s Desktop**. Selecting fictional files feeds the same extraction, review, and submit workflow as local evidence and creates a fresh case when starting a new application.
- **D-08 (carry-forward Phase 1 D-01 to D-03):** Vendor and procurement share the browser's Firebase anonymous UID. Case links open in the originating session. A different session sees **This case is unavailable in this browser**. Workspace labels do not create an additional identity or grant access to another session.

### Planner discretion

Choose the correction draft persistence model, run-event representation, polling cadence, and request-time sender retry policy. Preserve the existing immutable revision and generation references and use the Phase 3 handoff fields as the authority for publication.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/ROADMAP.md` — Phase 4 goal, dependencies, and success criteria.
- `.planning/REQUIREMENTS.md` — Phase 4 requirements and evaluation traceability.
- `.planning/PROJECT.md` — Project constraints and demo decisions.
- `.planning/phases/01-foundation-and-access/01-CONTEXT.md` — Guest access and document-first entry decisions.
- `.planning/phases/03-validation-and-decisions/03-03-SUMMARY.md` — Decision pointers and atomic notice handoff.
- `PROJECT.md` — Workflow, history and notification contract.
- `UI_SPEC.md` — Existing product interaction and wording decisions.
- `evals.md` — Missing-holder and unrelated-beneficiary outcomes, provenance, access, timing, and controlled inbox checks.
- `.planning/phases/04.1-product-ui-and-accessibility/04.1-UI-SPEC.md` — Downstream UI design contract.
</canonical_refs>

<code_context>
Graphify connected `CasePage` and `WorkspaceEntry` to `VendorIntake`, `VendorDesktop`, and `guestFetch`, and connected `finalizeIntakeDecision` to the recovery route and decision rules. Source inspection confirmed that `ownDraft` currently accepts only a draft case, `submitIntake` snapshots the entire ready file set, `IntakeRun` reads a single run and its recovery attempts, and the procurement endpoint returns at most one case. Reuse these paths when extending the existing behavior.
</code_context>
