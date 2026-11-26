---
phase: 04-follow-up-and-dashboard
plan: "03"
provides: [guest-scoped-procurement-list, status-filters, live-case-read-model]
requirements-completed: [VIEW-02]
---

# 04-03 execution summary

Procurement lists the current guest’s submitted cases with supplier, status, saved reason, revision and last run. Search matches supplier names and case IDs without case sensitivity, and the status filter uses the saved business decision. The visible list and case detail refresh every two seconds and preserve the filter, the latest saved decision and explicit historical selection.

The emulator-backed browser test passed after correcting its select and post-navigation locators. The test exercised multiple records, search and status filters, Pending while a new revision processed, Approved without a reload, historical reason, and a second guest with no access. Procurement issued no mutation requests. Implementation `f31cf04` and `2145b10`.
