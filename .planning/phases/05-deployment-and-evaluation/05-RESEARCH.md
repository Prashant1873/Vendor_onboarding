# Phase 5 deployment and evaluation research

- **Researched** 2026-11-27
- **Domain** GitHub-backed deployment and deployed synthetic workflow evaluation
- **Confidence** High for repository behavior and requirements, medium for deployment configuration until exercised against the authorized target

## User Constraints

The roadmap makes Phase 04.2 the execution dependency and asks for a live Cloud Run URL, the synthetic case suite, measured tool usage and inbox delivery, and a recording of at most five minutes. Phase 4's live email UAT is expressly pending until an authorized staging origin, verified sender, and controlled inbox are available. This is advance planning. [Roadmap](../../ROADMAP.md#phase-5-deployment-and-evaluation) [Phase 4 UAT](../04-follow-up-and-dashboard/04-UAT.md#current-test) [VERIFIED: .planning/ROADMAP.md:173-184] [VERIFIED: .planning/phases/04-follow-up-and-dashboard/04-UAT.md:13-24,35-37]

## Summary

Use the existing standalone Docker image as the release unit. Connect the authorized GitHub repository to Cloud Build, build and push an image for an identified commit, deploy its digest to the one Cloud Run demo service, and verify a clean-browser happy-path submission through both workspaces. Rehearse the hosted workflow before capturing the candidate video. An earlier Linux Cloud Build smoke and isolated provider probes are reusable verification patterns. [Foundation verification](../01-foundation-and-access/01-VERIFICATION.md) [Evidence verification](../02-intake-and-document-processing/02-VERIFICATION.md) [VERIFIED: .planning/phases/01-foundation-and-access/01-VERIFICATION.md:72-98] [VERIFIED: .planning/phases/02-intake-and-document-processing/02-VERIFICATION.md:75-83] [CITED: https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run]

Use the Phase 04.2 benchmark and regression handoff to set the candidate revision, measurement details, and fixture versions. Use the hosted UI and its persisted run evidence for release results, retain the emulator suite for injected failures, and collect independently observed Resend receipts. Plan the case-story recording around the happy path and the missing-holder correction because the existing chooser includes both the initial cheque and the replacement letter. [Performance decisions](../04.2-system-design-and-performance/04.2-CONTEXT.md) [Sample documents](../../../src/lib/sample-evidence.ts#L62) [VERIFIED: src/lib/sample-evidence.ts:62-99]

## Architectural Responsibility Map

| Capability | Primary tier | Responsibility |
| --- | --- | --- |
| Build, release and rollback | GitHub, Cloud Build, Artifact Registry, Cloud Run | Tie one candidate to a Git SHA, build ID, image digest and service revision. Capture traffic and rollback targets. [CITED: https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run] [CITED: https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration] |
| Entry, evidence extraction, and evaluation observations | Browser | Keep both workspaces in the originating browser context. Use the live input and review controls, same-origin OCR assets, and a second browser context for the isolation check. Measure user-facing intervals here. [VERIFIED: README.md:3-15,41-45] [Evaluations](../../../evals.md#response-and-tool-timing) |
| Authorization, signed URL issuance, orchestration, and decisions | Cloud Run API | Verify Firebase anonymous ID tokens and ownership. Authorize evidence and recovery at case, run and revision boundaries. Validate the result and publish the decision before notice dispatch. [VERIFIED: src/lib/firebase-server.ts:73-116] [VERIFIED: src/lib/case-access.ts:12-26,85-137] [VERIFIED: src/lib/notice-store.ts:32-81] |
| State and evidence | Firestore and private Cloud Storage | Store durable, scoped case and run records. Retrieve the source page and document generation used by that revision. [VERIFIED: src/lib/case-access.ts:42-83,105-137] [Project architecture](../../../PROJECT.md#architecture-decisions) |
| Recovery and delivery | Document AI, Vertex AI Gemini, Resend, controlled inbox | Exercise deployed provider calls for live rows, collect their outcomes and independently observe the inbox. [Evaluation plan](../../../evals.md#fixture-setup) [CITED: https://docs.cloud.google.com/document-ai/docs/access-control/iam-roles] [CITED: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/access-control] [CITED: https://resend.com/docs/dashboard/domains/introduction] |

## Project Constraints (from AGENTS.md)

- Use Graphify and GSD planning, and use the project brief, requirements, roadmap and project source documents for scope. Existing Graphify queries for deployment and evaluation, recovery providers, decision fixtures, notice dispatch, and runtime smoke led to the paths below. The graph report identifies commit `766d83c5` and the worktree was at `c79b800` at the research check. The cited local sources were opened directly. [Repository instructions](../../../AGENTS.md) [Graphify report](../../../graphify-out/GRAPH_REPORT.md) [VERIFIED: graphify-out/GRAPH_REPORT.md:15-19]
- Retain one Next.js TypeScript Cloud Run app with GitHub/Cloud Build, Firebase Auth, Firestore and private Cloud Storage. Use PDF.js, browser Tesseract.js, eligible Document AI, bounded Gemini and TypeScript decisions. Use Resend with authorized case links. Preserve the supplied UI, accessibility and fallback behavior. Use fictional Indian evidence and labeled simulated registry and bank checks. [Repository instructions](../../../AGENTS.md#project) [VERIFIED: AGENTS.md:9-16]

<phase_requirements>

## Phase Requirements

| ID | Required result | Research support |
| --- | --- | --- |
| RELEASE-01 | GitHub-backed Cloud Build deploy and fresh-session access to both views | Deployment pattern, exact build and runtime settings, and access tracer below |
| EVAL-01 | Happy path and four case-study edges, provenance, recovery, isolation, and revision ordering | Canonical fixture matrix and separate hosted and injected checks |
| EVAL-02 | Warm and cold end-to-end and per-tool timings, retries and budgets | Phase 04.2 handoff and release measurement procedure |
| EVAL-03 | Zero Gemini on deterministic cases and bounded grounded recovery | Versioned provider configuration and run/attempt evidence |
| EVAL-04 | Actual controlled delivery with link, reason, action, masking, retry, and dedupe | Approved sender, inbox and origin, with separate evidence for acceptance and receipt |
| RELEASE-02 | Live link and video of at most five minutes | Fresh-browser rehearsal and happy path plus missing-holder correction |

[Phase requirements](../../REQUIREMENTS.md#deployment-and-evaluation) [VERIFIED: .planning/REQUIREMENTS.md:59-66]

</phase_requirements>

## Standard Stack

Reuse Node `22.x`, Next `16.4.6`, Firebase browser `13.4.0` and Admin `14.5.1`, PDF.js `6.5.438`, Tesseract.js `6.0.1`, Playwright `1.65.1` and Firebase Tools `15.37.0` as pinned in the repo. Use `npm ci` to reproduce the lockfile. This phase can use the existing HTTP adapters and test dependencies. [VERIFIED: package.json:5-20,29-53] [VERIFIED: Dockerfile:1-18] [VERIFIED: src/lib/resend-notices.ts:13-35]

### Environment availability

Local read-only probes returned Node `v22.23.2`, npm `10.9.8`, Docker CLI `29.9.3`, Google Cloud SDK `590.0.1`, and ffmpeg `9.0.1`. Java is installed and the repository documents Java 21 for Firebase emulators. Docker engine connectivity, remote authorization, recording surface and link permissions await execution. `git remote` produced no output from this checkout. Confirm the authorized GitHub repository and branch or tag before planning a trigger invocation. [VERIFIED: local CLI probes during research] [VERIFIED: README.md:5-25]

## Architecture Patterns

```mermaid
flowchart LR
  GH[GitHub commit] --> CB[Cloud Build]
  CB --> AR[Artifact Registry digest]
  AR --> CR[Cloud Run release revision]
  B[Fresh browser] -->|Firebase guest| CR
  B -->|PDF text or browser OCR then signed upload| GCS[Private Cloud Storage]
  CR -->|eligible evidence recovery| AI[Document AI or Gemini]
  AI --> CR
  GCS --> CR
  CR -->|TypeScript decision and run history| DB[Firestore]
  DB -->|saved decision and evidence| CR
  CR -->|owner scoped response| B
  CR -->|eligible saved notice| R[Resend]
  R --> I[Controlled inbox]
```

### Deploy the candidate

1. Use the authorized GitHub repository and an explicit release trigger or trusted branch/tag. Connect Cloud Build to GitHub, confirm repository connection and trigger region, and verify the trigger identity and GitHub permissions. Plan a checked-in build configuration that runs the repository checks, builds the standalone image with the two public Firebase build arguments, pushes the candidate image to Artifact Registry, and deploys the built digest. Restrict the deploy-capable trigger to trusted refs. Retain commit, build ID, digest, revision, and service URL. [CITED: https://docs.cloud.google.com/build/docs/automating-builds/github/connect-repo-github?generation=2nd-gen] [CITED: https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run] [CITED: https://docs.cloud.google.com/build/docs/cloud-build-service-account]
2. Use a dedicated Cloud Build identity with required repository, logging and deploy permissions and `iam.serviceAccounts.actAs` over the chosen runtime identity. Use a dedicated Cloud Run runtime identity with Application Default Credentials. Provision Firebase anonymous sign-in, Firestore, the private evidence bucket and checked-in client rules. Verify the runtime can perform Firestore reads/writes and the user lookup used by `verifyIdToken(token, true)`. Set scoped Storage create/read and signing permissions and confirm the IAM Credentials API and `iam.serviceAccounts.signBlob` against the signer. Exercise browser upload preflight from the exact candidate origin using the production headers. [VERIFIED: src/lib/firebase-server.ts:42-60,73-82] [VERIFIED: README.md:30-45] [CITED: https://docs.cloud.google.com/run/docs/securing/service-identity] [CITED: https://firebase.google.com/docs/auth/web/anonymous-auth] [CITED: https://firebase.google.com/docs/auth/admin/manage-sessions] [CITED: https://docs.cloud.google.com/firestore/native/docs/security/iam] [CITED: https://docs.cloud.google.com/storage/docs/access-control/signing-urls-with-helpers] [CITED: https://docs.cloud.google.com/storage/docs/cross-origin]
3. Permit an evaluator to load the approved demo origin according to the target project policy. Google documents a public frontend option with the Cloud Run Invoker IAM check disabled. The application still verifies Firebase guest tokens on private APIs. The implemented guest flow shares ownership between the two views in the same browser, with a fresh isolated context as a separate guest. Confirm direct private client access is denied, including anonymous evidence object access. Save the last known-good revision if the service already exists. [VERIFIED: src/lib/firebase-server.ts:73-116] [VERIFIED: README.md:3-15] [CITED: https://docs.cloud.google.com/run/docs/authenticating/public] [CITED: https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration]

### Configuration and deployment checks

| Where | Existing contract and verification |
| --- | --- |
| Image build | The Dockerfile declares `ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID` and `ARG NEXT_PUBLIC_FIREBASE_API_KEY`. Next.js inlines public values at build time, so verify the candidate browser calls the intended Firebase project. [VERIFIED: Dockerfile:6-9] [CITED: https://nextjs.org/docs/app/guides/environment-variables] |
| Runtime | Image sets `PS2_APP_ENV=cloud`, `HOSTNAME=0.0.0.0`, and the default `PORT=8080`. Use `PS2_FIREBASE_PROJECT_ID` matching the build and `PS2_STORAGE_BUCKET`. Cloud mode rejects emulator settings. Image smoke expects `/vendor` with 200 and `/api/vendor/draft` with 401 without authorization. [VERIFIED: Dockerfile:10-17] [VERIFIED: src/lib/firebase-server.ts:6-40] [VERIFIED: scripts/standalone-smoke.mjs:26-32] [CITED: https://docs.cloud.google.com/run/docs/container-contract] |
| Private uploads | Existing setup calls for `roles/storage.objectCreator`, `roles/storage.objectViewer`, the exact origin and `PUT` preflight with `Content-Type`, `x-goog-if-generation-match` and `x-goog-content-length-range`. Verify generation-pinned read and both browser access contexts. [VERIFIED: README.md:43-45] [CITED: https://docs.cloud.google.com/storage/docs/cross-origin] |
| Recovery | Use `PS2_DOCUMENT_AI_PROCESSOR_VERSION` with the full location-qualified version name, and validate the candidate project's processor/version and endpoint. The adapter accepts `PS2_GEMINI_MODEL` set to `gemini-3.5-flash-lite` and `PS2_GEMINI_LOCATION` set to `global` or a region accepted by the adapter. The README names `roles/documentai.apiUser` and `roles/aiplatform.user`. Confirm provider access and exact-page OCR under the runtime identity. [VERIFIED: src/lib/recovery-providers.ts:77-184] [VERIFIED: README.md:43-45] [CITED: https://docs.cloud.google.com/document-ai/docs/access-control/iam-roles] [CITED: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash-lite] |
| Email | Configure `RESEND_API_KEY` from Secret Manager, `PS2_NOTICE_FROM`, `PS2_NOTICE_RECIPIENT` and `PS2_NOTICE_ORIGIN`. The last value must be an HTTPS origin. Pin the secret version for environment injection and scope Secret Accessor to the runtime identity on that secret. Use the existing one-inbox configuration and coordinate when it is enabled for controlled live runs. [VERIFIED: src/lib/resend-notices.ts:16-32] [VERIFIED: README.md:47-51] [CITED: https://docs.cloud.google.com/run/docs/configuring/services/secrets] [CITED: https://resend.com/docs/dashboard/domains/introduction] |

### Evaluate the release

Freeze an independent manifest with bytes or inputs, reference date, simulated registry/bank snapshot, exact expected status, fields or explicit unresolved values, blocking reason/action, page and revision provenance and expected or skipped tools. Reuse deterministic expectations in the repo. The isolated scan fixtures currently represent missing input as empty lines and local test helpers can seed data or intercept routes. Use real file bytes and real browser interactions for deployed checks. [VERIFIED: tests/decision-fixtures.ts:46-151] [VERIFIED: tests/decision-run.spec.ts:91-107] [VERIFIED: tests/ui-journey.spec.ts:106-119] [Fixture setup](../../../evals.md#fixture-setup)

| Case-study scenario | Expected live evidence |
| --- | --- |
| Happy path | `complete`, `Approved`, no correction notice and zero Gemini. The same saved run and exact evidence are visible from both views. |
| Browser OCR recovery | `recoveredScan` becomes `Approved` with eligible `document-ai` on the affected page and zero Gemini if the known parser resolves the result. `unreadableScan` stays `Pending` with a targeted clearer-copy request after fallback. |
| Missing cheque account holder | `missingBeneficiary` starts `Pending` with `bank-beneficiary` unavailable and one relevant notice. Upload the bank letter in the same case, submit a new revision, and verify `Approved` alongside the older record and its evidence. |
| Wrong invoicing GST registration | `wrongRegistration` is `Pending` with `gst-invoicing-registration` mismatched while the format is valid. |
| Unrelated beneficiary | `unrelatedBeneficiary` is `Rejected` with `bank-beneficiary` blocked by the documented buyer policy and simulated bank result. |

[VERIFIED: tests/decision-fixtures.ts:60-134] [VERIFIED: src/lib/sample-evidence.ts:62-99] [Evaluation outcomes](../../../evals.md#happy-path-and-case-study-edge-cases)

Use supplemental fixtures for browser-only OCR with a known parser, a readable unfamiliar layout with a grounded model candidate, model disabled, unsupported candidates, budget exhaustion, invalid recovery input, provider errors and timeouts, conditional entity cases, stale runs and foreign guest access. Confirm the stored run records the actual OCR and model outcomes and exact source page/revision. Track token-count requests and generation attempts separately. Expect zero generation calls and tokens on deterministic runs, at most two calls and 6,000 total reported tokens per eligible run, plus the documented input and output caps. Count generation timeouts as attempts and mark unavailable usage as unknown. [Tool and token criteria](../../../evals.md#gemini-token-budget-and-deterministic-coverage) [Extraction checks](../../../evals.md#extraction-and-orchestration-checks) [VERIFIED: src/lib/recovery-providers.ts:151-184] [CITED: https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/rest/v1/GenerateContentResponse]

Reuse Phase 04.2's benchmark inputs, timing definitions and evidence shape in a hosted runner against the exact deployed candidate. Phase 04.2's proposed `npm run test:performance` uses the Firebase emulators and local synthetic recovery. Confirm the delivered handoff and exercise deployed providers through the cloud application. Capture browser and server durations on their own monotonic clocks and correlate by case/revision/run IDs. Measure from evidence-processing initiation including extraction/upload, along with acknowledgement, procurement freshness, and provider attempts. Record effective cache state, warm and cold browser/service runs, sample count, p50, p95 and max, and any failed or retried calls. Aim for 20 warm runs per timed path and label smaller samples. Report timing target misses with observed effect and retain raw measurements. Use fresh cases for independent repeats and the same case for a correction. Schedule controlled email checks separately from performance repeats and record the effective notification configuration for each run set. [Phase 04.2 context](../04.2-system-design-and-performance/04.2-CONTEXT.md) [Response timing targets](../../../evals.md#response-and-tool-timing)

### Controlled email and video

Three authorized inbox checks each target arrival within 60 seconds from the saved decision. Use fresh guests and cases during a controlled send window because opening an older case can resume an eligible notice left pending during runs with email disabled. Verify recipient, sender, status, reason, action and masking, and open the link in the originating browser. A foreign browser sees the unavailable state. Record Resend acceptance and observed mailbox time independently. Measure provider response around the transport call using monotonic time and report the sample count and p95 against 5 seconds. The existing notice duration begins at the Firestore claim, so use the exact transport interval from the performance handoff or add that timing before cutting the candidate. Confirm no duplicate message on repeated requests and no correction email for Approved, and reuse injected failures for retry and stale-notice checks. The app retains a stable `decision/${caseId}/${runId}` key and caps retries at four attempts within a 23-hour window. Resend documents 24-hour key retention and separate simulated test addresses. Record the notice configuration authorized for the final evaluator origin when the send window ends. [Email timing](../../../evals.md#response-and-tool-timing) [Phase 4 UAT](../04-follow-up-and-dashboard/04-UAT.md) [VERIFIED: src/lib/notice-store.ts:8-12,22-28,45-101] [CITED: https://resend.com/docs/dashboard/emails/idempotency-keys] [CITED: https://resend.com/docs/dashboard/emails/send-test-emails]

Rehearse on the final hosted URL in a clean supported browser context. Show the real progress timeline, status and reason for the happy path and missing-holder correction. Show Run Log and a finding's source, then demonstrate the shared procurement view and saved revisions. Verify the recording's duration and playback in the evaluator's viewing context. Keep the URL and shareable recording link with concise evaluator steps and the synthetic-data note. [Release criteria](../../../evals.md#evidence-and-release-criteria) [Case-study guide](../../../asa-case-study.pdf#page=2) [VERIFIED: .planning/ROADMAP.md:179-184]

## Don't Hand-Roll

- Use Cloud Build's GitHub connection and Artifact Registry. Use Cloud Run service identity, Secret Manager and revision traffic controls. [CITED: https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run] [CITED: https://docs.cloud.google.com/run/docs/securing/service-identity] [CITED: https://docs.cloud.google.com/run/docs/configuring/services/secrets] [CITED: https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration]
- Reuse the normal browser submission path and existing Playwright regression suite. One cloud-targeted smoke/evaluation entry point can reuse helpers that do not require seeded Firebase state. Preserve the emulator-only checks for controlled failure and concurrency cases. [VERIFIED: tests/seed-private-records.ts:1-24] [VERIFIED: tests/ui-journey.spec.ts:72-119]

## Common Pitfalls

- A valid container and both HTTP smoke statuses can coexist with misconfigured Firebase sign-in, browser CORS, or provider IAM. Confirm the first run with actual upload and both views before the full suite. [VERIFIED: scripts/standalone-smoke.mjs:26-32] [VERIFIED: README.md:30-45]
- Opening the correction link with a different anonymous Firebase principal loses case access. Use the original browser and retain independent foreign-guest and unauthenticated assertions. [VERIFIED: src/lib/case-access.ts:12-26] [VERIFIED: src/lib/notice-store.ts:22-28] [VERIFIED: .planning/phases/04-follow-up-and-dashboard/04-UAT.md:14-24]
- The existing local visual trace deliberately pauses a run through interception. Only credit live-stage evidence from the deployed system with real route handling. Report emulator fault injection and historical provider probes with their actual execution environment. [VERIFIED: tests/ui-journey.spec.ts:106-119] [VERIFIED: .planning/phases/02-intake-and-document-processing/02-VERIFICATION.md:75-83]

## Validation Architecture

| Requirement | Command or observation | Current support |
| --- | --- | --- |
| RELEASE-01 | `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:runtime`; `node scripts/standalone-smoke.mjs` after a matching build; Cloud Build and browser smoke against the release URL | Local commands and standalone smoke exist. Add the release build and hosted tracer. |
| EVAL-01 | `npm run test:foundation`; deployed browser matrix through the normal UI, with authorized and isolated browser contexts | Emulator regression suite and chooser exist. Add byte-backed hosted matrix and exact assertions. |
| EVAL-02 | Phase 04.2 benchmark entry point with candidate origin/revision, retained traces and computed summary | Reconcile the command, data format and actual sample counts when the Phase 04.2 handoff lands. |
| EVAL-03 | `node scripts/smoke-phase2-cloud.mjs` under authorized setup as an optional provider preflight; persisted candidate run/attempt traces with provider usage metadata | Provider preflight and application adapters exist. The hosted usage matrix supplies release evidence. |
| EVAL-04 | `npm run test:foundation` for failure/retry regressions and three authorized inbox observations for delivery | Injected notice dispatch assertions exist. Inbox evidence awaits authorized configuration. |
| RELEASE-02 | Manual fresh-browser rehearsal and playback verification, with ffmpeg tooling available if needed | Capture from the confirmed candidate origin and verify the shared link. |

[VERIFIED: package.json:8-20] [VERIFIED: README.md:17-25,38-61] [VERIFIED: tests/seed-private-records.ts:1-24] [VERIFIED: .planning/phases/04-follow-up-and-dashboard/04-UAT.md:13-24]

Run lint/typecheck for changes, the emulator suites sequentially when they use shared ports, and the build/image smoke before cloud promotion. Use Node, Java and Chromium wherever the emulator browser suite runs. Require direct evidence for hosted correctness, isolation, token bounds and inbox behavior. Use one revision-scoped release report with Pass, Fail, or Not run per check, case/revision/run IDs, tool timings, expected and actual results, redacted artifacts, and reproduction steps. [VERIFIED: README.md:5-25] [Evaluation evidence](../../../evals.md#evidence-and-release-criteria)

## Security Domain

| Area | Verify at the candidate boundary |
| --- | --- |
| Authentication, session and access control | Valid anonymous Firebase token for the originating browser, denial for fresh foreign guest and missing auth, no direct private object access, read-only procurement and private/no-store responses. [VERIFIED: src/lib/firebase-server.ts:73-116] [VERIFIED: src/lib/case-access.ts:12-26,85-137] |
| Validation and integrity | Upload and recovery use the authorized object, page and generation. Validate source references and model candidates, preserve atomic revision ordering and notice deduplication, and collect masked timings and message copies. [VERIFIED: README.md:41-51] [VERIFIED: src/lib/notice-store.ts:41-81] [Evaluation criteria](../../../evals.md#evidence-and-release-criteria) |
| Cloud identity and secrets | Use distinct build/runtime identities, signing scope on the runtime signer, private bucket IAM, and secret-version references in deployment configuration. [CITED: https://docs.cloud.google.com/run/docs/securing/service-identity] [CITED: https://docs.cloud.google.com/run/docs/configuring/services/secrets] [CITED: https://docs.cloud.google.com/storage/docs/access-control/signing-urls-with-helpers] |

## Open execution inputs

1. Confirm the authorized GitHub repository and trusted release ref, Cloud project and service, stable origin and ingress policy, region, registry, Firebase Web settings and private bucket, runtime identity, Document AI version, and available model quota. The prior isolated probe is a lead for reusing approved resources. [VERIFIED: .planning/phases/02-intake-and-document-processing/02-VERIFICATION.md:75-83]
2. Consume the completed Phase 04.2 handoff with baseline/post-change measurements, traces, fixture versions, cache/concurrency behavior, and remaining misses. Incorporate any runtime or test-interface changes before finalizing candidate commands. [VERIFIED: .planning/ROADMAP.md:157-177] [Phase 04.2 context](../04.2-system-design-and-performance/04.2-CONTEXT.md)
3. Confirm explicit authorization for the exact HTTPS sender origin, verified Resend sender and controlled mailbox and coordinate access to timestamped receipts. Mark live checks Not run until available. [VERIFIED: .planning/phases/04-follow-up-and-dashboard/04-UAT.md:13-24,35-37]

## Sources and confidence

Repository contracts were checked against the named files after Graphify discovery. External references above are current primary documentation from Google Cloud, Firebase, Next.js and Resend. Project-specific permissions, live provider response and current runtime capacity remain execution checks. Recheck provider availability and authorization at deployment.

- [Cloud Build GitHub repository setup](https://docs.cloud.google.com/build/docs/automating-builds/github/connect-repo-github?generation=2nd-gen) [Cloud Build deployment to Cloud Run](https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run) [Cloud Run service identity](https://docs.cloud.google.com/run/docs/securing/service-identity)
- [Firebase anonymous authentication](https://firebase.google.com/docs/auth/web/anonymous-auth) [Cloud Storage URL signing](https://docs.cloud.google.com/storage/docs/access-control/signing-urls-with-helpers) [Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables)
- [Document AI IAM](https://docs.cloud.google.com/document-ai/docs/access-control/iam-roles) [Gemini model definition](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash-lite) [Gemini usage metadata](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/rest/v1/GenerateContentResponse)
- [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction) [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)
