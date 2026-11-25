---
phase: 01-foundation-and-access
plan: "01"
subsystem: foundation
requires: []
provides: [locked-dependencies, local-firebase-suite]
affects: [01-02, 01-03]
requirements-completed: []
completed: 2026-11-26
---

# 01-01 execution summary

Installed the 23 previously approved pins and committed the npm lockfile. The Node runner starts the demo project’s Auth, Firestore and Storage emulators on loopback, checks the project and endpoints, and propagates browser test failures. Both data services deny direct client reads and writes.

`npm run check:local` reached all three emulators and verified a denied Firestore read. The installed Chromium browser matches the locked Playwright version. npm emitted Node engine warnings for transitive Firebase packages on Node 22.23.2. No direct package pins were changed.

Implementation commit `e35285e`.

