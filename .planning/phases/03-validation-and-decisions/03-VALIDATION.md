---
phase: 3
slug: validation-and-decisions
status: validated
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-26
---

# Phase 3 validation and decisions

Use the normal vendor submission path, the existing private run API, and the Firebase emulator suite to verify the saved outcomes. Phase 2 provides the immutable submitted values, original candidates, and scoped recovery attempts. Graphify traced `submitIntake`, `processIntakeRun`, `releaseRecovery`, and `loadIntakeRun` to the vendor run view. The implementation should reuse that path and treat `evidence-ready` as the durable handoff to decision finalization. [Phase 2 verification](../02-intake-and-document-processing/02-VERIFICATION.md) · [Graphify architecture report](../../../graphify-out/GRAPH_REPORT.md)

## Rule matrix

| Check | Demo rule | Verification |
| --- | --- | --- |
| Identity and applicable documents | Require PAN evidence and company incorporation evidence when applicable. Require support for a proprietor’s distinct trade name. Validate identifiers and compare the name and IDs against the appropriate documents and simulated identity reference. A documented legal or trading name relationship can satisfy an exact comparison. | Complete company and supported proprietor pass. A conflicting identity or unsupported alias is Pending. |
| GST applicability and format | Use the declared GST status and intended invoicing GSTIN. For a registered vendor, check the regular GSTIN structure, demo state codes, embedded PAN, and checksum. Validate the exact registration against REG-06 and the labelled synthetic record. An unregistered supplier needs affirmative support from the demo eligibility record. | Structurally valid wrong registration is Pending for applicability. Malformed, inconsistent and unavailable values produce separate findings. An eligible unregistered proprietor can pass. |
| Dates | Evaluate accepted evidence issue dates when present and applicable synthetic effective or end dates against the pinned submission date. Use unambiguous calendar dates. Apply ordering and required-date checks where the demo evidence or reference rule calls for them. A missing required date, ambiguity, future issue date or unresolved validity is Pending. | A valid effective window passes. An ambiguous date, future date and registration outside the applicable period each produce a traceable Pending finding. |
| Bank routing and ownership | Keep the account number as text and preserve leading zeroes. Validate IFSC structure and compare exact routing and account values against accepted proof and the synthetic reference. A masked suffix can support a partial comparison. Beneficiary confirmation requires the full account and IFSC key. | An unnamed cheque with no permitted confirmation is Pending and asks for bank evidence. A confirmed unrelated beneficiary is Rejected only when the explicit demo buyer rule applies and the record establishes no permitted basis. |
| Recovery and missing evidence | Read proven candidates from terminal successful attempts as a separate source. Bind them to the revision, generation and page. Keep original edits and candidates intact. A recovered value can fill an evidence gap while a conflicting value still needs resolution. | Recovery on the correct page can enable Approved. Unresolved compulsory evidence stays Pending with a document-specific action. Routine checks make zero Gemini generation and token-count calls. |
| Decision precedence | A confirmed explicit rejection rule takes precedence. Otherwise an unresolved or failed compulsory check yields Pending, and all applicable compulsory checks passing yields Approved. Link each finding to the relevant source and order findings consistently. | Equivalent cases produce the same status, finding codes, reasons and actions under the same rule, reference and date inputs. |
| Revision ordering | Write the run decision and findings, eligible case pointer, and eligible notice together. The current revision and run IDs must both match for publication or notice creation. Keep a completed older decision on its own run. | Late old completion leaves the newer result current and creates no notice for the old run. Duplicates and failed commits leave consistent state. |

The application covers the fictional company and sole-proprietor engagement described in the project brief. The plan uses the exact declared GSTIN as the invoicing registration, a pinned UTC submission date for effective-date checks, and a stable run-keyed follow-up record. Phase 4 will use that record for the correction and email workflow. [Requirements](../../REQUIREMENTS.md#traceability) · [Demo scope and data rules](../../../PROJECT.md#data-and-decision-rules) · [Problem statement](../../../Problem_statement.md) · [Evaluation fixtures](../../../evals.md#happy-path-and-case-study-edge-cases)

## Test infrastructure

| Check | Command |
| --- | --- |
| Browser and backend integration with Firebase emulators | `npm run test:foundation` |
| TypeScript contract | `npm run typecheck` |
| Static analysis | `npm run lint` |
| Production build | `npm run build` |

Use the existing Playwright suite and Firebase test helpers. Plan 03-01 creates the first failing browser assertion before implementing the happy path. Plans 03-02 and 03-03 extend the suite as each behavior is implemented. Emulator tests can advance the current revision to exercise the Firestore race before the Phase 4 correction interface exists.

## Per-task verification

| Task | Requirements | Automated evidence | Status |
| --- | --- | --- | --- |
| 03-01 Task 1 | CHECK-01, CHECK-02, DECISION-01, DECISION-02, DECISION-03 | Browser-approved result, persisted sources, both existing views, zero attempts and notices | Passed |
| 03-01 Task 2 | DECISION-02, DECISION-03 | Evidence-ready retry, existing read shape, authorization, stable saved result | Passed |
| 03-02 Task 1 | CHECK-01, CHECK-02, DECISION-01, DECISION-02 | Rule categories, entity applicability, provenance and versioned replay | Passed |
| 03-02 Task 2 | CHECK-01, CHECK-02, DECISION-01, DECISION-02 | Independent fixture expectations, recovered and unreadable variants, model-disabled replay, saved Pending and Rejected reasons | Passed |
| 03-03 Task 1 | DECISION-02, DECISION-03 | Real emulator transactions for competing revisions, stale history, retries and access | Passed |
| 03-03 Task 2 | DECISION-02, DECISION-03 | Stable notice identity, scope, masked reason and action, full regression suite and build | Passed |

The final run passed 43 foundation tests and three runtime contract tests. Type checking, linting, and the production build passed. [Verification report](03-VERIFICATION.md)

## Transaction checks

Read the records needed to establish the decision and currentness before transaction writes. Firestore may rerun a transaction callback after contention. Keep callback work repeatable and put email delivery outside the transaction. The emulator tests must observe stored records and pointers after both contenders finish. [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions) · [Transaction isolation](https://firebase.google.com/docs/firestore/transaction-data-contention)
