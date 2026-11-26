---
phase: "04"
slug: follow-up-and-dashboard
status: verified
threats_open: 0
register_authored_at_plan_time: true
asvs_level: 1
created: "2026-11-26"
---

# Phase 4 security review

| Threat | Control and evidence |
| --- | --- |
| T-04-01 | The correction requires guest ownership and the current published run and revision. Version and receipt checks reject stale requests or replay the original response. The vendor correction test exercises foreign reads, stale edits, stale uploads, and submission replay. |
| T-04-02 | Replacement finalization changes the draft selection after verifying the new generation. The original object, decision and revision remain readable for the same guest. The browser test compares old file bytes after resubmission. |
| T-04-03 | Preview authorization checks the guest, case, run, revision, file, generation and page before local download or signed delivery. Browser and API tests open the correct page and deny bad bindings. |
| T-04-04 | Browser timings are bounded optional fields. Decision inputs remain unchanged by those timings. Recovery skips are written by the server under the run lease with stable IDs. |
| T-04-05 | The procurement query starts with the authenticated UID and projects summary fields. A second guest sees no rows and cannot open the owned case. |
| T-04-06 | The procurement browser test records only read requests. The dashboard and historical viewer offer no correction, decision or dispatch action. |
| T-04-07 | The Resend message uses the saved masked reason and a server-configured sender, controlled recipient and HTTPS origin. The owned case UI enforces its Firebase identity on open. The live receipt and originating-browser link remain in UAT. |
| T-04-08 | The case/run authority is rechecked when acquiring a send claim. Correction submission respects a valid lease. Retries keep the payload and key fixed and stop inside the provider retention window. Emulator races confirm dispatch exclusion and correction retry. |
| T-04-09 | The notice stores durable provider attempt history. Its authorized browser projection contains the saved action and a provider acceptance or failure label. Actual receipt remains a separate UAT result. |
