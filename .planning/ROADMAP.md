# Roadmap: PS-2 Vendor Onboarding

## Overview

Deliver one live TypeScript workflow for synthetic domestic Indian suppliers. Build the authorised workspace, add evidence processing, establish deterministic decisions, connect the vendor correction loop and procurement dashboard, then deploy and evaluate the demo.

## Phases

- [ ] **Phase 1: Foundation and access** - Provide the TypeScript app shell and a role-scoped demo workspace for vendors and procurement.
- [ ] **Phase 2: Intake and document processing** - Let a vendor submit versioned Indian supplier evidence and inspect the values extracted from each document.
- [ ] **Phase 3: Validation and decisions** - Turn the evidence and synthetic verification results into a deterministic status with traceable reasons.
- [ ] **Phase 4: Follow-up and dashboard** - Give vendors a self-service correction loop and give procurement a read-only view of decisions, evidence, and run history.
- [ ] **Phase 5: Deployment and evaluation** - Publish an evaluator-ready demo and verify the workflow against the documented release checks.

## Phase Details

### Phase 1: Foundation and access

**Goal:** Provide the TypeScript app shell and a role-scoped demo workspace for vendors and procurement.
**Mode:** mvp
**Depends on:** Nothing (first phase)
**Requirements:** BASE-01, AUTH-01, AUTH-02, UI-01
**Success Criteria** (what must be TRUE):

1. An evaluator can sign in as a vendor or as procurement and land in the appropriate dark-mode workspace.
2. A vendor account can access its own demo cases while a different vendor receives no access to those cases or their files.
3. Core controls render with the specified typography, colours, and visible keyboard focus at desktop and mobile widths.

**Plans:** 0/5 plans executed
**Wave 1**
- [ ] 01-01-PLAN.md

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 01-02-PLAN.md

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 01-03-PLAN.md

**Wave 4** *(blocked on Wave 3 completion)*
- [ ] 01-04-PLAN.md

**Wave 5** *(blocked on Wave 4 completion)*
- [ ] 01-05-PLAN.md

### Phase 2: Intake and document processing

**Goal:** Let a vendor submit versioned Indian supplier evidence and inspect the values extracted from each document.
**Mode:** mvp
**Depends on:** Phase 1
**Requirements:** INTAKE-01, INTAKE-02, INTAKE-03, DOC-01, DOC-02, DOC-03, DOC-04
**Success Criteria** (what must be TRUE):

1. A company or sole proprietor can submit the relevant business, tax, and bank information with the requested PDF or image evidence.
2. A text-native PDF uses PDF.js text extraction and an ordinary scanned page uses browser OCR, with visible progress and source references.
3. An eligible unreadable scan exercises Document AI and a readable unfamiliar layout exercises a bounded Gemini recovery call.
4. An unsupported extraction remains unresolved, and the run records which tool was used and why.

**Plans:** TBD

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

**Plans:** TBD

### Phase 4: Follow-up and dashboard

**Goal:** Give vendors a self-service correction loop and give procurement a read-only view of decisions, evidence, and run history.
**Mode:** mvp
**Depends on:** Phase 3
**Requirements:** VENDOR-01, VENDOR-02, NOTICE-01, NOTICE-02, VIEW-01, VIEW-02, UI-02, DEMO-01
**Success Criteria** (what must be TRUE):

1. A non-approved case shows an actionable in-app request and sends an email with the matching reason and authenticated case link.
2. A vendor replaces the incomplete cheque evidence with a bank letter, reruns the case, and can see the original Pending and revised Approved decisions.
3. Procurement can filter cases and inspect the actual run stages, tool calls and durations in the in-app Run Log. Findings link to source evidence and the relevant revision.
4. The workflow remains usable on a narrow screen, with keyboard navigation and with reduced motion enabled.
5. An evaluator can load a synthetic case and matching documents from Demo Cases, inspect the inputs, and start a fresh run from the vendor portal.

**Plans:** TBD

### Phase 5: Deployment and evaluation

**Goal:** Publish an evaluator-ready demo and verify the workflow against the documented release checks.
**Mode:** mvp
**Depends on:** Phase 4
**Requirements:** RELEASE-01, EVAL-01, EVAL-02, EVAL-03, EVAL-04, RELEASE-02
**Success Criteria** (what must be TRUE):

1. An evaluator can open the live Cloud Run URL from a fresh browser, launch a sample, and inspect the result from both authorised demo views using the frontend timeline, Run Log, and evidence.
2. Self-created vendor forms or JSON fixtures produce the documented outcomes for the happy path and all case-study edge cases, including OCR fallback and vendor resubmission.
3. The evaluation records latency, tool attempts, Gemini token budgets, and controlled inbox delivery against the proposed targets.
4. The five-minute-or-shorter recording makes the live run status, decision, and reason clear for the happy path and a meaningful edge case. The live URL and recording link are ready for submission.

**Plans:** TBD

## Progress

| Phase | Plans Complete | Status | Completed |
| --- | --- | --- | --- |
| 1. Foundation and access | 0/5 | Planned     | - |
| 2. Intake and document processing | 0/TBD | Not started | - |
| 3. Validation and decisions | 0/TBD | Not started | - |
| 4. Follow-up and dashboard | 0/TBD | Not started | - |
| 5. Deployment and evaluation | 0/TBD | Not started | - |

[Requirement traceability](REQUIREMENTS.md#traceability) · [Evaluation plan](../evals.md)
