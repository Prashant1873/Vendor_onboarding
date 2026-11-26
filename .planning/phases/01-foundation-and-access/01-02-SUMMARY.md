---
phase: 01-foundation-and-access
plan: "02"
subsystem: authentication
requires: [01-01]
provides: [guest-bootstrap, transactional-drafts, standalone-runtime]
affects: [01-03]
requirements-completed: [BASE-01, AUTH-01]
verification: container-smoke-passed
status: complete
---

# 01-02 execution summary

The browser restores Firebase Anonymous Auth under an origin-local Web Lock. The vendor route verifies the bearer token and provider, then uses a Firestore transaction to maintain one active draft per UID. Chromium with the real emulators verified same-browser concurrency, reload, distinct isolated principals, and recovery when storage or Web Locks are unavailable.

All three runtime tests passed. The production configuration rejects emulator settings and the production Admin verifier rejected an actual unsigned Auth emulator token. The standalone build bound to `0.0.0.0:8087`, returned 200 for `/vendor`, and returned 401 for the unauthenticated draft API.

Cloud Build built the tracked application from `788dc44` as a Linux amd64 image. The container ran Next.js as `node` (UID 1000), listened on `0.0.0.0:8087`, and returned the expected 200 and 401 responses. The test ran inside the build worker. The [README](../../../README.md) has the local equivalent. Implementation commit `8c42cf6`. [Cloud Build logs](https://console.cloud.google.com/cloud-build/builds/1366e6ee-352e-48c1-88f9-66f2e6927bc6?project=sage-513009)

