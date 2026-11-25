---
phase: "01"
slug: foundation-and-access
status: verified
threats_open: 0
register_authored_at_plan_time: true
asvs_level: 1
created: "2026-11-26"
---

# Phase 1 security review

Reviewed the planned controls at the browser-to-API, API-to-Firebase, file-signing and emulator-to-cloud boundaries. The table records the evidence for the Phase 1 mitigations.

| Planned threats | Control and evidence |
| --- | --- |
| T-01-01, T-01-02 | Deny-all client rules, loopback listeners and the validated local runner. Owner tokens still received a denial on direct Firestore and Storage reads. |
| T-01-03, T-01-04, T-01-06 | The Admin verifier checks revocation and the anonymous provider. An owner pointer and draft are written in one transaction. Responses project safe fields with private, no-store caching. Tests exercised malformed credentials, caller-supplied ownership and simultaneous saves. |
| T-01-05 | The runtime contract checks project agreement and rejects emulator indicators under cloud configuration. A fresh process using the production verifier rejected an unsigned emulator token. Container boot remains a separate packaging check. |
| T-01-07, T-01-08, T-01-11 | Single-segment IDs, parent ownership, nested record checks and canonical object paths precede delivery. Concurrent owner and foreign HTTP requests produced distinct results. Only the owner reached the five-minute V4 signing operation. |
| T-01-09, T-01-10, T-01-12 | Procurement queries filter by verified UID and submitted status. Unsupported writes returned 405. Browser tests verified the same generic recovery for missing, revoked and foreign cases. |
| T-01-14, T-01-15, T-01-16 | Controls and graphics are local. The welcome keeps real links outside the decorative renderer. Browser tests exercised reduced motion, blocked WebGL, context loss and repeated layout changes. |
| T-01-SC | The dependency approval record lists all 23 direct pins. The committed lockfile resolves them. The Linux x64 npm clean-install dry run succeeded. Transitive Node engine warnings are recorded in the dependency and verification notes. |

Live cloud service-account permissions and signing are Phase 5 deployment checks. [Phase verification](01-VERIFICATION.md)
