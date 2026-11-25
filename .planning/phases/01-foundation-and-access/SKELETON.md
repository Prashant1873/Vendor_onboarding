# Walking Skeleton — PS-2 Vendor Onboarding

**Phase:** 1  
**Generated:** 2026-11-25

## Capability Proven End-to-End

From the Vendor Portal, a guest can start a draft, reload the page, and continue the same draft. The browser obtains a Firebase Anonymous Auth ID token, the Next.js route verifies it, and Firestore persists and returns the draft.

## Architectural Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Framework | One Next.js App Router app with TypeScript, React, Tailwind and the Node runtime | Shares the shell and server-backed routes on one origin. |
| Data layer | Firestore Admin SDK with case owner UID; private Cloud Storage for evidence | Gives cases one authoritative ownership scope and keeps documents private. |
| Auth | Firebase Anonymous Auth with browser-local SDK persistence and verified bearer ID tokens | A guest can use both views or reopen a link in the same browser. An isolated context gets its own UID. |
| Deployment target | Cloud Run using Next.js standalone and Application Default Credentials (ADC) | Phase 1 proves the local emulator workflow and the image contract. Phase 5 provisions and publishes the live service through GitHub/Cloud Build. |
| Directory layout | `src/app` for pages and route handlers, `src/lib` for Firebase and ownership checks, `src/components` for shared UI, and `tests` for verification | Keeps protected access in the route-handler path and UI primitives shared. |

## Stack Touched in Phase 1

- [ ] Project scaffold with a lockfile, typecheck, lint and Playwright.
- [ ] `/vendor` opens from the same Next.js application as the workspace routes.
- [ ] The authenticated draft interaction writes to and reloads from Firestore.
- [ ] **Start application** reaches the real server write and the saved case is reachable after a reload.
- [ ] `npm run dev:local` runs the app with Firebase emulators and `npm run test:foundation` exercises the browser flow.

## Out of Scope

- Phase 2 owns **Upload Document**, **Vendor’s Desktop**, document processing and **Submit for review**.
- Phase 3 owns case checks and decisions. Phase 4 owns the full procurement list, run history, correction loop and notification workflow.
- Phase 5 owns production service provisioning, deployment and release evaluation.

## Subsequent Slice Plan

- Phase 2 — Choose evidence, review the populated application and submit it through the owned vendor case.
- Phase 3 — Evaluate the submitted evidence and persist a traceable decision.
- Phase 4 — Inspect decisions from procurement and reopen an owned case to address a correction request.
- Phase 5 — Publish the application and verify the end-to-end demo and release evidence.
