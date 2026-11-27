# Phase 5 Deployment and Evaluation Pattern Map

**Mapped** 2026-11-27

## File classification

| Candidate file or deliverable | Role | Data flow | Closest tracked analog |
| --- | --- | --- | --- |
| Repository-root `cloudbuild.yaml` and release setup instructions | Config and runbook | Source build, image publishing, revision deployment | `Dockerfile`, `README.md` |
| Deployed browser acceptance spec and smoke runner | Test | Browser request-response, file upload, and persisted readback | `tests/ui-journey.spec.ts`, `scripts/standalone-smoke.mjs`, `playwright.config.ts` |
| Synthetic fixture manifest and PDF or image inputs | Test data | File generation and independent expected-result comparison | `tests/decision-fixtures.ts`, `tests/intake-fixture.ts`, `src/lib/sample-evidence.ts` |
| Evaluation report and correlated measurement output | Reporting | Batch aggregation of browser, run, and provider evidence | `evals.md`, `.planning/phases/04.1-product-ui-and-accessibility/04.1-VERIFICATION.md` |
| Controlled inbox evidence and recording checklist | Runbook and evidence | Provider dispatch, inbox receipt, and evaluator walkthrough | `.planning/phases/04-follow-up-and-dashboard/04-UAT.md`, `tests/notice-dispatch.spec.ts` |

## Pattern assignments

### Build and revision smoke

Reuse the tracked Dockerfile for the Cloud Build pipeline. It installs from the lockfile with `npm ci`, accepts `NEXT_PUBLIC_FIREBASE_PROJECT_ID` and `NEXT_PUBLIC_FIREBASE_API_KEY` as build arguments, and runs the build. The second stage copies `.next/standalone`, `.next/static`, and `/app/public`, sets `PS2_APP_ENV=cloud HOSTNAME=0.0.0.0 PORT=8080`, and starts `server.js` as the `node` user. `npm run build` stages same-origin OCR assets through `prebuild`. [Dockerfile build and runtime](../../../Dockerfile#L1) · [Build scripts](../../../package.json#L8)

`scripts/standalone-smoke.mjs` polls the app for a 200 on `/vendor` and checks that an unauthenticated `/api/vendor/draft` returns 401. Carry those HTTP assertions into the deployed smoke against the release URL. The local script uses example project values and starts a child process. `npm run test:runtime` exercises cloud-mode configuration and unsigned-emulator-token rejection. Earlier Cloud Build evidence shows a Linux image ran in the build worker, and Phase 2 isolated Storage, Document AI, and Gemini probes from deployment. A GitHub-backed trigger, artifact deployment, and real browser run against the resulting revision still need release evidence. [Standalone smoke](../../../scripts/standalone-smoke.mjs#L16) · [Runtime contract](../../../scripts/runtime-contract.test.mjs#L29) · [Prior build](../01-foundation-and-access/01-02-SUMMARY.md#L19) · [Provider probe boundary](../02-intake-and-document-processing/02-VERIFICATION.md#L83)

Follow the README's split between build-time public Firebase settings and runtime project, private bucket, ADC, exact-origin signed PUT CORS, provider configuration, and Resend. Verify live browser preflight and same-origin workers. `scripts/smoke-phase2-cloud.mjs` uses a signed URL and browser fetch, then reads the exact generation and removes its synthetic probe object. Its extra cleanup permissions and impersonation token inputs belong to the isolated probe. [Cloud setup](../../../README.md#cloud-run-image-smoke-test) · [Signed browser probe](../../../scripts/smoke-phase2-cloud.mjs#L75)

### Browser journey and authorisation

`src/lib/guest-client.ts` restores a persisted anonymous user and attaches its bearer token to same-origin `/api/` requests with `cache: "no-store"` and `redirect: "error"`. Check Vendor and Procurement from the same fresh, storage-enabled browser context. Use a second context to prove a copied case link is unavailable. The Admin verifier requires the anonymous provider and the case loader checks `ownerUid`. [Client session](../../../src/lib/guest-client.ts#L28) · [Authenticated fetch](../../../src/lib/guest-client.ts#L79) · [Server verifier](../../../src/lib/firebase-server.ts#L73) · [Case authorisation](../../../src/lib/case-access.ts#L13)

Follow the journey selectors from `tests/ui-journey.spec.ts` and panel sequence through welcome, upload, review, decision, and procurement evidence. Reuse `baseURL: process.env.PS2_TEST_ORIGIN` for a narrowly scoped release check with normal UI and live provider paths. Existing specs use `page.route` to inject conditions or pause recovery, and `tests/seed-private-records.ts` accesses emulator-backed Admin services. Keep those helpers in the local regression lane. Measure and assert the loaded current status, real timeline, per-attempt Run Log, and exact evidence page and revision. [Playwright config](../../../playwright.config.ts#L3) · [Existing UI journey and recovery interception](../../../tests/ui-journey.spec.ts#L112) · [Procurement journey](../../../tests/ui-journey.spec.ts#L160) · [Test seed](../../../tests/seed-private-records.ts#L1)

### Synthetic evidence and expected findings

Vendor’s Desktop converts selected sample entries to browser `File`s and sends them through the ordinary `addFiles` path. The three current folders cover the complete company, proprietor, and missing-holder cheque. The targeted replacement supplies a bank letter for that same synthetic account. `samplePdf` embeds a fictional-evidence note. Preserve the normal upload and review path for additional fixture inputs. [Sample chooser](../../../src/components/vendor-desktop.tsx#L99) · [Synthetic folders and replacement](../../../src/lib/sample-evidence.ts#L62)

`decisionFixtures` already pins status, exact blocker, reason, action, reference source, and attempted tools. It models both scan outcomes with empty transcripts, and `evidenceFiles(documents)` adapts transcript arrays to test objects. Use those expectations as a cross-check for an input-based manifest. `scannedPdf(jpeg, width, height, page)` supplies a raster-only PDF, with an optional page-2 raster useful for source assertions. The released evaluation needs actual browser-uploadable scan variants, an unfamiliar-layout grounded model fixture, a declared GST registration mismatch, and unrelated beneficiary evidence. [Expected findings and tools](../../../tests/decision-fixtures.ts#L46) · [Transcript test objects](../../../tests/decision-fixtures.ts#L136) · [Raster PDF helper](../../../tests/intake-fixture.ts#L1) · [Evaluation expectations](../../../evals.md#fixture-setup)

### Tool traces, measurements, and controlled delivery

Recovery attempt records persist start and end time, tool outcome, and optional usage. The run view presents unknown usage explicitly. Treat count and generation as separate tool events, and use the Phase 04.2 handoff for browser monotonic clock spans, service instrumentation, warm/cold sampling, and procurement freshness. Correlate fixture version, release revision, case ID, revision ID, and run ID. Report partial sample counts and target misses. Existing Phase 2 provider smoke output and Phase 04.1 verification are useful report formats. [Recovery records](../../../src/lib/recovery-store.ts#L173) · [Run display](../../../src/components/intake-run.tsx#L188) · [Benchmark handoff](../04.2-system-design-and-performance/04.2-CONTEXT.md#L23) · [Evaluation timing rules](../../../evals.md#response-and-tool-timing)

`dispatchNotice` chooses the injected transport in local mode and Resend in cloud mode. It claims a lease inside the ownership and current-revision transaction, passes the stable decision key into the provider call, and records provider acceptance and timestamps. Preserve the local coverage for retry, concurrent dispatch, superseded runs, and denied ownership. At release, associate each authorized receipt with its saved decision and provider acceptance. Test the link in the originating browser and a separate fresh context. Record the masked contents, end-to-end arrival time, and readback. The existing UAT requires an authorized staging origin, sender, and inbox. [Notice claim and result](../../../src/lib/notice-store.ts#L32) · [Injected provider tests](../../../tests/notice-dispatch.spec.ts#L53) · [Controlled inbox UAT](../04-follow-up-and-dashboard/04-UAT.md) · [Delivery threshold](../../../evals.md#response-and-tool-timing)

## Shared patterns

- Use stable fixture and rule versions and synthetic evidence. A fresh anonymous browser context and a fresh case support independent runs. The missing-holder correction creates a new revision on the same case and retains its earlier outcome.
- Let the actual app assign the status and persist the trace. Compare it with independently specified results. Clearly identify test-injected responses and simulated bank or registry data in retained results.
- Use approved cases for the basic deployment smoke. Separate the controlled live receipt checks from repeated timings. Keep runtime secrets, recipients, full identifiers, raw document content, and signed URLs outside report and video artifacts.

## No direct analog found

| Deliverable | Gap to cover |
| --- | --- |
| GitHub-connected Cloud Build trigger and revision deployment | Tracked Dockerfile and prior build receipts support the build. The repository has no tracked Cloud Build pipeline. |
| Released browser matrix with live providers and independent manifest | Current tests combine real local extraction and injected recovery, and isolated cloud probes exercise provider adapters. Neither verifies the whole deployed journey on its own. |
| Observed inbox receipt and submission link bundle | Phase 4 recorded the receipt check as pending. Phase 5 needs release-specific evidence and a recording link. |

## Metadata

Graphify identified the decision fixture, runtime contract, recovery, and workspace connections. Source paths and excerpts were checked against the current tracked files. Search scope covered the Dockerfile, README, npm scripts, browser and smoke tests, authentication and intake modules, and the Phase 1, 2, 4, and 04.2 handoffs.
