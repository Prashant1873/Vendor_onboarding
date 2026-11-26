# PS-2 evaluations

## What must be true

The deployed workflow must take a synthetic Indian vendor submission, run the applicable checks, and assign **Approved**, **Pending**, or **Rejected** with traceable reasons. The vendor gets an in-app explanation and an email link for a non-approved decision. Procurement can inspect the same run, evidence, and revision history. The evaluation covers the software’s decisions, the tools it used, and the time a vendor waits for a result. [Project plan](PROJECT.md) · [Problem statement](Problem_statement.md) · [Zamp case study, pp. 2 and 4](asa-case-study.pdf#page=2)

## Fixture setup

- Use synthetic vendor profiles, PDF and image documents, and bank and registry reference records. Keep expected outcomes in a fixture manifest independently of the app’s generated output. Use a controlled inbox for live email checks.
- For each fixture, record the submitted fields, expected extracted values, source document and page, official-reference simulation result, expected status, exact blocking checks, vendor next action, and tools expected to run or be skipped. A genuinely absent field has an explicit expected value of **unresolved**.
- Record the fixture version, rules version, OCR and model configuration, deployment revision, reference date, browser, device, and network profile with each evaluation. Reuse the same inputs for comparisons. Use a fresh case for independent runs and the same case with a new revision when testing resubmission.
- Use injected provider responses for repeatable failure tests. Run the deployed app with actual OCR, Document AI, Gemini, and email for the corresponding live checks. Label simulated verification and injected failure results in the report. [Demo scope](PROJECT.md#proposed-demo-scope)

## Happy path and case-study edge cases

| Case | Input or variation | Expected status and vendor action | Required evidence in the run |
| --- | --- | --- | --- |
| **Happy path** | A complete domestic supplier submission with readable PAN, entity, GST REG-06, and bank evidence. The synthetic registry and bank records agree. | **Approved.** The vendor sees the reason in the portal. No correction request or correction email is created. | All applicable compulsory checks pass. The recorded legal supplier, invoicing GSTIN, and beneficiary match the fixture. Text-native PDFs use the text layer. No fallback tool runs for a required field the parser already resolved. |
| **Browser OCR recovery** | An uploaded scan has a required field that browser OCR cannot reliably read. Use a recoverable scan and a second variant that remains unreadable after fallback. | **Approved** for the recoverable variant if the other checks pass. **Pending** for the unreadable variant, with a request for a clearer copy of the specific document. | Document AI runs only for eligible evidence. The trace shows what triggered it, the affected page, and the recovered value or unresolved field. The stored finding links to the correct source. |
| **Cheque omits the account-holder name** | The cheque shows an account number and IFSC but lacks a printed holder name. The fixture provides no other permitted beneficiary confirmation on the first run. The vendor then uploads a readable bank letter. | **Pending** first, with an in-app and email request for bank evidence. The new revision becomes **Approved** if the letter and reference checks establish the beneficiary. | The initial submission records the missing name without inventing it. The first run and its reasons remain visible. Both views show the new revision and status. One correction email is issued for the initial decision. |
| **Wrong GST registration for the engagement** | The GSTIN is structurally valid and belongs to the supplier, but the certificate covers a different registration from the one declared for invoicing. | **Pending.** Ask for evidence for the intended GST registration or correction of the invoicing details. | The GST format check passes. The registration applicability check fails. The finding and notice identify the discrepancy and avoid describing the GSTIN as malformed or inactive. |
| **Confirmed unrelated bank beneficiary** | The synthetic bank result confirms that the payment destination belongs to an unrelated entity. The demo buyer’s explicit rejection rule applies, and the fixture provides no permitted basis for the proposed payee. | **Rejected.** Explain why the payment setup cannot proceed and what a corrected submission would need, where resubmission is available. | The trace identifies the bank result and rejection rule. The decision and both notices agree. The software does not approve on the strength of account-number or IFSC format alone. |

## Extraction and orchestration checks

| Check | Pass condition |
| --- | --- |
| **Critical fields** | For clean and recoverable fixtures, normalised PAN, GSTIN, IFSC, full account number, and legal or beneficiary names match the fixture wherever applicable. Preserve leading zeroes in account numbers. A masked value establishes only its visible digits. |
| **Provenance** | Each evidence-backed decision field points to the expected document, revision, and page. A Gemini candidate includes a supporting excerpt found on that page. Invalid provenance or an unsupported value leaves the field unresolved when there is no other valid evidence. |
| **Gemini recovery on unfamiliar layouts** | A readable bank letter uses an unfamiliar label such as “account title.” The bounded Gemini call returns a candidate supported by the exact source. TypeScript validates it. The run shows what Gemini contributed. |
| **Missing evidence versus unreadable evidence** | A required field genuinely absent from an otherwise readable document results in a targeted evidence request. An unreadable eligible page can trigger Document AI. A missing attachment leaves nothing to retry and results in a request for the attachment. |
| **Recovery limits and degraded operation** | Cloud Run rejects tool requests with an invalid page, unrelated file, or unsupported action. A Gemini timeout still allows eligible OCR recovery under the TypeScript fallback. A Document AI timeout leaves the field unresolved. Tool attempts stop at the configured limit. |
| **Format, applicability, and verification** | Exercise a malformed identifier, a valid identifier with an unavailable reference, and a confirmed blocker as separate fixtures. The first two produce the appropriate **Pending** reason. Only a confirmed blocker that meets an explicit rejection rule yields **Rejected**. |
| **Entity-specific variation** | A sole proprietor with different legal and trading names passes the name comparison when the fixture establishes their relationship. A legitimately GST-unregistered supplier can pass the GST applicability check when the fixture supports that status. |
| **Repeatability and side effects** | The same revision, evidence, reference results, and rules yield the same decision and blocking reasons. Gemini can request permitted recovery calls. Saving a decision or sending email follows the server workflow after the recorded checks. |
| **Revision ordering and access** | If an older revision finishes after a newer one, it cannot replace the current status or trigger a stale notice. A second vendor account cannot retrieve or modify another vendor’s case or documents through the portal or its backend requests. |

## Gemini token budget and deterministic coverage

Vertex AI usage should be zero for work the application can resolve with known parsers, explicit rules, or verified reference data. Browser OCR and Document AI have separate usage measures. Report Document AI calls and pages processed alongside Gemini usage.

| Fixture or check | Expected tool usage and pass condition |
| --- | --- |
| **Clean documents or a known layout** | **0 Gemini calls and 0 Gemini tokens.** PDF.js or browser OCR provides the text. The known parser extracts the fields. |
| **Format, exact matches, and applicability** | **0 Gemini calls and 0 Gemini tokens** for PAN, GSTIN, and IFSC format checks, exact comparisons, controlled name normalisation, required-document selection, status lookups, and decision rules. |
| **Clearly missing evidence or a confirmed blocker** | **0 Gemini calls and 0 Gemini tokens** when the available facts already support a conditional requirement, a deterministic rejection, or a specific request for a missing attachment. Render the portal notice and email from the recorded finding. |
| **Browser OCR recovery with a known parser** | Document AI may process the eligible page. If the known parser resolves the recovered text, the workflow can complete with **0 Gemini calls and 0 Gemini tokens**. |
| **Readable but unfamiliar layout** | At least one Gemini call in the designated recoverable fixture, with a recorded unresolved field or document type as the trigger. Pass only if the model returns the expected grounded candidate and stays within budget. Use a separate fixture to test an unsupported response. |
| **Model disabled** | Deterministic fixtures retain the same status, blocking reasons, and notification content. A field that requires model interpretation remains unresolved if the other evidence cannot establish it. An eligible Document AI retry can still run through TypeScript. |
| **Budget exhausted or repeated call** | Stop Gemini recovery before exceeding the configured allowance. Keep completed deterministic findings. If an affected compulsory field stays unresolved, return **Pending** with the actual reason. A retry of the same run uses the remaining allowance. |

Proposed limits for a single demo run:

| Limit | Budget |
| --- | --- |
| **Gemini attempts** | At most **2 generation calls per run**, including tool selection, extraction, and retries. Count each attempt even if it times out. |
| **Input tokens** | At most **2,500 per call** and **5,000 per run**, including instructions, tool schemas, page excerpts, and tool results fed back to the model. |
| **Generated tokens** | At most **500 per call** and **1,000 per run**, including reasoning tokens where separately reported. Configure model caps where supported and check actual provider usage. |
| **Total reported tokens** | At most **6,000 per run** across all generation calls. A deterministic-only run has a budget of **0**. |

- Before calling the model, check the remaining allowance and limit context to the unresolved fields, relevant excerpts, and the tools available at that recovery point. Measure any token-count request separately in the tool trace.
- Record per-call usage from the provider’s metadata. Track prompt, generated candidate, tool-result input, and reasoning tokens where available. Sum the provider-reported totals across calls for the run to avoid double counting. A timed-out attempt without usage metadata is **unknown usage**, while a run with no model requests has **zero usage**. [Gemini usage metadata](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/rest/v1/GenerateContentResponse)
- Report how many runs were completed deterministically, how many requested Gemini, and which calls actually resolved a field or changed the recovery path. Fail a zero-budget fixture if it makes a Gemini call, even when the final decision is correct.

## Response and tool timing

These are **proposed warm-run targets** for the demo, measured on a typical laptop and network with up to five evidence pages, including at most one scanned page on each timed fixture. Record the file sizes, and have the form and evidence ready before starting the clock. The figures are evaluation budgets and should be reported against actual measurements. Per-tool budgets apply to one attempt and are measured separately from total response time.

| Metric | Start and end | Proposed target |
| --- | --- | --- |
| **Submission acknowledgement** | Vendor submits the ready form → the portal acknowledges the run or shows the first real stage. | p95 ≤ 2 s |
| **First usable decision, text-native evidence** | Vendor initiates the evidence-processing run → the portal displays the durable status and reason. Include extraction and upload, even if they start on file selection. | p95 ≤ 15 s |
| **First usable decision, browser OCR path** | Same interval for scanned evidence processed by browser OCR. | p95 ≤ 35 s |
| **First usable decision, fallback path** | Same interval with Document AI or Gemini recovery. Include the time spent detecting the need for recovery and any required attempts before the decision. | p95 ≤ 60 s |
| **Dashboard freshness** | The server persists a run milestone or decision → the open procurement dashboard shows it. Measure with an end-to-end trace or an observer on the same clock. | p95 ≤ 3 s |
| **PDF text extraction** | Parse call starts → page text is returned. Report PDF render time separately when rasterising scans. | p95 ≤ 2 s per page |
| **Tesseract.js** | Browser OCR starts → text and available quality information return. Report worker initialisation separately and include it in the overall first-run time. | p95 ≤ 12 s per page with a ready worker |
| **Cloud Storage upload** | Upload request starts → the object upload is acknowledged. Record file size and network. | p95 ≤ 5 s per demo file |
| **Document AI** | Cloud Run starts the processor call → response or error returns. | p95 ≤ 12 s per attempt |
| **Gemini** | Cloud Run sends a model request → structured output or error returns. Separate tool selection calls from field extraction calls in the report. | p95 ≤ 10 s per call |
| **Deterministic validation** | All required inputs are available → rule evaluation yields the decision and findings. | p95 ≤ 250 ms, excluding external calls and persistence |
| **Firestore decision write** | Finalisation transaction starts → durable result and notification record are acknowledged. | p95 ≤ 1 s |
| **Email provider response** | The backend attempts the email → the provider accepts it or returns an error. | p95 ≤ 5 s per attempt |
| **Email arrival in controlled inbox** | The non-approved decision is saved → the controlled inbox receives the message. | ≤ 60 s in each of three delivery checks |

- Measure browser and server durations with their respective monotonic clocks. Correlate events by case, revision, and run ID. Measure vendor-facing latency in the browser and provider waits at the calling service. Exclude time waiting for the vendor to correct a submission. Start a new timing interval on resubmission.
- Report sample count, p50, p95, and max for each path. Aim for at least 20 warm runs per measured path for the p95 summaries. Label smaller samples with their counts. Run controlled email checks separately from performance repeats. Report cold browser and service starts separately and show their effect on total time.
- Record each tool, attempt number, start, end, duration, success or timeout, trigger, and outcome. Include worker initialisation, upload, verification lookups, and retry delays as trace events even when they have no standalone target. Report retries and failures alongside successful-call latency to expose slow runs. Keep sensitive identifiers and document text out of timing logs.

## Email and in-app accuracy

| Check | Pass condition |
| --- | --- |
| **Correct trigger** | A current **Pending** or **Rejected** decision publishes its in-app notice and schedules one relevant email. **Approved** creates no correction email. The backend saves the decision before sending. |
| **Correct recipient and case link** | The message goes to the controlled recipient configured for that case. The link opens the matching case through sign-in. A different vendor account cannot open it. |
| **Status, reason, and action agree** | The subject or body reflects the saved status. The reason corresponds to the blocking finding and the in-app notice. Pending names the missing or conflicting evidence and how to correct it. Rejected states the confirmed blocker and an available next step where applicable. |
| **No unsupported or sensitive content** | The email contains no invented finding, full PAN or GSTIN, full account number, or document attachment. Detailed evidence is available in the authorised portal. |
| **Retries and revised cases** | Repeated submission requests and provider retries do not send a duplicate notice for the same decision. Finishing an older run does not email an obsolete request after a newer revision has superseded it. |
| **Failure and delivery reporting** | A provider error leaves the saved decision and portal notice intact and records a failed or retryable notification. Provider acceptance and observed inbox delivery are reported as separate outcomes. |

## Evidence and release criteria

- **Correctness.** Every happy-path and edge-case fixture produces its expected status, blocking reasons, and vendor action. There are zero false approvals, unsupported decision fields, unauthorised case reads, stale status overwrites, or duplicate correction emails in the evaluated cases.
- **Tool behaviour.** Confirm that the live trace shows real stage progress, the required OCR fallback, the Gemini recovery call on an eligible fixture, and the deterministic status decision. Verify the fallback failure result and the corrected revision.
- **Token efficiency.** Every deterministic fixture passes with zero Gemini calls and tokens, including with the model disabled. The eligible AI fixture demonstrates a grounded recovery within budget. Budget exhaustion retains the deterministic findings and produces the expected outcome.
- **Timing and delivery.** Record measured results against the targets above, including failed attempts and observed inbox delivery. Flag missed targets and state their impact on the live demo.
- **Evidence to retain.** Keep the fixture version, expected versus actual result, case and run IDs, tool timings, the masked notification or controlled-inbox receipt, and any reproduction details. Mark each check **Pass**, **Fail**, or **Not run**.
- **Live rehearsal.** Open the deployed URL in a fresh browser session. Run the happy path and at least one edge case, and confirm the vendor and procurement views agree. The submitted recording must fit within five minutes. [Zamp deliverables, p. 2](asa-case-study.pdf#page=2)
