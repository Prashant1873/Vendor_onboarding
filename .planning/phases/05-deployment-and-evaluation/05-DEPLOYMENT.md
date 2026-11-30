# Cloud Run deployment

| Item | Release candidate |
| --- | --- |
| Source | GitHub `Prashant1873/Vendor_onboarding`, branch `main`, commit `dba4b779805e438c10b3bd183c0260122c5ec067` |
| Build | Cloud Build `478f5f54-68f6-49c5-ac6c-adc011e1dc19`, `us-central1`, from push trigger `ps2-main-release` |
| Service | `ps2-vendor` in project `ps2-vendor-demo-5b47f92e`, `us-central1` |
| Evaluator origin | `https://ps2-vendor-k6ya6apydq-uc.a.run.app` |
| Evaluator revision | `ps2-vendor-00015-kv7`, 100% traffic |
| Image digest | `sha256:2d449f890cefca65d93e924c402626e9c01b6ff17f1da19ade7eaa880634a23d` |
| Verified rollback revision | `ps2-vendor-00013-2rk` |
| Notice configuration | `PS2_NOTICE_FROM`, `PS2_NOTICE_RECIPIENT`, `PS2_NOTICE_ORIGIN`, and Secret Manager `RESEND_API_KEY` from `ps2-resend-controlled-uat:1` |
| Build identity | `ps2-release-build`, with repository-scoped Artifact Registry Writer, project Logs Writer and Cloud Run Developer, and Service Account User on the runtime identity |
| Runtime identity | `ps2-evidence-runtime`, using Application Default Credentials, Firestore, Firebase Auth lookup, Document AI, Vertex AI, and scoped evidence bucket signing and object access |
| Evidence | Private bucket `ps2-vendor-demo-5b47f92e-evidence`, public access prevention and uniform bucket access enforced |
| Provider configuration | Document AI `pretrained-ocr-v2.1-2024-08-07` in `us`. Vertex AI `gemini-3.5-flash-lite` in `global` |

The build used the locked dependencies and passed Linux production compilation, ESLint, TypeScript, and the non-root container check. The build workflow resolves the immutable Artifact Registry digest before deployment. The stable service accepts evaluator traffic and authorizes each private data request through Firebase guest ownership. The deployed Firestore and Firebase Storage rules deny direct client access. Signed uploads use the evaluator origin in bucket CORS, with exact size and create-only generation headers. Revision `ps2-vendor-00015-kv7` runs the `Talos — Vendor Onboarding` page title and `Talos` header brand, preserves the email-enabled configuration using `PS2_NOTICE_FROM`, `PS2_NOTICE_RECIPIENT`, `PS2_NOTICE_ORIGIN`, and Secret Manager `RESEND_API_KEY` from `ps2-resend-controlled-uat:1`, and adds sanitized error handling plus bounded transient retry for Document AI OCR (`quick-261130-tgs`). Post-promotion verification passed all 8 hosted evaluation tests (`tests/release-evaluation.spec.ts --grep "hosted correctness"`, 8/8 passed including `recoverable scan`) and `tests/release-smoke.spec.ts` (2/2 passed: `hosted approved sample` and `hosted case isolation`). [Cloud Build execution](https://console.cloud.google.com/cloud-build/builds;region=us-central1/478f5f54-68f6-49c5-ac6c-adc011e1dc19?project=494416418847) [Cloud Run service](https://ps2-vendor-k6ya6apydq-uc.a.run.app)

The recovery attempt now retains the monotonic elapsed time of the Document AI, Gemini count, or Gemini generation adapter, including timeout and error returns. Google adapter spans include credential acquisition and response decoding. The Resend attempt retains the transport elapsed time separately from the claim-to-completion duration. Stored intervals omit request bodies and credentials. An attempt that never enters the adapter has no provider duration.

On a future deployment, promote by revision with `gcloud run services update-traffic ps2-vendor --to-revisions=REVISION=100 --project=ps2-vendor-demo-5b47f92e --region=us-central1`. Use the same command with the last verified revision to roll back. For first-deployment containment, re-enable the invoker IAM check with `gcloud run services update ps2-vendor --invoker-iam-check` and verify public requests are denied. Keep the private database and bucket intact for diagnosis.
