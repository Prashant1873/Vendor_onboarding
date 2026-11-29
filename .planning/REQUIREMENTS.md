# Requirements: PS-2 Vendor Onboarding

**Defined:** 2026-11-25  
**Core Value:** A vendor can submit evidence and get a correct, explainable onboarding decision and a clear next action without a staff approval step.

[Project brief](PROJECT.md) · [Domain rules](../Problem_statement.md) · [Implementation architecture](../PROJECT.md) · [UI specification](../UI_SPEC.md) · [Evaluation plan](../evals.md)

## v1 Requirements

### Foundation

- [x] **BASE-01**: Serve the vendor and procurement views from one Next.js TypeScript application that can run locally and on Cloud Run.
- [x] **AUTH-01**: Open both workspaces with the same browser-local Firebase anonymous guest identity, as agreed in Phase 1 decision D-01.
- [x] **AUTH-02**: Enforce case ownership or workspace role on backend case, run, and file access.
- [x] **UI-01**: Apply the dark-first navy, white, and hot-pink theme, the specified type treatments, and shared Watermelon UI primitives across the application shell.

### Intake and evidence

- [x] **INTAKE-01**: Accept profile, tax, and bank details for domestic Indian companies and sole proprietors, and present the applicable PAN, entity, GST, and bank evidence requirements.
- [x] **INTAKE-02**: Accept PDF and supported image evidence through case-scoped uploads into private Cloud Storage.
- [x] **INTAKE-03**: Persist an immutable revision with the submitted values and exact document references needed to reconstruct each run.

### Document processing

- [x] **DOC-01**: Read embedded text with PDF.js and use Tesseract.js in a browser worker on scanned pages and image uploads.
- [x] **DOC-02**: Retry eligible unreadable evidence with Google Document AI and record the page, trigger, outcome, and attempt duration.
- [x] **DOC-03**: Use bounded Vertex AI Gemini recovery for unfamiliar readable document layouts and require a supported page excerpt for any candidate field.
- [x] **DOC-04**: Validate recovery tool requests against the active revision, enforce attempt and token limits, and keep unsupported candidates unresolved.

### Validation and decisions

- [x] **CHECK-01**: Apply entity- and engagement-specific completeness, identifier, date, consistency, and verification checks in deterministic TypeScript.
- [x] **CHECK-02**: Compare submitted values, extracted evidence, and labelled synthetic registry or bank reference records as distinct sources.
- [x] **DECISION-01**: Assign Approved, Pending, or Rejected server-side from explicit rules, with Pending for unresolved compulsory checks and Rejected only when a defined blocker is confirmed.
- [x] **DECISION-02**: Persist the decision, rule version, and individual findings with reasons and source references in Firestore.
- [x] **DECISION-03**: Finalise the current revision and its notification record atomically and prevent an older result from superseding it.

### Follow-up and dashboard

- [x] **VENDOR-01**: Show the vendor the current decision, specific reason, and evidence or correction needed.
- [x] **VENDOR-02**: Let the vendor replace evidence or correct data and resubmit as a new revision while preserving prior results.
- [x] **NOTICE-01**: Publish an in-app notice and a Resend email for each applicable non-approved decision, using the saved reason and an authenticated case link.
- [x] **NOTICE-02**: Track provider acceptance and failures separately from inbox delivery, preserve the in-app notice on email failure, and deduplicate retries.
- [x] **VIEW-01**: Show a live timeline and in-app Run Log from the same persisted run events, with timestamps, tool calls and skips, durations, outcomes, and authorised links to findings and evidence.
- [x] **VIEW-02**: Provide a read-only procurement case list with search, status filters, evidence comparison, and complete revision history.
- [x] **DEMO-01**: Let the evaluator select fictional files from **Vendor’s Desktop** through **Upload Document** and submit a fresh application through the regular vendor workflow.

### Product UI and accessibility

- [x] **UI-02**: Deliver an immersive midnight-blue welcome and cohesive, text-light workspaces. Render the selected Watermelon UI modules, Canvas UI document scene, and Magic UI timeline. Verify visual hierarchy, responsive evidence layout, keyboard focus, reduced motion, and static artwork against the [Phase 04.1 UI design contract](phases/04.1-product-ui-and-accessibility/04.1-UI-SPEC.md).
- [x] **UI-03**: Guide vendors through upload, review, and the saved decision one step at a time. Give each interactive state one primary action and show exceptions, detailed findings, evidence, Run Log, and history on demand. Verify draft re-entry, targeted correction, and procurement’s case-list-to-evidence journey using the existing authorized workflow.

### System design and performance

- [x] **PERF-01**: Profile the completed flows and record comparable before-and-after latency, per-stage timings, cold starts, and resource or provider costs against the evaluation targets.
- [x] **PERF-02**: Improve a measured bottleneck with versioned, authorization-scoped caching, bounded concurrency for independent work, and targeted changes to redundant I/O where the traces justify them.
- [x] **PERF-03**: Verify that cache hits, invalidation, retries, and concurrent work preserve isolation, evidence provenance, deterministic decisions, revision ordering, recovery budgets, and notification idempotency.

### Deployment and evaluation

- [x] **RELEASE-01**: Deploy the GitHub-backed application to Cloud Run through Cloud Build and verify access to both demo views from a fresh session.
- [x] **EVAL-01**: Verify the happy path, four case-study edge cases, tool recovery, cross-case isolation, revision ordering, and exact evidence and decisions against the synthetic fixture manifest. Verify that the evaluator can start a fixture and trace its decision through the frontend timeline, Run Log, and evidence.
- [x] **EVAL-02**: Record end-to-end response and per-tool timings, warm and cold runs, retries, and observed results against the evaluation budgets.
- [x] **EVAL-03**: Demonstrate zero Gemini calls on deterministic paths and bounded Gemini calls and tokens on the designated recovery fixture.
- [x] **EVAL-04**: Verify controlled inbox delivery, recipient, case link, reason, next action, masking, failure handling, and deduplication.
- [x] **RELEASE-02**: Prepare the live demo URL and a recording of at most five minutes in which the evaluator can see the run status, decision, and reason for the happy path and at least one edge case.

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
| BASE-01 | Phase 1 | Verified locally and in a Linux image on Cloud Build |
| AUTH-01 | Phase 1 | Verified |
| AUTH-02 | Phase 1 | Verified |
| UI-01 | Phase 1 | Verified |
| INTAKE-01 | Phase 2 | Complete |
| INTAKE-02 | Phase 2 | Complete |
| INTAKE-03 | Phase 2 | Complete |
| DOC-01 | Phase 2 | Complete |
| DOC-02 | Phase 2 | Complete |
| DOC-03 | Phase 2 | Complete |
| DOC-04 | Phase 2 | Complete |
| CHECK-01 | Phase 3 | Complete |
| CHECK-02 | Phase 3 | Complete |
| DECISION-01 | Phase 3 | Complete |
| DECISION-02 | Phase 3 | Complete |
| DECISION-03 | Phase 3 | Complete |
| VENDOR-01 | Phase 4 | Verified locally |
| VENDOR-02 | Phase 4 | Verified locally |
| NOTICE-01 | Phase 4 | Verified with controlled Resend and Gmail receipts |
| NOTICE-02 | Phase 4 | Verified with injected provider |
| VIEW-01 | Phase 4 | Verified locally |
| VIEW-02 | Phase 4 | Verified locally |
| DEMO-01 | Phase 4 | Verified locally |
| UI-02 | Phase 04.1 | Complete |
| UI-03 | Phase 04.1 | Complete |
| PERF-01 | Phase 04.2 | Verified in the matched 20-sample performance suite |
| PERF-02 | Phase 04.2 | Complete |
| PERF-03 | Phase 04.2 | Verified in foundation and performance regressions |
| RELEASE-01 | Phase 5 | Verified on the promoted Cloud Run revision |
| EVAL-01 | Phase 5 | Eight hosted cases passed, with access and revision regressions |
| EVAL-02 | Phase 5 | Verified with 21 hosted timings and separate startup and provider spans |
| EVAL-03 | Phase 5 | Verified zero Gemini on deterministic paths and bounded grounded recovery |
| EVAL-04 | Phase 5 | Verified with three controlled Gmail receipts |
| RELEASE-02 | Phase 5 | Live evaluator URL and 94-second recording delivered |

**Coverage:** 34 v1 requirements, 34 mapped, 0 unmapped.

---

*Requirements defined 2026-11-25 for the initial PS-2 milestone.*
