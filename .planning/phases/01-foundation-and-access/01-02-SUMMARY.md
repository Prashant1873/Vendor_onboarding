---
phase: 01-foundation-and-access
plan: "02"
subsystem: authentication
requires: [01-01]
provides: [guest-bootstrap, transactional-drafts, standalone-runtime]
affects: [01-03]
requirements-completed: [AUTH-01]
verification: container-smoke-pending
status: blocked
---

# 01-02 execution summary

The browser restores Firebase Anonymous Auth under an origin-local Web Lock. The vendor route verifies the bearer token and provider, then uses a Firestore transaction to maintain one active draft per UID. Chromium with the real emulators verified same-browser concurrency, reload, distinct isolated principals, and recovery when storage or Web Locks are unavailable.

All three runtime tests passed. The production configuration rejects emulator settings and the production Admin verifier rejected an actual unsigned Auth emulator token. The standalone build bound to `0.0.0.0:8087`, returned 200 for `/vendor`, and returned 401 for the unauthenticated draft API.

The multi-stage Node 22 Dockerfile selects the non-root `node` user. The image build could not reach the Docker engine on this Windows host. Image build and boot remain an open acceptance check. The [README](../../../README.md) contains the exact build and run commands. Implementation commit `8c42cf6`.

