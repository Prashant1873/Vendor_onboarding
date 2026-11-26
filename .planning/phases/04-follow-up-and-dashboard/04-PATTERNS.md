# Phase 4 Implementation Patterns

Graphify query `finalizeIntakeDecision VendorIntake CasePage` linked the existing decision, workspace, upload, and guest access entry points. The source checks below confirm the boundaries each plan extends.

| Planned surface | Existing pattern | Reuse |
| --- | --- | --- |
| Vendor correction | `ownDraft`, `readyFiles`, `allocateTicket`, `finalizeUpload` in `src/lib/intake-server.ts` and `submitIntake` in `src/lib/intake-revision.ts` | Scope the selected files to the correction, retain generation-pinned evidence and reuse the version and submission receipt checks. Keep initial drafts compatible. |
| Synthetic file chooser | `src/components/vendor-desktop.tsx` and `src/lib/sample-evidence.ts` | Generate fictional PDFs and feed them into `VendorIntake` alongside native files. The missing-holder sample already has a synthetic reference. |
| Persisted run events | `loadIntakeRun` in `src/lib/intake-revision.ts`, `src/lib/recovery-store.ts`, `src/lib/intake-recovery.ts`, and `src/lib/decision-store.ts` | Use durable run and attempt data and record only additional observed milestones or timings. `IntakeRun` already polls the owned run and exposes its decision and attempts. |
| Revision evidence viewer | `src/lib/case-access.ts`, `src/lib/file-delivery.ts`, `src/components/intake-run.tsx`, and `tests/file-access.spec.ts` | Check authorized ownership and the run snapshot's file, generation and page. Use the existing private emulator download and short-lived generation-pinned signed delivery. |
| Procurement list | `src/app/api/procurement/case/route.ts`, `src/components/workspace-entry.tsx`, and `src/lib/guest-client.ts` | Extend the existing owner-scoped one-row projection and reuse abortable authenticated reads. The browser-local guest UID is the access boundary. |
| Notice dispatch | `finalizeIntakeDecision` in `src/lib/decision-store.ts`, the transaction/attempt pattern in `src/lib/recovery-store.ts`, and `tests/decision-finalization.spec.ts` | Use the authoritative queued notice and recheck current IDs before claiming. Keep external I/O outside Firestore transaction callbacks and save the result as a separate attempt. |

## Provider contract

- Resend accepts a stable `Idempotency-Key` on `POST /emails` and retains the key for 24 hours. A successful response returns a provider email ID. A same-key conflict can indicate a changed payload or a request still running, with different retry behavior. [Resend send API](https://resend.com/docs/api-reference/emails/send-email) · [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)
- Resend’s test addresses simulate outcomes. Record observed controlled inbox receipt separately from test simulation and API acceptance. [Resend test emails](https://resend.com/docs/dashboard/emails/send-test-emails)
- Request-based Cloud Run limits CPU outside request handling. The first dispatch runs after publication in the active request, with durable retry state exercised by the authorized vendor session. [Cloud Run development tips](https://docs.cloud.google.com/run/docs/tips/general#background_activity)
