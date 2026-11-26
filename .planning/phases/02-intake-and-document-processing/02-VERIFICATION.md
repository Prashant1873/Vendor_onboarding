---
phase: 02-intake-and-document-processing
verified: "2026-11-26T04:59:11Z"
status: passed
score: 7/7 phase requirements verified
behavior_unverified: 0
covered_digest: v4:sha256:d6b3df7ddc5be6ac69b3ef16c689d541ae4e82982459bdfab3a26d1d4eed00a2
covered_files:
  - .dockerignore
  - .gitignore
  - .planning/phases/02-intake-and-document-processing/02-CONTEXT.md
  - .planning/phases/02-intake-and-document-processing/02-RESEARCH.md
  - .planning/phases/02-intake-and-document-processing/02-SECURITY.md
  - .planning/phases/02-intake-and-document-processing/02-UAT.md
  - .planning/phases/02-intake-and-document-processing/02-UI-SPEC.md
  - .planning/phases/02-intake-and-document-processing/02-VALIDATION.md
  - .planning/phases/02-intake-and-document-processing/COVERAGE.md
  - Dockerfile
  - README.md
  - THIRD_PARTY_NOTICES.md
  - UI_SPEC.md
  - eslint.config.mjs
  - firebase.json
  - firestore.rules
  - package-lock.json
  - package.json
  - scripts/local.mjs
  - scripts/smoke-phase2-cloud.mjs
  - scripts/stage-ocr.mjs
  - src/app/api/cases/[caseId]/files/[fileId]/route.ts
  - src/app/api/cases/[caseId]/intake/route.ts
  - src/app/api/cases/[caseId]/runs/[runId]/recover/route.ts
  - src/app/api/cases/[caseId]/runs/[runId]/route.ts
  - src/app/api/cases/[caseId]/submit/route.ts
  - src/app/globals.css
  - src/components/intake-run.tsx
  - src/components/vendor-desktop.tsx
  - src/components/vendor-intake.tsx
  - src/components/workspace-entry.tsx
  - src/lib/browser-evidence.ts
  - src/lib/case-access.ts
  - src/lib/evidence-fields.ts
  - src/lib/file-delivery.ts
  - src/lib/firebase-server.ts
  - src/lib/guest-client.ts
  - src/lib/intake-model.ts
  - src/lib/intake-recovery.ts
  - src/lib/intake-revision.ts
  - src/lib/intake-server.ts
  - src/lib/recovery-providers.ts
  - src/lib/recovery-store.ts
  - src/lib/sample-evidence.ts
  - storage.rules
  - tests/intake-fixture.ts
  - tests/intake.spec.ts
  - tests/zoom.spec.ts
---

# Phase 2 verification

All seven plans are implemented in `9c2bd13`. Chromium exercised the full vendor journey against the Firebase emulators. Live isolated probes used the same Google provider adapters with synthetic evidence in `ps2-vendor-demo-5b47f92e`.

| Requirement | Evidence | Result |
| --- | --- | --- |
| INTAKE-01 | Company and proprietor folders, local file selection, partial batch recovery, GST and supporting trade-name requirements, field conflicts, and persisted corrections. | Passed |
| INTAKE-02 | Case-owned upload tickets and finalization, owner/foreign checks, immutable retry, and private source reads. Real browser V4 PUT exercised exact-length enforcement, CORS, overwrite denial, and the generation-bound response. | Passed |
| INTAKE-03 | Concurrent submissions produced one immutable revision and run. An identical replay returned the same IDs, and a different payload was rejected. A reload restored submitted values and original provenance. | Passed |
| DOC-01 | The PDF.js worker read a native PDF. Tesseract read an image and scanned PDF and marked a blank image unreadable. Asset requests remained same-origin. | Passed |
| DOC-02 | Live Document AI read scanned page 2 and recovered the expected holder in 3,420 ms. A scoped injected timeout persisted once and left the page unresolved. | Passed |
| DOC-03 | Live Gemini 3.5 Flash-Lite returned the exact cited holder in 1,084 ms at 89 input and 40 generated tokens. Invalid or partial excerpts were rejected. | Passed |
| DOC-04 | Transactions enforced owner, active revision, file generation, page, and durable attempt and token budgets. Tests verified concurrent recovery, two-generation exhaustion, and unresolved outputs. | Passed |

## Commands and results

| Check | Result |
| --- | --- |
| `npm run test:foundation` | 24 passed in Chromium. Covers the Phase 1 regression paths and the six Phase 2 workflow checks, including mobile and actual 200% browser zoom. |
| `node --test scripts/runtime-contract.test.mjs` | 3 passed using the running Auth emulator. |
| `npm run lint`, `npm run typecheck`, `npm run build` | Passed. The standalone app served the public route, rejected the unauthenticated private route, and served the staged worker assets. |
| `node scripts/smoke-phase2-cloud.mjs` | Passed the real signed Storage, exact-page Document AI, and bounded Vertex checks against the separate demo project. |
| Linux Cloud Build regression | The image ran as non-root UID 1000 on port 8087 and served all four required worker asset URLs. [Build logs](https://console.cloud.google.com/cloud-build/builds/b6a2a077-e74c-46ce-bf18-20cc04d10f02?project=ps2-vendor-demo-5b47f92e) |

The signed Storage and provider probes were isolated from application deployment. Release Firebase configuration and end-to-end Cloud Run evaluation are scheduled for Phase 5. [Local and cloud smoke setup](../../../README.md#phase-2-evidence-smoke) · [Phase 2 UI contract](02-UI-SPEC.md)
