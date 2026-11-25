---
phase: 01-foundation-and-access
plan: "03"
subsystem: access
requires: [01-02]
provides: [owned-case-reads, private-file-delivery, procurement-workspace]
affects: [01-04, 02]
requirements-completed: [AUTH-02]
---

# 01-03 execution summary

Both portals use the same anonymous browser identity. The vendor saves and reopens a draft. Procurement displays one owner-scoped submitted case or the empty-state link, and can inspect the vendor’s bookmarked draft. The interfaces distinguish an unavailable case from a transient connection failure.

Emulator-backed Chromium checks covered same-browser concurrent entry, reload, independent and revoked principals, missing and wrong-parent resources, and unsupported procurement mutations. Both direct data-service reads were denied. Owner file bytes matched the seed. The shared HTTP file handler issued exactly one V4 read signing call during interleaved owner, foreign and wrong-parent requests, with a five-minute expiry. Live IAM verification belongs to Phase 5.

Implementation commit `7418b9c`.

