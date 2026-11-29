---
phase: 04-follow-up-and-dashboard
plan: "04"
status: complete
provides: [resend-dispatch, durable-notice-attempts, scoped-case-links]
requirements-completed: [NOTICE-01, NOTICE-02]
---

# 04-04 execution summary

The server dispatches the saved Pending or Rejected copy after the decision commits. The Resend adapter uses a controlled server-configured recipient, a canonical HTTPS case link, and the saved idempotency key. Firestore claims serialize dispatch against resubmission. The first attempt freezes the message, and retries use the same message and key within the provider’s window. Acceptance, failure and interruption are recorded separately, and the in-app request stays available.

Four focused tests passed against the local emulators and an injected Resend transport or HTTP response. They covered the request header, provider acceptance and failure, identical retry content, competing dispatch and correction, expired and superseded notices, Approved, and denial for a different guest. The implementation is in `123311c`.

Phase 5 verified the actual controlled inbox receipt and authenticated case link for the missing-holder case, then verified two additional non-approved outcomes. [Controlled inbox UAT](04-UAT.md)
