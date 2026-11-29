# Release evaluation

Chromium drove the public Cloud Run application through anonymous Firebase sign-in, normal evidence selection, signed uploads, review, submission, saved decisions, and Procurement. The matrix uses fixture `ps2-release-v1`, rules `ps2-demo-v1`, and simulated registry and bank snapshot `ps2-fictional-v1`. The main suite ran on `ps2-vendor-00001-2rs`. The model-disabled check used a zero-traffic revision with the same image and Document AI settings. The promoted revision `ps2-vendor-00005-rfr` adds redacted timing logs. Its five final-origin access and correctness checks passed, including native PDF, live Document AI, and grounded Gemini. [Fixtures](../../../tests/release-fixtures.ts) · [Deployment](05-DEPLOYMENT.md) · [Evaluation plan](../../../evals.md)

| Fixture | Expected and observed | Trace evidence | Result |
| --- | --- | --- | --- |
| Complete native PDFs | Approved. All applicable supplier, invoicing and bank checks passed. | PDF.js, signed upload, page 1 of the PAN, no notice, zero Gemini requests and tokens. | Pass |
| Known-layout browser scan | Approved. | Tesseract read the bank scan, page 1. Zero Document AI or Gemini calls. | Pass |
| Recoverable bank scan | Approved. | Browser OCR marked page 1 unreadable, then Document AI recovered the bank values. Zero Gemini calls. | Pass |
| Blank bank scan | Pending. The account number could not be established. Request clearer evidence or a readable bank letter. | Document AI left page 1 unresolved. The finding refers to that exact generation and page. Zero Gemini calls. | Pass |
| Cheque without printed holder | Pending. Request a bank letter with the holder, account number and IFSC. Replacement resolves the same case to Approved. | First and revised evidence are both accessible under their own immutable revisions. Zero Gemini calls on both runs. | Pass |
| Wrong GST registration | Pending. Request the intended registration certificate or a correction to invoicing details. | A structurally valid declared GSTIN disagrees with the GST REG-06. The finding cites its page 1. Zero Gemini calls. | Pass |
| Confirmed unrelated beneficiary | Rejected. Request a verified supplier account. | A page-1 bank letter and the simulated unrelated beneficiary result support the blocker. Zero Gemini calls. | Pass |
| Readable unfamiliar bank layout | Approved. | One Gemini token count and one generation. The result recovered the holder from the exact `Account Title` line on page 1, and TypeScript validated the candidate. | Pass |

The two model-disabled tests passed. Disabling Gemini preserved the same Pending reason for wrong GST registration. The unfamiliar-layout account holder remained unresolved and the case stayed Pending. The case-isolation smoke denied foreign reads and mutations, verified the signed upload and exact evidence generation, and denied access to the unsigned object. Chromium opened each approved smoke case in its own Vendor and Procurement views with the corresponding persisted Run Log. [Hosted smoke](../../../tests/release-smoke.spec.ts) · [Hosted matrix](../../../tests/release-evaluation.spec.ts)

The local foundation suite passed 60 tests. Injected failures covered invalid excerpts and evidence scope, timeouts, call budgets, stale revision publication, concurrent notice claims, retry, and deduplication. The hosted suite used actual recovery services. The controlled Resend check separately matched three observed Gmail receipts to durable verdicts and exact case links. [Inbox verification](05-INBOX-UAT.md) · [Phase 04.2 performance handoff](../04.2-system-design-and-performance/04.2-VERIFICATION.md)

## Hosted timings

The initial evaluator revision ran six sequential warm-browser samples and one cold-browser sample per path, 21 total. Each run used a fresh case. The decision clock starts at file selection and stops when the real status and reason render. The acknowledgement interval starts at submit. The warm p95 values below are also the observed maxima at this sample size. The dashboard figures are approximate and compare the local observer with Firestore timestamps. A separate HTTP-date sample placed the local clock within roughly one second of the Google frontend clock. [Raw samples and summary](evidence/)

| Path | Decision p50 / p95 | Decision target | Acknowledgement p95 | Procurement freshness p95 | Cold browser decision |
| --- | --- | --- | --- | --- | --- |
| Native PDF | 13.02 / 13.33 s | ≤15 s, pass | 0.64 s | 1.90 s, approximate | 15.76 s |
| Browser OCR | 13.57 / 14.06 s | ≤35 s, pass | 0.57 s | 1.39 s, approximate | 19.75 s |
| Document AI fallback | 16.71 / 16.88 s | ≤60 s, pass | 0.64 s | 1.36 s, approximate | 22.24 s |

Separate Cloud Run system logs on `ps2-vendor-00005-rfr` measured startup to TCP readiness at 1.23 s for deployment and 1.59 s for an autoscaled instance. Five exact finalization transaction spans measured 75 ms p50 and 81 ms p95. [Redacted finalization evidence](evidence/final-decision-writes.json)

| Tool | Observed p95 or exact call | Proposed target | Result |
| --- | --- | --- | --- |
| PDF.js probe | ≤38 ms across the three warm path summaries | 2 s per page | Pass |
| Tesseract recognition | ≤1.10 s across the warm OCR paths | 12 s per page | Pass |
| Cloud Storage upload | ≤3.40 s across the three warm path summaries | 5 s per file | Pass |
| Document AI | 1.32 s p95 across six warm fallback observations. Final revision check took 1.20 s. | 12 s per attempt | Pass |
| Gemini token count / generation | 75 ms / 634 ms on the final revision. Generation reported 151 input + 46 generated = 197 tokens. The separate count estimate was 151 tokens. | 10 s per call and 6,000 total generation tokens per run | Pass |
| Deterministic rules | ≤1 ms across the three warm path summaries | 250 ms | Pass |
| Firestore finalization | 81 ms p95 across five final-revision observations | 1 s | Pass |
| Resend | 275 ms p95 across three controlled attempts | 5 s | Pass |

All initial timing test workloads passed, and the final revision reproduced the app’s approval, live recovery, and ownership outcomes. The warm latency sample is smaller than the 20-per-path target, so the reported percentiles describe this run. [Timing summary](evidence/timing-summary.json) · [Final Gemini trace](evidence/final-gemini-grounding.json)
