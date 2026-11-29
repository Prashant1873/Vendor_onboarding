# Roadmap: PS-2 Vendor Onboarding

## Overview

Deliver one live TypeScript workflow for synthetic domestic Indian suppliers. Build the authorised workspace, add evidence processing, establish deterministic decisions, and connect the correction loop and procurement dashboard. Complete the product UI, profile and optimise the full workflow, then deploy and evaluate the demo.

## Phases

- [x] **Phase 1: Foundation and access** - Provide the TypeScript app shell and a role-scoped demo workspace for vendors and procurement. (completed 2026-11-26)
- [x] **Phase 2: Intake and document processing** - Let a vendor submit versioned Indian supplier evidence and inspect the values extracted from each document. (completed 2026-11-26)
- [x] **Phase 3: Validation and decisions** - Turn the evidence and synthetic verification results into a deterministic status with traceable reasons. (completed 2026-11-26)
- [x] **Phase 4: Follow-up and dashboard** - Give vendors a self-service correction loop and give procurement a read-only view of decisions, evidence, and run history. (completed 2026-11-29)
- [x] **Phase 04.1: Product UI and accessibility** - Build an immersive welcome and a guided, text-light vendor journey, then give procurement a focused path from case list to decision and evidence. (completed 2026-11-26)
- [x] **Phase 04.2: System design and performance** - Profile the complete workflow and reduce measured latency with scoped caching, bounded concurrency, and targeted I/O improvements. (completed 2026-11-27)
- [x] **Phase 5: Deployment and evaluation** - Publish an evaluator-ready demo and verify the workflow against the documented release checks. (completed 2026-11-29)

## Phase Details

### Phase 1: Foundation and access

**Goal:** Provide the TypeScript app shell and a role-scoped demo workspace for vendors and procurement.
**Mode:** mvp
**Depends on:** Nothing (first phase)
**Requirements:** BASE-01, AUTH-01, AUTH-02, UI-01
**Success Criteria** (what must be TRUE):

1. An evaluator can open either dark-mode workspace with a shared browser guest identity (D-01).
2. A browser guest can reopen its own cases. A different guest cannot read those cases, runs or files.
3. Core controls render with the specified typography, colours, and visible keyboard focus at desktop and mobile widths.

**Plans:** 5/5 verified, including the Linux image smoke check on Cloud Build.
**Wave 1**
- [x] 01-01-PLAN.md

**Wave 2**
- [x] 01-02-PLAN.md

**Wave 3**
- [x] 01-03-PLAN.md

**Wave 4**
- [x] 01-04-PLAN.md

**Wave 5**
- [x] 01-05-PLAN.md

### Phase 2: Intake and document processing

**Goal:** Let a vendor submit versioned Indian supplier evidence and inspect the values extracted from each document.
**Mode:** mvp
**Depends on:** Phase 1
**Requirements:** INTAKE-01, INTAKE-02, INTAKE-03, DOC-01, DOC-02, DOC-03, DOC-04
**Canonical refs:** [Phase 2 context](phases/02-intake-and-document-processing/02-CONTEXT.md), [Phase 2 UI contract](phases/02-intake-and-document-processing/02-UI-SPEC.md), [implementation research](phases/02-intake-and-document-processing/02-RESEARCH.md)
**Success Criteria** (what must be TRUE):

1. A company or sole proprietor can upload PDF or image evidence together, review the fields populated from the documents, address specific gaps, and select **Submit for review**.
2. A text-native PDF uses PDF.js text extraction and an ordinary scanned page uses browser OCR, with visible progress and source references.
3. An eligible unreadable scan exercises Document AI and a readable unfamiliar layout exercises a bounded Gemini recovery call.
4. An unsupported extraction remains unresolved, and the run records which tool was used and why.

**Plans:** 7/7 verified.

**Wave 1**
- [x] 02-01-PLAN.md

**Wave 2**
- [x] 02-02-PLAN.md

**Wave 3**
- [x] 02-03-PLAN.md
- [x] 02-04-PLAN.md

**Wave 4**
- [x] 02-05-PLAN.md

**Wave 5**
- [x] 02-06-PLAN.md

**Wave 6**
- [x] 02-07-PLAN.md

### Phase 3: Validation and decisions

**Goal:** Turn the evidence and synthetic verification results into a deterministic status with traceable reasons.
**Mode:** mvp
**Depends on:** Phase 2
**Requirements:** CHECK-01, CHECK-02, DECISION-01, DECISION-02, DECISION-03
**Success Criteria** (what must be TRUE):

1. The complete submission becomes Approved, a correctable or unresolved submission becomes Pending, and the confirmed unrelated beneficiary fixture becomes Rejected.
2. The run distinguishes malformed, mismatched, unavailable, and confirmed-blocking values and identifies the reason and supporting source.
3. Replaying equivalent inputs and rules yields the same status and reasons without invoking Gemini for algorithmic checks.
4. An older revision finishing late remains in history without replacing the newest valid decision or issuing a stale notification.

**Plans:** 3/3 plans complete
**Wave 1**
- [x] 03-01-PLAN.md — Save and display the complete company decision through the existing submission flow.

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03-02-PLAN.md — Apply entity, date, GST, and bank rules and verify the synthetic edge cases.

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 03-03-PLAN.md — Verify revision ordering and the atomic handoff to follow-up.

### Phase 4: Follow-up and dashboard

**Goal:** Give vendors a self-service correction loop and give procurement a read-only view of decisions, evidence, and run history.
**Mode:** mvp
**Depends on:** Phase 3
**Requirements:** VENDOR-01, VENDOR-02, NOTICE-01, NOTICE-02, VIEW-01, VIEW-02, DEMO-01
**Canonical refs:** [Phase 4 context](phases/04-follow-up-and-dashboard/04-CONTEXT.md), [UI design contract](phases/04-follow-up-and-dashboard/04-UI-SPEC.md), [validation strategy](phases/04-follow-up-and-dashboard/04-VALIDATION.md)
**Success Criteria** (what must be TRUE):

1. A non-approved case shows an actionable in-app request and sends an email with the matching reason and authenticated case link.
2. A vendor replaces the incomplete cheque evidence with a bank letter, reruns the case, and can see the original Pending and revised Approved decisions.
3. Procurement can filter cases and inspect the actual run stages, tool calls and durations in the in-app Run Log. Findings link to source evidence and the relevant revision.
4. An evaluator can select fictional files from **Vendor’s Desktop** through **Upload Document**, then use the ordinary vendor workflow to review the populated fields and submit a fresh application.

**Plans:** 4 plans
**Wave 1**
- [x] 04-01-PLAN.md — Vendor’s Desktop, in-app decision and same-case correction

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 04-02-PLAN.md — Persisted run timeline, Run Log and revision-bound evidence

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 04-03-PLAN.md — Read-only procurement dashboard and revision history
- [x] 04-04-PLAN.md — Resend dispatch, retries, and controlled inbox delivery. [Inbox verification](phases/04-follow-up-and-dashboard/04-UAT.md)

### Phase 04.1: Product UI and accessibility (INSERTED)

**Goal:** Build an immersive midnight-blue product experience that guides vendors through one step at a time and helps procurement find the decision and supporting evidence without scanning dense screens.
**Mode:** mvp
**Depends on:** Phase 4
**Requirements:** UI-02, UI-03
**Canonical refs:** [Phase context](phases/04.1-product-ui-and-accessibility/04.1-CONTEXT.md), [UI design contract](phases/04.1-product-ui-and-accessibility/04.1-UI-SPEC.md), [validation strategy](phases/04.1-product-ui-and-accessibility/04.1-VALIDATION.md), [root UI specification](../UI_SPEC.md), [Phase 1 guest and intake decisions](phases/01-foundation-and-access/01-CONTEXT.md), [evaluation plan](../evals.md)
**Success Criteria** (what must be TRUE):

1. The welcome screen pairs the `#050B19` canvas and a short headline with an original Canvas UI document scene, controlled depth and light, and two direct workspace actions. Both actions stay usable with the matching static artwork or display-font fallback.
2. A vendor sees one active step at a time: **Upload documents → Review details → Decision**. The upload step leads with **Upload Document** and **Vendor’s Desktop**. Review opens with exceptions and a compact summary. The vendor explicitly selects **Submit for review** once and is taken to real processing and then the saved outcome. Back, reload, and recoverable errors preserve available draft state.
3. A non-approved decision leads with its reason and one next action. The missing-holder correction opens the affected cheque directly, then reveals review and **Resubmit**. The previous decision keeps its revision label while the new revision runs. Procurement moves from a compact filterable list to a decision summary, then opens findings, evidence, Run Log, or history on demand.
4. The screens render the chosen Watermelon UI modules, the Canvas UI scene, and a Magic UI Animated List driven by persisted events. The full Run Log uses those same events. Source actions open the exact evidence page and revision. At 1100 px and wider, opened evidence and findings can appear side by side. Narrow layouts use accessible tabs.
5. Validate the end-to-end sequence and copy hierarchy at 390 px, 768 px, and 1440 px and at 200% zoom. Check keyboard and focus, reduced motion and static fallback, re-entry, and next actions in loading, empty, and error states. Compare desktop and mobile screenshots with the design contract.

**Plans:** 4/4 plans complete. The redesign uses the Phase 4 workflows and fixtures.
**Wave 1**
- [x] 04.1-01-PLAN.md — Visual system, immersive welcome and shared workspace entry

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 04.1-02-PLAN.md — Guided vendor upload, review and targeted correction

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 04.1-03-PLAN.md — Decision-first run and procurement views with on-demand detail

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 04.1-04-PLAN.md — Integrated workflow, accessibility and visual verification

### Phase 04.2: System design and performance (INSERTED)

**Goal:** Reduce measured latency across intake, recovery, decisions, and procurement using scoped caching, bounded concurrency, and targeted changes to the existing system.
**Mode:** mvp
**Depends on:** Phase 04.1
**Requirements:** PERF-01, PERF-02, PERF-03
**Canonical refs:** [Phase 04.2 context](phases/04.2-system-design-and-performance/04.2-CONTEXT.md), [response and tool timing](../evals.md#response-and-tool-timing)
**Success Criteria** (what must be TRUE):

1. Before-and-after traces show p50, p95, and sample counts for first usable decisions on native PDF, browser OCR, and recovery, plus submission acknowledgement and procurement freshness. Report cold starts separately and compare with the existing timing targets.
2. The implementation reuses eligible work with verified scope and invalidation, and overlaps independent stages within explicit concurrency limits. Measurements show a material improvement on a bottleneck identified in the baseline, with any trade-offs recorded.
3. Repeat submissions, document replacement, concurrent runs, and out-of-order completion preserve case isolation, exact evidence provenance, deterministic outcomes, recovery budgets, and notification deduplication.

**Plans:** 3/3 plans complete and verified. See the [Phase 04.2 performance handoff](phases/04.2-system-design-and-performance/04.2-VERIFICATION.md).

**Wave 1**
- [x] 04.2-01-PLAN.md — Trace the normal workflow and record the baseline and system design

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 04.2-02-PLAN.md — Verify scoped reuse, bounded concurrency and measured I/O improvements

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 04.2-03-PLAN.md — Run regressions, compare results and hand off to Phase 5

### Phase 5: Deployment and evaluation

**Goal:** Publish an evaluator-ready demo and verify the workflow against the documented release checks.
**Mode:** mvp
**Depends on:** Phase 04.2
**Requirements:** RELEASE-01, EVAL-01, EVAL-02, EVAL-03, EVAL-04, RELEASE-02
**Canonical refs:** [Release research](phases/05-deployment-and-evaluation/05-RESEARCH.md), [validation strategy](phases/05-deployment-and-evaluation/05-VALIDATION.md), [evaluation plan](../evals.md), [Phase 4 inbox UAT](phases/04-follow-up-and-dashboard/04-UAT.md)
**Success Criteria** (what must be TRUE):

1. An evaluator can open the live Cloud Run URL from a fresh browser, launch a sample, and inspect the result from both authorised demo views using the frontend timeline, Run Log, and evidence.
2. Self-created vendor forms or JSON fixtures produce the documented outcomes for the happy path and all case-study edge cases, including OCR fallback and vendor resubmission.
3. The evaluation records latency, tool attempts, Gemini token budgets, and controlled inbox delivery against the proposed targets.
4. The five-minute-or-shorter recording makes the live run status, decision, and reason clear for the happy path and a meaningful edge case. The live URL and recording link are ready for submission.

**Plans:** 3/3 verified. The Cloud Run demo, hosted evaluation, controlled inbox receipts, and 94-second recording are available in the [release handoff](phases/05-deployment-and-evaluation/05-SUBMISSION.md).
**Wave 1**
- [x] 05-01-PLAN.md — Deploy the GitHub-backed candidate and verify both demo views

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 05-02-PLAN.md — Evaluate live fixtures, recovery, Gemini usage and latency

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 05-03-PLAN.md — Verify controlled email and prepare the demo URL and recording

## Progress

| Phase | Plans Complete | Status | Completed |
| --- | --- | --- | --- |
| 1. Foundation and access | 5/5 | Complete    | 2026-11-26 |
| 2. Intake and document processing | 7/7 | Complete    | 2026-11-26 |
| 3. Validation and decisions | 3/3 | Complete    | 2026-11-26 |
| 4. Follow-up and dashboard | 4/4 | Complete, with controlled inbox receipt | 2026-11-29 |
| 04.1. Product UI and accessibility | 4/4 | Complete    | 2026-11-26 |
| 04.2. System design and performance | 3/3 | Complete    | 2026-11-27 |
| 5. Deployment and evaluation | 3/3 | Complete | 2026-11-29 |

[Requirement traceability](REQUIREMENTS.md#traceability) · [Evaluation plan](../evals.md)
