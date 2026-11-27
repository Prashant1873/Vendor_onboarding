---
phase: "05"
slug: deployment-and-evaluation
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-11-27"
---

# Phase 5 validation strategy

Use the repository's Node 22 toolchain, Playwright Chromium, Firebase emulator suites and standalone image smoke. Follow the evaluation plan for release thresholds, the expected result schema and retained evidence. [Evaluation plan](../../../evals.md)

| When | Checks |
| --- | --- |
| Each task that changes source or build configuration | Run `npm run lint` and `npm run typecheck`. Run the targeted check specified by the plan. |
| Before Cloud Run candidate promotion | Run `npm run test:runtime`, `npm run test:foundation`, `npm run build` and `node scripts/standalone-smoke.mjs` in their documented environments. Run the two emulator suites sequentially. |
| On the authorized candidate and final evaluator origin | Use `PS2_RELEASE_LIVE=1` and `PS2_TEST_ORIGIN` set to the approved HTTPS origin for the hosted Playwright checks. Add `PS2_RELEASE_BENCH=1` for timings. Require the planned passes with zero skips, clear the opt-in for emulator checks, and record the image digest, revision and effective configuration for each evidence set. |

## Verification and retained evidence

| Task | Requirements | Evidence to retain |
| --- | --- | --- |
| 05-01, approved browser smoke | RELEASE-01 | Cloud Build trigger, Git SHA, build ID, image digest, Cloud Run revision, service origin and rollback target if one exists. HTTP smoke and fresh-guest browser trace through the normal happy path, both views, the Run Log and exact source page. |
| 05-01, provider timing boundaries | EVAL-02 | Measure around each provider call with a monotonic clock, including failure and timeout paths. Record verification of the reused Phase 04.2 spans or narrowly added instrumentation. If the image changes, rerun the hosted approved sample and record the new digest and revision. |
| 05-01, hosted case boundary | RELEASE-01 | Second-guest and unauthenticated denial, signed upload preflight, exact generation read, private bucket access and packaged OCR assets. Omit credentials and signed URLs from retained evidence. |
| 05-02, fixture manifest | EVAL-01, EVAL-03 | Independent expected outcome, blocker, action, source and tools with input bytes or generation instructions. The native happy-path run shows its saved decision and zero Gemini usage. |
| 05-02, correctness and recovery | EVAL-01, EVAL-03 | Hosted results for all four edges and supplemental provider cases, with both fallback variants, the corrected revision, zero-Gemini deterministic traces and grounded bounded-Gemini recovery. Retain isolated model-disabled and labeled injected regressions with their actual configuration. |
| 05-02, timings | EVAL-02 | Warm and cold timings, retries, p50, p95, max and counts against published targets, linked to sanitized source measurements and the Cloud Run revision. |
| 05-03, controlled delivery | EVAL-02, EVAL-04 | Three observed inbox arrivals against 60 seconds. Record Resend attempt durations separately, with retries, failures, sample count and p95 against 5 seconds. Match saved status, reason and action to masked messages. Verify deduplication, no correction email for Approved, failure handling, and authorized and isolated case links. |
| 05-03, rehearsal and links | RELEASE-02 | Open the final origin and recording from the evaluator's viewing context. Check that both workspaces agree and the recording shows the required decisions within five minutes. |

## Execution prerequisites

- Phase 04.2 must hand off the verified benchmark inputs, commands, configuration and regression results. Adapt the measurement contracts for the hosted candidate. Record local injected observations and deployed provider observations with their respective environments. [Phase 04.2 context](../04.2-system-design-and-performance/04.2-CONTEXT.md)
- Confirm the authorized GitHub release ref, Cloud Run target and intended evaluator access. Confirm the HTTPS origin, sender and inbox before live email checks. Use candidate revisions with documented configuration and retain the final origin smoke evidence after promotion. [Phase 4 UAT](../04-follow-up-and-dashboard/04-UAT.md)
- Mark each result **Pass**, **Fail**, or **Not run**. Record how a timing miss affects the demo. Resolve incorrect outcomes, authorization failures, unsupported decisions, stale overwrites, duplicate delivery and unresolved required live checks before treating the release as verified. [Release criteria](../../../evals.md#evidence-and-release-criteria)
