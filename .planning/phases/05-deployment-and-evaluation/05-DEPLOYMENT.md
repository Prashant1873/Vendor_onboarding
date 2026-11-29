# Cloud Run deployment

| Item | Release candidate |
| --- | --- |
| Source | GitHub `Prashant1873/Vendor_onboarding`, branch `main`, commit `d28f5d51e1e933d6d3cdcd2c204113271ec0db63` |
| Build | Cloud Build `d35d638a-5426-4d4d-9551-8fb0949243a9`, `us-central1`, from push trigger `ps2-main-release` |
| Service | `ps2-vendor` in project `ps2-vendor-demo-5b47f92e`, `us-central1` |
| Evaluator origin | `https://ps2-vendor-k6ya6apydq-uc.a.run.app` |
| Evaluator revision | `ps2-vendor-00005-rfr`, 100% traffic |
| Image digest | `sha256:7608083cb2a8ed6fe7b1ddd8a1a06a3587699dfdfcb775e54d01bbfc44207b98` |
| Verified rollback revision | `ps2-vendor-00001-2rs`, build `0dcd27d6-1168-47de-9c60-452fe41dbbd1`, source `4076dbb540a7b127b4f8a6d2603bf3468e76be32`, digest `sha256:5e64e548366ca3a7bf2cbfcee945cd362e538516e3d6edb7d23eef7cad3c59bb` |
| Build identity | `ps2-release-build`, with repository-scoped Artifact Registry Writer, project Logs Writer and Cloud Run Developer, and Service Account User on the runtime identity |
| Runtime identity | `ps2-evidence-runtime`, using Application Default Credentials, Firestore, Firebase Auth lookup, Document AI, Vertex AI, and scoped evidence bucket signing and object access |
| Evidence | Private bucket `ps2-vendor-demo-5b47f92e-evidence`, public access prevention and uniform bucket access enforced |
| Provider configuration | Document AI `pretrained-ocr-v2.1-2024-08-07` in `us`. Vertex AI `gemini-3.5-flash-lite` in `global` |

The build used the locked dependencies and passed Linux production compilation, ESLint, TypeScript, and the non-root container check. The build workflow resolves the immutable Artifact Registry digest before deployment. The stable service accepts evaluator traffic and authorizes each private data request through Firebase guest ownership. The deployed Firestore and Firebase Storage rules deny direct client access. Signed uploads use the evaluator origin in bucket CORS, with exact size and create-only generation headers. Five final-origin Playwright checks passed after promotion. [Cloud Build execution](https://console.cloud.google.com/cloud-build/builds;region=us-central1/d35d638a-5426-4d4d-9551-8fb0949243a9?project=494416418847) [Cloud Run service](https://ps2-vendor-k6ya6apydq-uc.a.run.app)

The recovery attempt now retains the monotonic elapsed time of the Document AI, Gemini count, or Gemini generation adapter, including timeout and error returns. Google adapter spans include credential acquisition and response decoding. The Resend attempt retains the transport elapsed time separately from the claim-to-completion duration. Stored intervals omit request bodies and credentials. An attempt that never enters the adapter has no provider duration.

On a future deployment, promote by revision with `gcloud run services update-traffic ps2-vendor --to-revisions=REVISION=100 --project=ps2-vendor-demo-5b47f92e --region=us-central1`. Use the same command with the last verified revision to roll back. For first-deployment containment, re-enable the invoker IAM check with `gcloud run services update ps2-vendor --invoker-iam-check` and verify public requests are denied. Keep the private database and bucket intact for diagnosis.
