---
phase: quick-261130-tgs
plan: 01
subsystem: intake-recovery
tags: [document-ai, vertex-ai, gemini, retry, logging, playwright]

requires:
  - phase: 02-document-intake-and-evidence-extraction
    provides: cloudRecoveryProviders, processIntakeRun, RecoveryTimeout
provides:
  - Sanitized googleJson error handling with ProviderHttpError and safeCauseCode
  - Single bounded 350ms retry inside Document AI result.ocr within 12,000ms budget
  - Redacted console.error JSON diagnostics in runOcr and runModel catch blocks
  - Unit tests in tests/recovery-providers.spec.ts
affects: [intake-recovery, cloud-run-logging, document-ai-ocr]

actuals:
  tokens: 8582
  tasks: 2
  commits: 0
  plan_head_before: 893437492388b996304b8b01e85313cb6561c56f
  plan_head_after: 893437492388b996304b8b01e85313cb6561c56f

tech-stack:
  added: []
  patterns:
    - "Bounded single retry on transient HTTP 429/5xx and socket errors within a shared deadline"
    - "Structured JSON error logging with strict allowlisted fields (provider, state, message, string cause.code)"

key-files:
  created:
    - tests/recovery-providers.spec.ts
  modified:
    - src/lib/recovery-providers.ts
    - src/lib/intake-recovery.ts

key-decisions:
  - "Recognize DOMException TimeoutError in addition to signal.aborted in googleJson catch so aborted/timed-out fetches consistently throw RecoveryTimeout"
  - "Leave commits uncommitted per sequential quick-task orchestrator handoff"

patterns-established:
  - "googleJson strips upstream request configs, bearer tokens, and response bodies before rethrowing"
  - "logRecoveryProviderError emits single-line JSON with only provider, state, message, and optional string code"

requirements-completed:
  - DOC-02
  - DOC-03
  - DOC-04
  - EVAL-03

coverage:
  - id: D1
    description: "googleJson strips credentials, request payloads, and response bodies while preserving safe HTTP status or fetch error code"
    requirement: DOC-02
    verification:
      - kind: unit
        ref: "tests/recovery-providers.spec.ts#result.ocr caps at 1 retry on repeated 503 and strips credentials and bodies from errors"
        status: pass
    human_judgment: false
  - id: D2
    description: "Document AI result.ocr retries at most once after ~350ms within its 12,000ms deadline on transient 429/5xx/ECONNRESET/ETIMEDOUT errors and never retries 4xx or RecoveryTimeout"
    requirement: DOC-03
    verification:
      - kind: unit
        ref: "tests/recovery-providers.spec.ts#result.ocr retries once after ~350ms on transient 429, 503, and socket errors"
        status: pass
      - kind: unit
        ref: "tests/recovery-providers.spec.ts#result.ocr does not retry 4xx client errors or RecoveryTimeout"
        status: pass
    human_judgment: false
  - id: D3
    description: "Gemini result.model.count and result.model.generate never retry on 429 or 503, preserving <= 2 generation calls per run"
    requirement: DOC-04
    verification:
      - kind: unit
        ref: "tests/recovery-providers.spec.ts#result.model.count and result.model.generate never retry on 429 or 503"
        status: pass
    human_judgment: false
  - id: D4
    description: "runOcr and runModel catch blocks emit redacted console.error JSON lines via logRecoveryProviderError"
    requirement: EVAL-03
    verification:
      - kind: unit
        ref: "tests/recovery-providers.spec.ts#logRecoveryProviderError emits redacted JSON lines without payload, PII, or tokens"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-11-30
status: complete
---

# Quick Task 261130-tgs: Fix Document AI Runtime Recovery Summary

**Sanitized Google Cloud provider errors, added a single bounded 350ms transient retry for Document AI OCR within its 12,000ms deadline, preserved zero-retry Gemini call budgets, and logged redacted JSON diagnostics on recovery failures.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-11-30T15:46:31Z
- **Completed:** 2026-11-30T15:50:55Z
- **Tasks:** 2
- **Files modified:** 3 (2 modified, 1 created)

## Accomplishments
- Hardened `googleJson` in `src/lib/recovery-providers.ts` to wrap `getToken()` and `fetch(...)` inside the `try` block, throw `ProviderHttpError` without reading upstream error bodies, normalize timeouts (`signal.aborted` / `TimeoutError`) to `RecoveryTimeout`, and strip raw Gaxios/undici configs and payloads when wrapping other errors.
- Added `isTransientOcrError` and a single bounded 350ms retry inside `result.ocr` within its 12,000ms deadline for HTTP 429/5xx and `fetch failed` / `ECONNRESET` / `ETIMEDOUT`, while keeping `4xx`, `RecoveryTimeout`, and all `result.model` (`count`/`generate`) calls non-retried.
- Exported `logRecoveryProviderError` in `src/lib/intake-recovery.ts` and wired it into `runOcr`, `runModel` (`gemini-count`), and `runModel` (`gemini`) catch blocks so Cloud Run logs record `{ provider, state, message, code? }` with zero bytes, excerpts, emails, or tokens.
- Added `tests/recovery-providers.spec.ts` covering all 5 unit test scenarios and verified `playwright test`, `npm run lint`, `npm run typecheck`, and `npm run build` all pass.

## Task Commits

Left uncommitted in the working tree as instructed for orchestrator verification and commit.

## Files Created/Modified
- `src/lib/recovery-providers.ts` - `ProviderHttpError`, `safeCauseCode`, `isTransientOcrError`, hardened `googleJson`, and bounded single retry in `result.ocr`
- `src/lib/intake-recovery.ts` - `logRecoveryProviderError` helper and redacted `console.error` diagnostics in `runOcr` and both `runModel` catch blocks
- `tests/recovery-providers.spec.ts` - Unit tests for OCR transient retry, non-retry on 4xx/RecoveryTimeout/Gemini, credential/body stripping, and redacted `console.error` output

## Decisions Made
- Checked `error.name === "TimeoutError"` alongside `signal.aborted` and `error instanceof RecoveryTimeout` in `googleJson`'s `catch` block so both real `AbortSignal.timeout` aborts and mocked `DOMException("Timed out", "TimeoutError")` rejections produce `RecoveryTimeout`.
- Left all changes uncommitted (`commits: 0`) and skipped `STATE.md`/`ROADMAP.md` updates per orchestrator instructions.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Handled DOMException TimeoutError directly in googleJson catch**
- **Found during:** Task 1 (`src/lib/recovery-providers.ts`)
- **Issue:** `AbortSignal.timeout(12_000)` only sets `signal.aborted` after 12,000ms, so an immediate `DOMException("Timed out", "TimeoutError")` thrown by `fetch` (or test mocks) would not be classified as `RecoveryTimeout` if only `signal.aborted` were checked.
- **Fix:** Treated `error.name === "TimeoutError"` (for `Error` and `DOMException`) as `RecoveryTimeout` alongside `signal.aborted` and `error instanceof RecoveryTimeout`.
- **Files modified:** `src/lib/recovery-providers.ts`
- **Verification:** `tests/recovery-providers.spec.ts` test 3 ("result.ocr does not retry 4xx client errors or RecoveryTimeout") passed.

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Necessary for accurate `RecoveryTimeout` classification without blocking 12s in unit tests; no scope creep.

## Issues Encountered
- Initial chained shell check used `&&` in Windows PowerShell 5.1, which rejected `&&` as a statement separator; re-ran using PowerShell `;` with `$LASTEXITCODE` guards and all checks passed.

## User Setup Required

None - no external service configuration required.

## Verification

- `npx --no-install playwright test tests/recovery-providers.spec.ts` — 5 passed (8.3s)
- `npm run lint` — exited 0
- `npm run typecheck` — exited 0
- `npm run build` — exited 0

## Self-Check: PASSED

- `src/lib/recovery-providers.ts` — FOUND
- `src/lib/intake-recovery.ts` — FOUND
- `tests/recovery-providers.spec.ts` — FOUND
- `.planning/quick/261130-tgs-fix-document-ai-runtime-and-package-spli/261130-tgs-SUMMARY.md` — FOUND
- Verification suite (`playwright test`, `lint`, `typecheck`, `build`) — PASSED
