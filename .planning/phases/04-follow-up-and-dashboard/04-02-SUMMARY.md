---
phase: 04-follow-up-and-dashboard
plan: "02"
provides: [persisted-run-timeline, in-app-run-log, revision-bound-evidence-preview]
requirements-completed: [VIEW-01]
---

# 04-02 execution summary

The owned run API projects receipt and milestone timestamps, measured browser page and upload timings when present, actual recovery attempts and skips, deterministic checks, and decision publication. Live timeline and Run Log render those same event IDs in the same order. Older snapshots can still render with missing timing labels.

Finding and event sources open a viewer that binds case, run, revision, file generation, and page on the server. The selected source and relevant saved excerpts follow the historical revision. Existing file downloads retain their behavior.

The browser verified native PDF event parity, a recorded Gemini skip, and the correct page preview. Emulator checks verified Document AI success and timeout events and the old cheque preview after replacement. A first isolated run of the prior happy-path test exceeded the 20-second assertion while compiling the cold development server route. Its rerun in the full regression suite passed. Implementation `b5bd1e9`.
