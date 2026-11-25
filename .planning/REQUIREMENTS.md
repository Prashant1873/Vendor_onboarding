# Requirements: PS-2 Vendor Onboarding

**Defined:** 2026-11-25  
**Core Value:** A vendor can submit evidence and get a correct, explainable onboarding decision and a clear next action without a staff approval step.

[Project brief](PROJECT.md) · [Domain rules](../Problem_statement.md) · [Implementation architecture](../PROJECT.md) · [UI specification](../UI_SPEC.md) · [Evaluation plan](../evals.md)

## v1 Requirements

### Foundation

- [ ] **BASE-01**: Serve the vendor and procurement views from one Next.js TypeScript application that can run locally and on Cloud Run.
- [x] **AUTH-01**: Open both workspaces with the same browser-local Firebase anonymous guest identity, as agreed in Phase 1 decision D-01.
- [x] **AUTH-02**: Enforce case ownership or workspace role on backend case, run, and file access.
- [x] **UI-01**: Apply the dark-first navy, white, and hot-pink theme, the specified type treatments, and shared Watermelon UI primitives across the application shell.

### Intake and evidence

- [ ] **INTAKE-01**: Accept profile, tax, and bank details for domestic Indian companies and sole proprietors, and present the applicable PAN, entity, GST, and bank evidence requirements.
- [ ] **INTAKE-02**: Accept PDF and supported image evidence through case-scoped uploads into private Cloud Storage.
- [ ] **INTAKE-03**: Persist an immutable revision with the submitted values and exact document references needed to reconstruct each run.

### Document processing

- [ ] **DOC-01**: Read embedded text with PDF.js and use Tesseract.js in a browser worker on scanned pages and image uploads.
- [ ] **DOC-02**: Retry eligible unreadable evidence with Google Document AI and record the page, trigger, outcome, and attempt duration.
- [ ] **DOC-03**: Use bounded Vertex AI Gemini recovery for unfamiliar readable document layouts and require a supported page excerpt for any candidate field.
- [ ] **DOC-04**: Validate recovery tool requests against the active revision, enforce attempt and token limits, and keep unsupported candidates unresolved.

### Validation and decisions

- [ ] **CHECK-01**: Apply entity- and engagement-specific completeness, identifier, date, consistency, and verification checks in deterministic TypeScript.
- [ ] **CHECK-02**: Compare submitted values, extracted evidence, and labelled synthetic registry or bank reference records as distinct sources.
- [ ] **DECISION-01**: Assign Approved, Pending, or Rejected server-side from explicit rules, with Pending for unresolved compulsory checks and Rejected only when a defined blocker is confirmed.
- [ ] **DECISION-02**: Persist the decision, rule version, and individual findings with reasons and source references in Firestore.
- [ ] **DECISION-03**: Finalise the current revision and its notification record atomically and prevent an older result from superseding it.

### Follow-up and dashboard

- [ ] **VENDOR-01**: Show the vendor the current decision, specific reason, and evidence or correction needed.
- [ ] **VENDOR-02**: Let the vendor replace evidence or correct data and resubmit as a new revision while preserving prior results.
- [ ] **NOTICE-01**: Publish an in-app notice and a Resend email for each applicable non-approved decision, using the saved reason and an authenticated case link.
- [ ] **NOTICE-02**: Track provider acceptance and failures separately from inbox delivery, preserve the in-app notice on email failure, and deduplicate retries.
- [ ] **VIEW-01**: Show a live timeline and in-app Run Log from the same persisted run events, with timestamps, tool calls and skips, durations, outcomes, and authorised links to findings and evidence.
- [ ] **VIEW-02**: Provide a read-only procurement case list with search, status filters, evidence comparison, and complete revision history.
- [ ] **UI-02**: Use the specified responsive evidence layout, UI components, and accessible motion, with a static welcome illustration fallback.
- [ ] **DEMO-01**: Let the evaluator select and inspect a self-created vendor fixture and matching evidence in the vendor portal, then launch a fresh case through the regular workflow.

### Deployment and evaluation

- [ ] **RELEASE-01**: Deploy the GitHub-backed application to Cloud Run through Cloud Build and verify access to both demo views from a fresh session.
- [ ] **EVAL-01**: Verify the happy path, four case-study edge cases, tool recovery, cross-case isolation, revision ordering, and exact evidence and decisions against the synthetic fixture manifest. Verify that the evaluator can start a fixture and trace its decision through the frontend timeline, Run Log, and evidence.
- [ ] **EVAL-02**: Record end-to-end response and per-tool timings, warm and cold runs, retries, and observed results against the evaluation budgets.
- [ ] **EVAL-03**: Demonstrate zero Gemini calls on deterministic paths and bounded Gemini calls and tokens on the designated recovery fixture.
- [ ] **EVAL-04**: Verify controlled inbox delivery, recipient, case link, reason, next action, masking, failure handling, and deduplication.
- [ ] **RELEASE-02**: Prepare the live demo URL and a recording of at most five minutes in which the evaluator can see the run status, decision, and reason for the happy path and at least one edge case.

## v2 Requirements

- Extend extraction and validation to additional entity types and conditional evidence beyond the initial company and proprietor fixtures.
- Integrate authorised registry or bank providers after access and intended production use have been established.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Other Zamp problem statements, live vendor records, or payment execution | The milestone is a synthetic PS-2 vendor onboarding demo. |
| Manual staff approval or status override | The software assigns the case decision. Procurement inspects the outcome. |
| Public onboarding with real PAN or bank evidence | The case-study run uses fictional suppliers and controlled demo accounts. |

## Traceability

| Requirement | Phase | Status |
| --- | --- | --- |
| BASE-01 | Phase 1 | Standalone verified, Docker smoke pending |
| AUTH-01 | Phase 1 | Verified |
| AUTH-02 | Phase 1 | Verified |
| UI-01 | Phase 1 | Verified |
| INTAKE-01 | Phase 2 | Pending |
| INTAKE-02 | Phase 2 | Pending |
| INTAKE-03 | Phase 2 | Pending |
| DOC-01 | Phase 2 | Pending |
| DOC-02 | Phase 2 | Pending |
| DOC-03 | Phase 2 | Pending |
| DOC-04 | Phase 2 | Pending |
| CHECK-01 | Phase 3 | Pending |
| CHECK-02 | Phase 3 | Pending |
| DECISION-01 | Phase 3 | Pending |
| DECISION-02 | Phase 3 | Pending |
| DECISION-03 | Phase 3 | Pending |
| VENDOR-01 | Phase 4 | Pending |
| VENDOR-02 | Phase 4 | Pending |
| NOTICE-01 | Phase 4 | Pending |
| NOTICE-02 | Phase 4 | Pending |
| VIEW-01 | Phase 4 | Pending |
| VIEW-02 | Phase 4 | Pending |
| UI-02 | Phase 4 | Pending |
| DEMO-01 | Phase 4 | Pending |
| RELEASE-01 | Phase 5 | Pending |
| EVAL-01 | Phase 5 | Pending |
| EVAL-02 | Phase 5 | Pending |
| EVAL-03 | Phase 5 | Pending |
| EVAL-04 | Phase 5 | Pending |
| RELEASE-02 | Phase 5 | Pending |

**Coverage:** 30 v1 requirements, 30 mapped, 0 unmapped.

---

*Requirements defined 2026-11-25 for the initial PS-2 milestone.*
