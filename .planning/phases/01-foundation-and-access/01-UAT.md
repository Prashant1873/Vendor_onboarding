---
status: testing
phase: 01-foundation-and-access
source: [01-02-SUMMARY.md, 01-VERIFICATION.md]
---

# Remaining Phase 1 acceptance check

## Current Test

Build the Docker image on a Linux container engine and boot it with `PORT=8087`. The image must use the non-root `node` user, return 200 for `/vendor`, and return 401 for an unauthenticated `/api/vendor/draft` request. The exact commands are in the [README](../../../README.md).

## Tests

### 1. Linux container build and boot

Expected: The image builds from the lockfile and the running container meets the HTTP, port and user checks above.

Result: Pending. The configured local Docker engine was unavailable. The host standalone server passed both HTTP checks on port 8087.
