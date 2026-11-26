---
phase: 04-follow-up-and-dashboard
verified: "2026-11-26T11:00:11Z"
status: human_needed
score: 6/7 phase requirements verified
behavior_unverified: 1
behavior_unverified_items:
  - truth: A controlled inbox receives the saved correction request and its case link reopens the originating browser's case.
    test: Send one eligible notice from configured staging to an authorized inbox.
    expected: Inbox receipt is observed separately from Resend acceptance, and case access requires the originating guest.
    why_human: The user asked to keep actual controlled delivery pending.
human_verification:
  - test: Controlled Resend inbox receipt and case-link ownership
    expected: The message matches the saved Pending status, reason, and action, arrives in the authorized inbox, and links to the case for the originating browser.
    why_human: Actual inbox receipt requires authorized staging configuration.
covered_digest: v4:sha256:19a0e00e490a7cdf87d03a70d8be4956a7ca567a6b2122a103514af58c1c41d1
covered_files:
  - .planning/phases/04-follow-up-and-dashboard/04-01-PLAN.md
  - .planning/phases/04-follow-up-and-dashboard/04-01-SUMMARY.md
  - .planning/phases/04-follow-up-and-dashboard/04-02-PLAN.md
  - .planning/phases/04-follow-up-and-dashboard/04-02-SUMMARY.md
  - .planning/phases/04-follow-up-and-dashboard/04-03-PLAN.md
  - .planning/phases/04-follow-up-and-dashboard/04-03-SUMMARY.md
  - .planning/phases/04-follow-up-and-dashboard/04-04-PLAN.md
  - .planning/phases/04-follow-up-and-dashboard/04-04-SUMMARY.md
  - .planning/phases/04-follow-up-and-dashboard/04-REVIEW.md
  - .planning/phases/04-follow-up-and-dashboard/04-SECURITY.md
  - .planning/phases/04-follow-up-and-dashboard/04-VALIDATION.md
  - README.md
  - package.json
  - playwright.config.ts
  - scripts/runtime-contract.test.mjs
  - src/app/api/cases/[caseId]/files/[fileId]/route.ts
  - src/app/api/cases/[caseId]/intake/route.ts
  - src/app/api/cases/[caseId]/route.ts
  - src/app/api/cases/[caseId]/runs/[runId]/notice/route.ts
  - src/app/api/cases/[caseId]/runs/[runId]/recover/route.ts
  - src/app/api/procurement/case/route.ts
  - src/app/globals.css
  - src/components/intake-run.tsx
  - src/components/procurement-cases.tsx
  - src/components/run-evidence.tsx
  - src/components/vendor-desktop.tsx
  - src/components/vendor-intake.tsx
  - src/components/workspace-entry.tsx
  - src/lib/browser-evidence.ts
  - src/lib/case-access.ts
  - src/lib/decision-store.ts
  - src/lib/file-delivery.ts
  - src/lib/intake-model.ts
  - src/lib/intake-recovery.ts
  - src/lib/intake-revision.ts
  - src/lib/intake-server.ts
  - src/lib/notice-store.ts
  - src/lib/procurement-cases.ts
  - src/lib/recovery-store.ts
  - src/lib/resend-notices.ts
  - src/lib/run-events.ts
  - src/lib/sample-evidence.ts
  - tests/decision-run.spec.ts
  - tests/notice-dispatch.spec.ts
  - tests/procurement-dashboard.spec.ts
  - tests/run-log.spec.ts
  - tests/vendor-correction.spec.ts
---

# Phase 4 verification

The vendor correction workflow, shared run traces and procurement dashboard passed the emulator checks. Resend dispatch passed with an injected provider and HTTP responses. The authorized controlled inbox check is pending at the user’s direction. [Validation](04-VALIDATION.md) · [Security review](04-SECURITY.md) · [Controlled inbox UAT](04-UAT.md)

| Requirement | Result | Evidence |
| --- | --- | --- |
| VENDOR-01 | Verified | The vendor sees the saved Pending reason and action, with the previous decision available during reprocessing. |
| VENDOR-02 | Verified | Replacing the cheque with the matching bank letter creates Approved on a new revision. A field-only GSTIN correction preserves file IDs and generations. |
| NOTICE-01 | Human verification pending | The emulator confirms the saved email content, controlled recipient, and owned link. Live receipt remains pending. |
| NOTICE-02 | Verified | Provider acceptance and failure have durable states. The in-app request survives failure. Competing claims and uncertain retries reuse one stable key and message. |
| VIEW-01 | Verified | The live timeline and Run Log show identical ordered events after reload. The PDF preview and historical cheque bind to their own file generation, revision and page. |
| VIEW-02 | Verified | Procurement filters and searches owned cases, refreshes the new status without reloading, and opens the earlier decision with read-only requests. |
| DEMO-01 | Verified | Vendor’s Desktop supplies files to the normal upload and extraction path. The evaluator reviews the populated form and submits a fresh case. |

## Automated checks

- The full emulator run passed 47 tests. The two initial failures were a missing test payload field and an ambiguous test locator. Their corrected targeted reruns passed.
- The additional field-only correction and Resend HTTP adapter tests also passed, for 51 distinct Playwright tests covered across the runs.
- All three Firebase runtime contract checks passed against the local Auth emulator. Type checking, lint and the Next.js production build passed.

## Human verification

Run the recorded controlled inbox case when an authorized staging origin, sender and recipient are available. Record the provider acceptance and the inbox receipt separately, then open the link in the originating browser and in an isolated session. [UAT checkpoint](04-UAT.md)
