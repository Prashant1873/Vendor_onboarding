---
phase: 01-foundation-and-access
verified: "2026-11-26T04:57:04Z"
status: passed
score: 4/4 phase requirements fully verified
behavior_unverified: 0
covered_digest: v4:sha256:ec64fb6ad4951e304d20cbbf5408c87cf43af99863ff7dea8bad9358ebdddab9
covered_files:
  - .dockerignore
  - playwright.config.ts
  - postcss.config.mjs
  - eslint.config.mjs
  - tsconfig.json
  - public/document-stack.webp
  - README.md
  - THIRD_PARTY_NOTICES.md
  - .planning/phases/01-foundation-and-access/01-01-PLAN.md
  - .planning/phases/01-foundation-and-access/01-02-PLAN.md
  - .planning/phases/01-foundation-and-access/01-03-PLAN.md
  - .planning/phases/01-foundation-and-access/01-04-PLAN.md
  - .planning/phases/01-foundation-and-access/01-05-PLAN.md
  - .planning/phases/01-foundation-and-access/01-01-SUMMARY.md
  - .planning/phases/01-foundation-and-access/01-02-SUMMARY.md
  - .planning/phases/01-foundation-and-access/01-03-SUMMARY.md
  - .planning/phases/01-foundation-and-access/01-04-SUMMARY.md
  - .planning/phases/01-foundation-and-access/01-05-SUMMARY.md
  - Dockerfile
  - firebase.json
  - firestore.rules
  - next.config.ts
  - package-lock.json
  - package.json
  - scripts/local.mjs
  - scripts/runtime-contract.test.mjs
  - scripts/standalone-smoke.mjs
  - src/app/[workspace]/cases/[caseId]/page.tsx
  - src/app/api/cases/[caseId]/files/[fileId]/route.ts
  - src/app/api/cases/[caseId]/route.ts
  - src/app/api/cases/[caseId]/runs/[runId]/route.ts
  - src/app/api/procurement/case/route.ts
  - src/app/api/vendor/draft/route.ts
  - src/app/fonts/DepartureMono-LICENSE.txt
  - src/app/fonts/DepartureMono-Regular.woff2
  - src/app/fonts/IBMPlexMono-LICENSE.txt
  - src/app/globals.css
  - src/app/layout.tsx
  - src/app/page.tsx
  - src/app/procurement/page.tsx
  - src/app/vendor/page.tsx
  - src/components/document-stack.tsx
  - src/components/stack-geometry.ts
  - src/components/ui.tsx
  - src/components/wireframe-object.tsx
  - src/components/workspace-entry.tsx
  - src/lib/case-access.ts
  - src/lib/file-delivery.ts
  - src/lib/firebase-server.ts
  - src/lib/guest-client.ts
  - storage.rules
  - tests/file-access.spec.ts
  - tests/guest-draft.spec.ts
  - tests/owned-case-run.spec.ts
  - tests/seed-private-records.ts
  - tests/welcome.spec.ts
  - tests/workspace-ui.spec.ts
  - tests/workspaces.spec.ts
  - tests/zoom.spec.ts
---

# Phase 1 verification

All five implemented plans passed their acceptance checks. The remaining Linux image check for Plan 01-02 passed on Cloud Build against application source commit `788dc44`.

| Requirement | Evidence | Result |
| --- | --- | --- |
| BASE-01 | The Next.js standalone server passed locally. Cloud Build compiled the Linux amd64 image and ran it as `node` (UID 1000) on `0.0.0.0:8087`. The vendor page returned 200 and the unauthenticated draft API returned 401. | Passed |
| AUTH-01 | Browser tests created one verified anonymous principal across simultaneous tabs, reopened a persisted draft, retried a failed sign-in and handled a 401 with one forced token refresh. New isolated contexts received distinct principals. D-01 governs guest entry. | Passed |
| AUTH-02 | Emulator-backed case, run and file tests checked owner, foreign, missing, mismatched and revoked-session paths. An owner received the fixture bytes. The signing seam recorded exactly one canonical V4 owner read with a five-minute expiry. Direct client reads were denied. | Passed |
| UI-01 | Both role links, responsive navigation, visible focus, 44 px controls, graphics fallback and reduced motion passed in Chromium at 390, 768 and 1440 px. An actual 200% tab zoom exercised both workspaces and case recovery. Mobile and desktop screenshots were inspected. | Passed |

## Commands and results

| Command | Result |
| --- | --- |
| `npm run check:local` | All three loopback emulators reached. Firestore returned 403 for an unauthenticated read. |
| `npm run test:runtime` | 3 passed, including rejection of a real unsigned emulator ID token by the production Admin verifier. |
| `npm run test:foundation` | 18 passed in Chromium against Auth, Firestore and Storage. |
| `npm run lint` and `npm run typecheck` | Both exited 0. |
| `npm run build` and `node scripts/standalone-smoke.mjs` | Production compilation, route generation, standalone startup and both HTTP checks passed. |
| Cloud Build `docker build` and container smoke | Built the Linux amd64 image and asserted its server UID, address, assigned port, and both HTTP responses inside the build worker. Cloud Build status `SUCCESS`. [Build logs](https://console.cloud.google.com/cloud-build/builds/1366e6ee-352e-48c1-88f9-66f2e6927bc6?project=sage-513009) |

The tested palette gives a 6.15:1 ratio for dark text on the primary action and 5.50:1 for the pink focus ring against a panel. The original lockfile retains all 23 approved pins. npm emitted Node engine warnings for transitive Firebase packages on the project's Node 22 runtime.

The [local setup and Docker commands](../../../README.md) reproduce these checks. Production Firebase provisioning, live private-bucket IAM and deployment are scheduled for Phase 5.

## Shared code regression after Phase 2

The latest Linux amd64 image booted as `node` (UID 1000) on `0.0.0.0:8087`, returned 200 for `/vendor` and 401 for the unauthenticated draft API, and served the staged OCR worker assets. The browser regression checks covered the existing guest, access, file, workspace and welcome flows. The three runtime tests again passed, including rejection of an unsigned emulator ID token by production Admin. [Cloud Build regression](https://console.cloud.google.com/cloud-build/builds/b6a2a077-e74c-46ce-bf18-20cc04d10f02?project=ps2-vendor-demo-5b47f92e)
