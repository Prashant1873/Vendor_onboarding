---
phase: "02"
slug: intake-and-document-processing
status: complete
nyquist_compliant: true
wave_0_complete: true
created: "2026-11-26"
---

# Phase 2 validation and source audit

## Scope coverage

| Source | Requirement or decision | Planned evidence | Plan |
| --- | --- | --- | --- |
| Roadmap goal and criteria 1–2 | Vendor submits versioned evidence and inspects extracted values and page progress | Owner browser submits a multi-file application and reopens the saved revision. Real PDF.js and Tesseract run on distinct fixtures. | 02-01 through 02-05 |
| Roadmap criteria 3–4 | Eligible Document AI and grounded Gemini recoveries, with unsupported extraction unresolved | Authorized provider checks and emulator failure cases show target, trigger, provenance, duration and terminal outcome. | 02-06, 02-07 |
| INTAKE-01 | Company and sole proprietor inputs, including conditional evidence | Vendor UI and parser checks cover entity type, GST, trade-name proof, confirmed value and missing holder. | 02-03 |
| INTAKE-02 | Private case-scoped PDF/image uploads | Real emulator tests and signed cloud smoke verify owner, format, size, create-only behavior and generation. | 02-01, 02-02 |
| INTAKE-03 | Immutable submitted inputs | One-case concurrent submit, idempotent replay and storage snapshot checks. | 02-05 |
| DOC-01 | Native and OCR extraction | Real browser exercises PDF pages and images and checks same-origin assets. | 02-01, 02-04 |
| DOC-02 | Document AI retry | Selected 1-indexed page, timeout, unavailable provider and unresolved result. | 02-06 |
| DOC-03 | Vertex Gemini recovery | Grounded unfamiliar field plus wrong page, changed quote, and absent evidence. | 02-07 |
| DOC-04 | Auth, source scope and use limits | Immutable generation binding, owner/run scope, lease and duplicate suppression, unknown token usage and atomic reservations. | 02-06, 02-07 |
| Research | Exact package provenance and same-origin worker assets | Registry checks and installation lockfile diff. Real browser checks worker and runtime packaging. | 02-01, 02-04 |
| Research | Storage/ADC/provider boundaries | Signed upload smoke, scoped ADC app adapters and independent results. | 02-02, 02-06, 02-07 |
| Context D-01 | Existing guest journey and case ownership | Existing Phase 1 tests pass alongside an unrelated guest denial on the new route. | 02-01, 02-02, 02-05 |
| Context D-02 | Document-first intake, three-folder fixture chooser, confirmation and clarification | Mouse, keyboard and native file entry feed one pipeline. Conflicting values and attachment gaps stay visible. | 02-03, 02-05 |
| Context D-03 | Irreplaceable source and distinct correction provenance | Emulator records store generation, original source and corrected value. | 02-02, 02-03, 02-05 |
| Context D-04 | Browser read, eligible OCR, supported model and deterministic bypass | Integration tests and actual provider smoke. | 02-04, 02-06, 02-07 |
| Context D-05 | Root accessible UI and Phase 04.1 ownership | Review chooser, focus, progress and source links against the phase and root contracts. | 02-01, 02-03, 02-05, 02-06 |

## Validation strategy

Reuse `npm run test:foundation` for Chromium against the Auth, Firestore and Storage emulators. The tracer verification is written as part of 02-01. Add regression cases where the existing suite cannot prove the new path. Run `npm run lint`, `npm run typecheck` and `npm run build` for phase verification. Keep output and observed durations in the plan summaries or phase verification report.

The emulator-backed workflow and isolated live provider checks passed. The rendered chooser passed narrow-screen and 200% keyboard interaction checks. [Verification evidence](02-VERIFICATION.md) · [Phase 2 UI contract](02-UI-SPEC.md) · [Phase 1 Linux regression](../01-foundation-and-access/01-VERIFICATION.md)
