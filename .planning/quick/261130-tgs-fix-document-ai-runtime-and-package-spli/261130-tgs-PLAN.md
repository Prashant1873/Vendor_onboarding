---
phase: quick-261130-tgs
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/lib/recovery-providers.ts
  - src/lib/intake-recovery.ts
  - tests/recovery-providers.spec.ts
autonomous: true
requirements:
  - DOC-02
  - DOC-03
  - DOC-04
  - EVAL-03
estimate:
  tokens: 18000
  raw_tokens: 18000
  tasks: 2
  confidence: low
must_haves:
  truths:
    - "cloudRecoveryProviders throws errors containing only safe HTTP status (Provider returned HTTP ${status}) or safe fetch error code without credentials, request bodies, or response bodies."
    - "Document AI OCR (result.ocr) performs at most one bounded retry after ~350ms within its existing 12,000ms timeout budget solely on transient HTTP 429/5xx or transient network errors (fetch failed, ECONNRESET, ETIMEDOUT), never retrying 4xx client errors (400/401/403/404) or RecoveryTimeout."
    - "Gemini model recovery (result.model.count and result.model.generate) does not retry and preserves the strict <= 2 generation calls per run budget."
    - "runOcr and runModel catch blocks in intake-recovery.ts log a redacted console.error JSON line containing only provider, state (timeout or failed), and safe error summary (message plus string cause.code if present), with zero file bytes, extracted text, excerpts, emails, or tokens."
  artifacts:
    - path: "src/lib/recovery-providers.ts"
      provides: "Safe googleJson error sanitization and single bounded transient retry inside result.ocr"
    - path: "src/lib/intake-recovery.ts"
      provides: "Redacted console.error diagnostics in runOcr and runModel catch blocks"
    - path: "tests/recovery-providers.spec.ts"
      provides: "Unit test coverage for Document AI retry guard, non-retry on 4xx/timeout/Gemini, credential redaction, and redacted catch-block logging"
  key_links:
    - from: "src/lib/intake-recovery.ts"
      to: "src/lib/recovery-providers.ts"
      via: "runOcr and runModel invoke cloudRecoveryProviders and catch RecoveryTimeout or sanitized provider errors"
    - from: "tests/recovery-providers.spec.ts"
      to: "src/lib/recovery-providers.ts"
      via: "Imports cloudRecoveryProviders and RecoveryTimeout to verify bounded OCR retry and error sanitization"
    - from: "tests/recovery-providers.spec.ts"
      to: "src/lib/intake-recovery.ts"
      via: "Imports logRecoveryProviderError to verify redacted console.error output"
---

<objective>
Add redacted provider error logging and a single bounded transient retry guard for Document AI recovery, while keeping Gemini recovery call counts unchanged and all thrown/logged errors free of credentials, payloads, and PII.

Purpose: Eliminate blind Document AI failure states in Cloud Run logs and tolerate brief transient 429/5xx/socket glitches during OCR recovery without exceeding the existing timeout budget or relaxing Gemini's strict <= 2 generation call cap.
Output: Updated `src/lib/recovery-providers.ts` and `src/lib/intake-recovery.ts`, new unit suite `tests/recovery-providers.spec.ts`, and passing `lint`, `typecheck`, and `build` checks.
</objective>

<execution_context>
@~/.gemini/antigravity/gsd-core/workflows/execute-plan.md
@~/.gemini/antigravity/gsd-core/templates/summary.md
</execution_context>

<context>
@src/lib/recovery-providers.ts
@src/lib/intake-recovery.ts
@tests/intake.spec.ts
</context>

<tasks>

<task type="tracer" tdd="true">
  <name>Task 1: Sanitize provider errors, add bounded Document AI OCR retry, and log redacted recovery diagnostics</name>
  <files>src/lib/recovery-providers.ts, src/lib/intake-recovery.ts</files>
  <read_first>
    - src/lib/recovery-providers.ts
    - src/lib/intake-recovery.ts
  </read_first>
  <behavior>
    - googleJson never reads or attaches response bodies, request payloads, or bearer tokens on errors; non-OK HTTP responses throw ProviderHttpError with message `Provider returned HTTP ${response.status}` and numeric `status`; aborted timeouts throw `RecoveryTimeout`; other thrown errors (including token or fetch failures) are wrapped into a clean `Error` carrying only `error.message` and optional string `cause.code` (`{ cause: { code } }`), stripping raw Gaxios/undici config/response objects.
    - `result.ocr` enforces a single 12,000ms deadline across attempts: on a transient error (`ProviderHttpError` with status `429` or `500..599`, `cause.code` of `"ECONNRESET"` or `"ETIMEDOUT"`, or Error message matching `fetch failed`, `ECONNRESET`, or `ETIMEDOUT`) and with remaining budget `> 350` ms, sleeps 350ms and retries `request` once with the remaining timeout budget.
    - `result.ocr` never retries `4xx` client errors (`400`, `401`, `403`, `404`), `RecoveryTimeout`, or non-transient errors, and never retries more than once.
    - `result.model.count` and `result.model.generate` do not retry on any error, keeping the strict Gemini `<= 2` generation calls budget intact.
    - `runOcr` and both `runModel` (`gemini-count` and `gemini`) catch blocks in `src/lib/intake-recovery.ts` call an exported `logRecoveryProviderError(provider, state, error)` helper that emits via `console.error` a JSON line containing ONLY `provider`, `state` (`"timeout"` or `"failed"`), `message` (`error instanceof Error ? error.message : "unknown"`), and `code` (only when `(error as { cause?: { code?: unknown } })?.cause?.code` is a string).
  </behavior>
  <action>
    Update `src/lib/recovery-providers.ts`:
    1. Import `setTimeout as delay` from `"node:timers/promises"`.
    2. Add an internal `ProviderHttpError extends Error` class with `readonly status: number` whose constructor calls `super(\`Provider returned HTTP \${status}\`)`.
    3. Add helper `safeCauseCode(error: unknown): string | undefined` that reads `(error as { cause?: { code?: unknown } } | null)?.cause?.code` and returns it only when `typeof code === "string"`.
    4. Harden `googleJson`:
       - Wrap `getToken()` and `fetch(...)` inside the `try` block with `const signal = AbortSignal.timeout(timeout)`.
       - If `!token`, throw `new Error("Google Cloud credentials unavailable")`.
       - If `!response.ok`, throw `new ProviderHttpError(response.status)` immediately without reading `response.text()` or `response.json()`.
       - In `catch (error)`: if `signal.aborted` (or `error instanceof RecoveryTimeout`), throw `new RecoveryTimeout()`; if `error instanceof ProviderHttpError`, rethrow `error`; otherwise extract `message = error instanceof Error ? error.message : "Provider request failed"` and `code = safeCauseCode(error)` and throw `new Error(code ? \`\${message} (\${code})\` : message, code ? { cause: { code } } : undefined)` so no raw credentials, request configs, or response bodies escape.
    5. Add `isTransientOcrError(error: unknown): boolean`:
       - Return `false` if `error instanceof RecoveryTimeout`.
       - If `error instanceof ProviderHttpError`, return `error.status === 429 || (error.status >= 500 && error.status < 600)`.
       - Read `code = safeCauseCode(error)` and `message = error instanceof Error ? error.message : ""`.
       - Return `code === "ECONNRESET" || code === "ETIMEDOUT" || /\bfetch failed\b|ECONNRESET|ETIMEDOUT/i.test(message)`.
    6. Inside `result.ocr` ONLY (leaving `result.model.count` and `result.model.generate` untouched with single `request` calls):
       - Set `const ocrTimeoutMs = 12_000; const ocrRetryDelayMs = 350; const deadline = Date.now() + ocrTimeoutMs;`.
       - Construct the Document AI request payload once before calling `request`.
       - Attempt 1 calls `request(..., Math.max(1, deadline - Date.now()))`.
       - On catch: if `isTransientOcrError(error)` and `deadline - Date.now() > ocrRetryDelayMs`, `await delay(ocrRetryDelayMs)` and retry `request` once with `Math.max(1, deadline - Date.now())`; otherwise rethrow `error`.

    Update `src/lib/intake-recovery.ts`:
    1. Export `logRecoveryProviderError(provider: "document-ai" | "gemini-count" | "gemini", state: "timeout" | "failed", error: unknown)` which computes `message = error instanceof Error ? error.message : "unknown"`, `rawCode = (error as { cause?: { code?: unknown } } | null)?.cause?.code`, `code = typeof rawCode === "string" ? rawCode : undefined`, and calls `console.error(JSON.stringify({ provider, state, message, ...(code ? { code } : {}) }))`.
    2. In `runOcr`'s `catch (error)` block, compute `const state = error instanceof RecoveryTimeout ? "timeout" : "failed";`, call `logRecoveryProviderError("document-ai", state, error);`, and pass `state` to `finishAttempt`.
    3. In `runModel`'s `gemini-count` `catch (error)` block, compute `const state = error instanceof RecoveryTimeout ? "timeout" : "failed";`, call `logRecoveryProviderError("gemini-count", state, error);`, and pass `state` to `finishAttempt`.
    4. In `runModel`'s `gemini` `catch (error)` block, compute `const state = error instanceof RecoveryTimeout ? "timeout" : "failed";`, call `logRecoveryProviderError("gemini", state, error);`, and pass `state` to `finishAttempt`.
  </action>
  <verify>
    <automated>npm run typecheck</automated>
  </verify>
  <done>`src/lib/recovery-providers.ts` sanitizes provider errors and retries only `result.ocr` once after ~350ms on transient 429/5xx/network failures within the 12,000ms budget, and `src/lib/intake-recovery.ts` logs redacted `console.error` diagnostics in `runOcr` and `runModel` catch blocks.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Add unit tests for OCR retry guard, Gemini non-retry, and redacted diagnostics, and verify lint, typecheck, and build</name>
  <files>tests/recovery-providers.spec.ts</files>
  <read_first>
    - src/lib/recovery-providers.ts
    - src/lib/intake-recovery.ts
    - tests/intake.spec.ts
  </read_first>
  <behavior>
    - Test 1: `result.ocr` retries once (~350ms delay) on HTTP 429, HTTP 503, `fetch failed` + `ECONNRESET`, and `fetch failed` + `ETIMEDOUT`, returning extracted text when the retry succeeds.
    - Test 2: `result.ocr` caps at 1 retry (2 total fetch calls) when both attempts return HTTP 503 and throws `Provider returned HTTP 503` with zero leaked tokens/bodies.
    - Test 3: `result.ocr` does NOT retry (1 total fetch call) on HTTP 400, 401, 403, 404, or `RecoveryTimeout` (aborted timeout signal).
    - Test 4: `result.model.count` and `result.model.generate` do NOT retry (1 fetch call each) on HTTP 429 or HTTP 503.
    - Test 5: `logRecoveryProviderError` writes a JSON `console.error` line with ONLY `provider`, `state`, `message`, and optional string `code`, omitting non-string `cause.code`, using `"unknown"` for non-Error values, and never leaking bytes, text, excerpts, emails, or tokens.
  </behavior>
  <action>
    Create `tests/recovery-providers.spec.ts` using `@playwright/test` (`expect`, `test`) importing `cloudRecoveryProviders`, `RecoveryTimeout` from `../src/lib/recovery-providers` and `logRecoveryProviderError` from `../src/lib/intake-recovery`:
    1. Save and restore `process.env.PS2_DOCUMENT_AI_PROCESSOR_VERSION`, `process.env.PS2_GEMINI_MODEL`, `process.env.PS2_GEMINI_LOCATION`, `globalThis.fetch`, and `console.error` in `try/finally` blocks inside each test so tests are completely isolated.
    2. Use valid configuration strings matching the regexes in `cloudRecoveryProviders`:
       - `PS2_DOCUMENT_AI_PROCESSOR_VERSION = "projects/demo-ps2/locations/us/processors/abc123/processorVersions/pretrained-ocr-v2.0-2023-06-02"`
       - `PS2_GEMINI_MODEL = "gemini-3.5-flash-lite"`
       - `PS2_GEMINI_LOCATION = "us-central1"`
    3. Test transient OCR retries for HTTP `429`, HTTP `503`, and `TypeError("fetch failed", { cause: Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }) })` / `"ETIMEDOUT"`, asserting `calls === 2`, elapsed time `>= 300`, and returned Document AI text matches.
    4. Test exhausted OCR retry on consecutive HTTP `503` responses (asserting `calls === 2`, error message `Provider returned HTTP 503`, and absence of secret token `"secret-token-123"` or response body text in `error.message`).
    5. Test non-retryable OCR failures: HTTP `400`, `401`, `403`, `404`, and aborted signal (`DOMException("Timed out", "TimeoutError")` triggering `signal.aborted` -> `RecoveryTimeout`), asserting `calls === 1`.
    6. Test `result.model.count` and `result.model.generate` on HTTP `429` and `503`, asserting `calls === 1` so Gemini call counts never multiply via provider retry.
    7. Test `logRecoveryProviderError` across `"document-ai"`, `"gemini-count"`, and `"gemini"` for `RecoveryTimeout` (`state: "timeout"`), `Error` with string `cause.code` (`state: "failed"`), `Error` with numeric `cause.code` (omits `code`), and a raw object containing `bytes`/`text`/`email`/`token` fields (logs `message: "unknown"` with zero leaked fields).
    8. Run `npx playwright test tests/recovery-providers.spec.ts`, `npm run lint`, `npm run typecheck`, and `npm run build` and ensure all pass with exit code 0.
  </action>
  <verify>
    <automated>npx playwright test tests/recovery-providers.spec.ts && npm run lint && npm run typecheck && npm run build</automated>
  </verify>
  <done>`tests/recovery-providers.spec.ts`, `npm run lint`, `npm run typecheck`, and `npm run build` all pass without errors.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Cloud Run -> Document AI / Vertex AI | Server-side OAuth bearer tokens and untrusted vendor document bytes/transcripts cross outbound HTTPS boundaries |
| Catch blocks -> Cloud Logging (`console.error`) | Runtime provider errors are emitted to Cloud Run logs and must never expose PII, evidence content, or credentials |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-261130-01 | Information Disclosure | `googleJson` and `logRecoveryProviderError` | high | mitigate | Never read upstream error response bodies or log request headers/payloads/bytes/excerpts/emails/tokens; log only `provider`, `state`, safe `message`, and string `cause.code` |
| T-261130-02 | Denial of Service | `result.ocr` retry & `result.model` budget | medium | mitigate | Bound Document AI OCR to at most 1 retry after 350ms within the single 12,000ms deadline; prohibit retries on 4xx, `RecoveryTimeout`, and all Gemini calls |
| T-261130-SC | Tampering | npm dependencies | high | accept | No new npm packages introduced; uses Node 22 built-in `node:timers/promises` and existing dependencies |
</threat_model>

<verification>
1. `npx playwright test tests/recovery-providers.spec.ts` passes all unit tests covering OCR transient retry, non-retry on 4xx/RecoveryTimeout/Gemini, error sanitization, and redacted `console.error` diagnostics.
2. `npm run lint` passes with zero errors or warnings introduced.
3. `npm run typecheck` passes (`tsc --noEmit`).
4. `npm run build` completes a clean Next.js production build.
</verification>

<success_criteria>
- `src/lib/recovery-providers.ts` keeps `googleJson` free of credentials/request/response bodies, includes safe HTTP status or fetch error code in thrown errors, retries ONLY `result.ocr` at most once after ~350ms within the 12,000ms budget on `429`/`5xx`/`fetch failed`/`ECONNRESET`/`ETIMEDOUT`, never retries `4xx` or `RecoveryTimeout`, and leaves `result.model` call counts unchanged (`<= 2` Gemini generation calls).
- `src/lib/intake-recovery.ts` emits a redacted `console.error` JSON line in `runOcr` and `runModel` catch blocks containing ONLY `provider`, `state`, and safe error summary (`message` and optional string `code`).
- `tests/recovery-providers.spec.ts`, `npm run lint`, `npm run typecheck`, and `npm run build` all pass.
</success_criteria>

<output>
Create `.planning/quick/261130-tgs-fix-document-ai-runtime-and-package-spli/261130-tgs-SUMMARY.md` when done.
</output>
