---
phase: 4
slug: follow-up-and-dashboard
status: validated
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-26
---

# Phase 4 Validation Strategy

Run tests against the existing Firebase Auth, Firestore and Storage emulators through `npm run test:foundation`. Use the existing Playwright harness for UI and API verification. Inject provider results on the server in local mode. `npm run typecheck`, `npm run lint` and `npm run build` cover the production compilation and shared contracts.

| Plan | Requirements | Automated evidence | Manual evidence |
| --- | --- | --- | --- |
| 04-01 | VENDOR-01, VENDOR-02, DEMO-01 | Fresh synthetic case through normal intake, Pending notice, replacement to Approved, field edits, historical versions, replay and wrong guest. | Confirm the 390 px chooser and correction flow has visible focus and return to opener. |
| 04-02 | VIEW-01 | Native PDF and recovery events agree in timeline and Run Log after reload. Old findings retain the proper source file, generation and page. Invalid source bindings are denied. | Inspect live stages and open one historical evidence item through its finding. |
| 04-03 | VIEW-02 | Multiple owned submitted cases, search and status filters, refresh without page reload, complete revision view, and isolated browser. | View the same correction run in both workspaces and compare reason and evidence. |
| 04-04 | NOTICE-01, NOTICE-02 | Pending and Rejected use the saved portal content. Approved and superseded runs send zero. Competing calls and uncertain outcomes reuse one provider key. Failures preserve the portal notice. | With authorized controlled settings, record separate provider acceptance and inbox arrival, verify masking and correct-session link access, and mark missing prerequisites as Not run. |

Record the case, revision and run IDs, commands, pass or fail results, and any unrun checks. The Phase 5 release evaluation covers deployed timing targets and three controlled delivery checks.

The full emulator run passed 47 tests. Two tests failed on their original fixture or locator and passed on targeted reruns with the corrected tests. Two additional focused checks passed for field-only resubmission and the provider HTTP contract. Three Firebase runtime contract checks, type checking, lint and the production build also passed. The controlled inbox check remains pending. [User acceptance test](04-UAT.md)
