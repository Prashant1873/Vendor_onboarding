# PS-2 project plan — Vendor onboarding in India

## Goal

Build a live TypeScript application that accepts a synthetic Indian supplier submission and returns **Approved**, **Pending**, or **Rejected** with reasons tied to the evidence. The vendor can correct a submission in the portal and receive an email linking back to the case. Procurement can follow each run and see why its outcome changed. The software assigns every status. [Problem statement](Problem_statement.md) · [Zamp case study, pp. 2 and 4](asa-case-study.pdf#page=2)

## Architecture decisions

| Area | Decision |
| --- | --- |
| Source control and deployment | Store the TypeScript code in GitHub. Use Cloud Build to deploy one Next.js application to Google Cloud Run. The same service serves the frontend and the backend routes for validation, persistence, model calls, and email. |
| Shared data | Use Firestore for submissions, revisions, runs, findings, and notification attempts. Both views read the same case history through the backend. |
| Document storage | Store PDFs and images in a private Google Cloud Storage bucket. The backend issues short-lived upload and download URLs scoped to the authorised case and object. |
| OCR | Read embedded PDF text with PDF.js. Use Tesseract.js in a browser worker for scanned PDF pages and image uploads. Use Google Document AI OCR on the affected evidence when browser OCR cannot read a required field. |
| Field extraction and orchestration | Use deterministic parsers for known formats. At defined recovery points, Gemini through Vertex AI can request an allowed OCR or extraction tool. Cloud Run checks the request and runs the tool. Extracted values carry their page references and evidence excerpts. |
| Validation and decision | Run the deterministic TypeScript rules on the server. Compare submitted data, extracted values, and verification results as distinct sources. The browser submits evidence and candidate values. The backend assigns the result. |
| Vendor communication | Persist an in-app notice for each non-approved outcome and send a transactional email linking to the case. Use Resend as the proposed email provider. |
| Case access | Use pre-provisioned Firebase Auth demo accounts for the vendor and procurement views. Cloud Run verifies the signed-in identity and enforces case ownership or the procurement role. |

[Next.js on Cloud Run](https://docs.cloud.google.com/run/docs/quickstarts/frameworks/deploy-nextjs-service) · [Cloud Run GitHub deployment](https://docs.cloud.google.com/run/docs/continuous-deployment) · [Firestore](https://firebase.google.com/docs/firestore) · [Cloud Storage signed URLs](https://docs.cloud.google.com/storage/docs/access-control/signed-urls) · [Firebase Auth](https://firebase.google.com/docs/auth)

## Workflow tools and AI

TypeScript owns the workflow stages. Gemini can request an allowed recovery tool when a required field remains unresolved. At that point the backend provides the current findings, eligible document and page references, and the recovery options available for that case revision.

| Tool or action | Who controls it | When it runs |
| --- | --- | --- |
| **Read PDF text or run browser OCR** | Browser workflow | Start with the PDF text layer where sufficient. Render scanned pages with PDF.js and run Tesseract.js on the rendered pages or image uploads. |
| **Run fallback OCR** | Cloud Run, with an eligible request from Gemini or a TypeScript fallback rule | If browser OCR cannot read a required field and the document is present, retry the relevant page or image with Google Document AI. |
| **Extract a field or identify a document** | TypeScript parsers and Gemini through Vertex AI | Run known parsers first. When readable text has an unfamiliar layout, Gemini can classify the document or extract a candidate field with its source excerpt. |
| **Check registration and bank facts** | TypeScript | Validate identifier formats and compare the evidence with labelled synthetic reference records. |
| **Assign and save the decision** | TypeScript | Apply the case rules, then persist the outcome, reasons, and notice record in Firestore. |
| **Publish a notice or send an email** | TypeScript | After a non-approved decision is saved, publish the recorded reason and next action and send the email to the case’s configured recipient. |

Cloud Run validates tool arguments against the active revision and authorises each document and page. Cap recovery attempts per page and record what triggered each call, which tool was used, and whether it resolved the issue. If Gemini is unavailable, an eligible unreadable page can still go to Document AI through the TypeScript fallback rule. If recovery still leaves a required field unreadable, return **Pending** and ask for clearer evidence. If a service is unavailable, show that verification or extraction is outstanding.

Gemini returns a structured candidate value, field name, page number, and quoted excerpt, or explicitly marks the field unresolved. Cloud Run checks the excerpt against the source text and tests whether the value is grounded in that excerpt before admitting it to the validation rules. The live run displays the extraction method and source for each recorded candidate. [PDF.js examples](https://mozilla.github.io/pdf.js/examples/) · [Tesseract.js PDF guidance](https://github.com/naptha/tesseract.js/blob/master/docs/faq.md) · [Document AI OCR](https://docs.cloud.google.com/document-ai/docs/enterprise-document-ocr) · [Gemini function calling](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/tools/function-calling) · [Gemini structured output](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/capabilities/control-generated-output)

Use a dedicated Cloud Run runtime service account with the required permissions for Firestore, Cloud Storage, Vertex AI, and Document AI. Use Application Default Credentials for Google service calls and Google Secret Manager for the Resend credential. Select the Gemini model and supported locations for the model and OCR processor when testing the demo documents in the available GCP project. [Cloud Run service identity](https://docs.cloud.google.com/run/docs/securing/service-identity) · [Vertex AI access control](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/access-control) · [Cloud Run secrets](https://docs.cloud.google.com/run/docs/configuring/services/secrets)

## Run flow

1. **Start a case.** The vendor enters profile, GST, and bank details and selects evidence by document type. The portal shows which document categories apply to the submission.
2. **Read and upload evidence.** The browser displays page-level extraction progress and uploads directly to private Cloud Storage using authorised URLs. It sends candidate values, relevant page text, and document references to Cloud Run in a separate request. [Cloud Storage signed URLs](https://docs.cloud.google.com/storage/docs/access-control/signed-urls)
3. **Recover missing fields and run checks.** The backend verifies case and attachment access and checks the incoming data. It runs eligible OCR or Gemini recovery tools for unresolved fields, then evaluates the rules using the collected evidence and labelled synthetic registry and bank reference records. An unavailable compulsory verification leaves the check unresolved.
4. **Save and display the decision.** Persist the run, individual findings, final status, and reasons. Show actual extraction stages in the vendor view and persisted server milestones in the live run view. The dashboard refreshes from the saved events and outcomes.
5. **Notify and rerun.** Publish the reason and next action in the portal for every non-approved outcome. Send an email to the configured demo recipient with the case link. Correcting fields or replacing evidence creates a revision and a new run. Earlier decisions and evidence references remain available in history.

## Minimum product surfaces

| Surface | What it shows |
| --- | --- |
| **Vendor portal** | Submission fields, document requirements and previews, current status, specific requests for corrections, and a way to replace evidence and resubmit. |
| **Live run detail** | Upload and extraction progress, validation milestones, and findings linked to a field or source page. The result explains why the status was assigned. |
| **Procurement dashboard** | Cases with their latest status and reason, run history, evidence comparisons, and changes between revisions. Procurement can inspect the software’s decisions. |

## Data and decision rules

- **Case and revision.** A case has a vendor owner and a current revision. A revision captures the submitted values and the exact files used. Replacing a file creates a new evidence reference, so a previous finding can still be inspected.
- **Run and finding.** A run records its revision, rules version, progress, and final decision. Each finding records the field, check, outcome, and reason, with source references where available. Operational run states such as processing or failed are separate from the business decision. Use a Firestore transaction to save the final result and notification record together and check that the revision is still current before publishing it. Keep older results in history. [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions)
- **Approved.** The applicable compulsory checks passed and the evidence supports the proposed supplier, invoicing registration, and payee.
- **Pending.** A required check is unresolved or the vendor can correct the submission. Show exactly what needs action or what verification is outstanding.
- **Rejected.** A confirmed blocker meets an explicit rule for rejecting the current submission. An unavailable lookup or an OCR uncertainty can leave the result Pending.
- **Access and sensitive fields.** Verify the Firebase Auth identity on the server and enforce case access before serving any data or issuing a signed URL. Keep document storage private and mask tax and account identifiers in general dashboard views. Firestore case writes go through the backend. [Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) · [Cloud Storage signed URLs](https://docs.cloud.google.com/storage/docs/access-control/signed-urls)

## Email behaviour

- Save the decision and in-app notice before attempting email. A provider error leaves the decision and vendor request available in the portal.
- Send a short message with the status and an authenticated case link. Keep detailed findings and the supplier documents in the portal.
- Record whether the message is queued, accepted by the provider, or failed. Use a stable notification key and the provider’s idempotency support for safe retries. Report a provider acceptance as such. [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)
- Demonstrate inbox delivery to a controlled address. General delivery requires a verified sender domain with the proposed provider. Use provider test addresses for simulated delivery outcomes and label those runs accordingly. [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction) · [Resend test emails](https://resend.com/docs/dashboard/emails/send-test-emails)

## Proposed demo scope

Use fictional Indian companies and sole proprietors. Start with PAN and entity evidence, GST REG-06 for registered vendors, and a cancelled cheque or bank letter. Keep the conditional document inventory in the problem statement as a reference for extending coverage. The proposed first set of runs is:

| Scenario | Expected behaviour |
| --- | --- |
| **Complete submission** | A valid set of synthetic identity, GST, and bank evidence returns **Approved** with traceable findings. |
| **Browser OCR cannot read a field on a scan** | Show the reason for calling Document AI, the page it processes, and the resulting field evidence. If recovery fails on an unreadable scan, return **Pending** and ask for a clearer copy. |
| **Cheque omits the account-holder name** | Return **Pending** and send a request for bank evidence. Upload a bank letter and rerun. Approve the revised submission if the other checks pass. |
| **GST certificate refers to the wrong invoicing registration** | Return **Pending** and request evidence for the registration intended for the engagement. |
| **Bank verification confirms an unrelated payee** | Return **Rejected** under the demo buyer’s explicit rule when the confirmed payee is unrelated and no permitted basis is recorded for the proposed payment destination. Show the rule and supporting result. |

## Build and verification order

1. Build the case and revision flow, shared dashboard, and server-side decision rules with a synthetic happy-path input.
2. Add Cloud Storage uploads, PDF text extraction, browser OCR, and source references. Test Document AI recovery on a scan and Gemini field extraction on an unfamiliar layout. Confirm that the workflow records each recovery call and leaves an unsupported field unresolved.
3. Add the Pending correction loop, a new run on resubmission, and the rejection scenario. Verify that repeated requests preserve history and avoid duplicate notices.
4. Configure the permitted demo inbox and check delivery, the case link, and behaviour when email fails. Verify that different vendor accounts cannot access each other’s cases.
5. Rehearse on the deployed URL from a fresh browser session. Check that the evaluator can access both demo views. Record the happy path and at least one edge case within five minutes. Submit the deployed URL and video link to the coordinator. [Zamp deliverables, p. 2](asa-case-study.pdf#page=2)
