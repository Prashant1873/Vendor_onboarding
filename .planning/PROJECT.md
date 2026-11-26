# PS-2 Vendor Onboarding

## What This Is

A case-study web application that takes synthetic Indian vendor submissions and automatically returns **Approved**, **Pending**, or **Rejected** with visible reasoning. Vendors can correct an issue in the portal and receive email links for non-approved outcomes. Procurement can inspect the shared case history, run stages, and evidence behind each decision.

## Core Value

A vendor can submit evidence and get a correct, explainable onboarding decision and a clear next action without a staff approval step.

## Requirements

### Validated

- [x] Open both authorised demo workspaces through a shared browser guest identity. Verify that other guests cannot access the session’s cases, runs, or files.
- [x] Run the shared application locally and verify startup and private-route behaviour in its Linux container image. [Phase 1 verification](phases/01-foundation-and-access/01-VERIFICATION.md)
- [x] Accept synthetic company and proprietor applications with private PDF and image evidence, reviewed values, and immutable revision and run IDs.
- [x] Trace native PDF and browser OCR evidence and verify live Document AI and bounded Gemini recovery against synthetic sources. [Phase 2 verification](phases/02-intake-and-document-processing/02-VERIFICATION.md)
- [x] Save deterministic, source-backed decisions from synthetic reference checks. Preserve historical decisions and queue follow-up only for a current eligible run. [Phase 3 verification](phases/03-validation-and-decisions/03-VERIFICATION.md)

### Active

- [ ] Show real run progress, evidence, history, actionable notices, and vendor resubmission.
- [ ] Let an interviewer launch a synthetic case from the vendor portal and inspect its live timeline, Run Log, and evidence in the frontend.
- [ ] Deploy the demo and verify the scenarios, access, latency, tool and token budgets, and email delivery.

### Out of Scope

- PS-1 invoice processing and PS-3 outreach. The case-study choice is PS-2.
- Staff approval gates or overrides in the demo. The software owns each status decision.
- Live government or bank integrations, real supplier data, and payment execution. Use labelled synthetic records for repeatable evaluation.
- Additional entity types and sector-specific evidence beyond the initial company and sole-proprietor demo scope. The domain catalogue remains available for future coverage.

## Context

This is a greenfield project. The five root Markdown documents are the agreed inputs for the first milestone.

| Source | How GSD uses it |
| --- | --- |
| [Job description](../Job_Description.md) | Role context and emphasis on end-to-end ownership, measurable workflow impact, and clear communication. |
| [Problem statement](../Problem_statement.md) | Indian vendor scope, people and responsibilities, evidence, validation rules, and required decisions. |
| [Project plan](../PROJECT.md) | Architecture, tool boundaries, data lifecycle, notifications, and demo scenarios. |
| [UI specification](../UI_SPEC.md) | Theme, typography, component libraries, responsive screens, motion, and accessibility. |
| [Evaluation plan](../evals.md) | Fixture acceptance criteria, latency, tool-call limits, token budgets, email checks, and release evidence. |

The [candidate guide](../asa-case-study.pdf#page=4) defines PS-2 and asks for a runnable process and a recording of at most five minutes. The [requirements](REQUIREMENTS.md) and [roadmap](ROADMAP.md) translate the agreed inputs into GSD scope and phases.

The FAQ permits self-created vendor submission forms or JSON as test inputs. It accepts a simple dashboard, structured log, or clean console output as long as the interviewer can see the workflow running and understand the results. The guide’s deliverables section asks for a live run view and dashboard. The planned web UI gives the demo that visibility and showcases the product design. [Case-study deliverables, p. 2](../asa-case-study.pdf#page=2) · [Case-study FAQ, p. 7](../asa-case-study.pdf#page=7)

## Interviewer experience

- **Vendor’s Desktop.** Guide the vendor through choosing synthetic evidence, reviewing the details that need attention, and selecting **Submit for review**. Each step has one main action. The happy path and edge cases use the same workflow and the decision comes from the submitted revision.
- **Run Detail.** Show the active milestone during processing and the saved outcome, reason and next action when available. **Run Log** opens the complete persisted trace on demand, including tool, attempt, duration, recovery reason, outcome, and skipped calls. Mask identifiers in the log and link to the authorised source page or excerpt. Distinguish email provider acceptance from observed inbox delivery when available.
- **Revision history.** In the missing-beneficiary case, show the original **Pending** result and correction request. Let the vendor replace the cheque with the sample bank letter and rerun the same case as a new revision. The new decision and its evidence sit alongside the original run. Procurement can inspect both in the read-only dashboard.

Verify the demo from a fresh browser session. The interviewer can open a sample, run it, inspect tool calls, trace a decision to its evidence, and see the result of a correction inside the frontend. [UI surfaces](../UI_SPEC.md#main-screens) · [Evaluation plan](../evals.md#response-and-tool-timing)

## Constraints

- **Architecture** — Use one Next.js TypeScript app on Cloud Run. GitHub and Cloud Build handle deployment. Firestore stores case history, private Cloud Storage holds documents, and Firebase Auth provides identity.
- **Evidence** — Read embedded text with PDF.js and use browser Tesseract.js for scans. Document AI retries eligible unreadable evidence. Vertex AI Gemini can request bounded recovery or propose source-backed field values.
- **Decisions** — TypeScript validates evidence, sets the final status, persists results, and controls notification side effects. Algorithmic cases use zero Gemini calls. The proposed recovery budget is two generation calls and 6,000 total tokens per run.
- **Notifications** — Use an in-app request plus Resend email for applicable non-approved outcomes. Verify actual delivery in a controlled inbox and use authorised case links.
- **UI** — Dark-first navy, white, and hot pink. Watermelon UI for functional primitives, Magic UI for live run events, and Canvas UI for the welcome illustration. Use IBM Plex Mono and Departure Mono, with HORIZON for the hero once the font and embedding rights are confirmed. Follow the specified Apple-inspired motion and reduced-motion alternatives.
- **Demo** — Create synthetic Indian vendor forms or JSON fixtures and matching sample evidence. Clearly identify simulated registry and bank checks. The verification suite covers one happy path and four edge cases. The submitted video shows the real run status and outputs for the happy path and at least one meaningful edge case.

## Key Decisions

| Decision | Rationale | Outcome |
| --- | --- | --- |
| One shared GCP application | Vendor and procurement views need the same durable case history. | Selected |
| Browser-first OCR with Document AI fallback | Routine text stays on the simpler path and hard scans receive a targeted retry. | Selected |
| Bounded Gemini recovery, deterministic outcomes | AI can help interpret unusual evidence while the case decisions remain reproducible. | Selected |
| In-app and email follow-up | Vendors need a clear correction path in the portal and a way back to the case. | Selected |
| Sequential MVP phases with a dedicated UI pass | Each build phase delivers usable functionality. Product UI and accessibility are verified across the complete workflow before deployment and release evaluation. | Selected |
| Guided interaction in Phase 04.1 | Reveal each vendor step in order and keep procurement detail on demand so the next action and saved outcome stay easy to find. | Selected |

## Evolution

At each phase transition, update the active and validated requirements, source decisions, and current focus. At the milestone boundary, reconcile the core value, scope, and evaluation evidence against the deployed product.

---

*Last updated 2026-11-26 after Phase 3 verification.*
