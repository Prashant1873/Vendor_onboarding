# Talos — Vendor Onboarding

**Talos** evaluates synthetic Indian vendor evidence and returns an Approved, Pending, or Rejected decision with the reason, source evidence, and any corrective action. Each browser gets a private Firebase guest identity.

## Live demo

Open **Vendor Portal**, start an application and pick **Vendor 1** in **Vendor’s Desktop** for an approval, or **Vendor 3** to correct a missing bank account holder. Use **Procurement Workspace** in the same browser to inspect the saved decisions, sources, and run history. Use fictional evidence. [Open the live demo](https://ps2-vendor-k6ya6apydq-uc.a.run.app) · [Evaluator handoff](.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md)

Open Procurement in a second tab to follow the intake. A case appears when the vendor selects **Start application**. Its draft timeline shows page extraction, browser OCR, uploads, and field counts before submission. Active views poll every 750 ms and idle views every two seconds. A hidden tab pauses requests.

## Local development

Use Node 22, npm, Java 21 and a modern browser on HTTPS or loopback with Web Locks and writable first-party storage. A restored guest can continue when coordination is unavailable. A fresh browser without coordination gets a recovery message.

```sh
npm ci
npx --no-install playwright install chromium
npm run dev:local
```

Open http://127.0.0.1:3210. This command starts Next.js plus the Auth (9099), Firestore (8080) and Storage (9199) emulators on loopback for project `demo-ps2`. Both portals share the browser’s identity. Use an isolated browser context for a separate guest. Restarting the local emulators clears fixture data.

Run these commands separately so each emulator suite can claim its ports.

```sh
npm run check:local
npm run test:runtime
npm run test:foundation
npm run lint
npm run typecheck
npm run build
```

`npm run dev` runs Next.js alone with supplied configuration. The local runner sets the public web API key and project, Auth emulator URL, server project and bucket. npm reports Node engine warnings for transitive Firebase modules in the approved dependency set. The browser suite uses Chromium.

## Cloud Run image smoke test

The public web project and API key are build settings. Match the runtime project to the build. The server reads `PS2_FIREBASE_PROJECT_ID` and `PS2_STORAGE_BUCKET` and uses Application Default Credentials. The image sets `PS2_APP_ENV=cloud`, binds to all interfaces and accepts the assigned `PORT`. Cloud Run rejects emulator settings. Production provisioning in Phase 5 enables Firebase anonymous sign-in, deploys the checked-in deny-all client rules, and grants the runtime service account private bucket read access and signing permissions.

### Cloud Build candidate

Configure a Cloud Build trigger for the trusted release branch of the GitHub repository. Use `cloudbuild.yaml` and a dedicated build service account with Artifact Registry Writer on the release repository, Logs Writer, Cloud Run Developer, and Service Account User on the app runtime service account. Set `_FIREBASE_WEB_API_KEY` to the Firebase web configuration key, `_RUNTIME_ACCOUNT` to the runtime service account, `_STORAGE_BUCKET` to the private evidence bucket, and `_DOCUMENT_AI_VERSION` to the full processor-version resource. Set `_DEPLOY=true` to deploy by digest. The first deployment starts private. Later deployments preserve the existing traffic split until promotion. Configure public application ingress on the evaluator service after review, then set the bucket CORS origin to the exact stable service URL. Keep the Resend key in Secret Manager and out of build substitutions. [Cloud Build deployment](https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run)

Run the release browser checks from a fresh Chromium context with the stable HTTPS origin and outbound email disabled for routine matrix runs.

```powershell
$env:PS2_RELEASE_LIVE = '1'
$env:PS2_TEST_ORIGIN = '<https evaluator origin>'
npx --no-install playwright test tests/release-smoke.spec.ts
npx --no-install playwright test tests/release-evaluation.spec.ts --grep 'hosted correctness'
```

Use the same image on an isolated configuration with Gemini disabled and set `PS2_RELEASE_MODEL_DISABLED=1` for the `hosted model-disabled` checks. Set `PS2_RELEASE_BENCH=1` and `PS2_RELEASE_REVISION` for the `hosted timing` checks. The benchmark defaults to 20 repeat samples per path. Pass the resulting `release-timings.json` files to `node scripts/summarize-release-timings.mjs`. Clear `PS2_RELEASE_LIVE` before running the emulator suite.

```sh
docker build --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=ps2-cloud-test --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=cloud-smoke-web-key -t ps2-foundation .
docker run --rm -p 127.0.0.1:8087:8087 -e PORT=8087 -e PS2_FIREBASE_PROJECT_ID=ps2-cloud-test -e PS2_STORAGE_BUCKET=ps2-cloud-test.appspot.com ps2-foundation
```

With the image running, request `http://127.0.0.1:8087/vendor` and `/api/vendor/draft`. Expected statuses are 200 and 401 respectively. To exercise a local production build with the same non-secret build settings, run `node scripts/standalone-smoke.mjs`.

## Phase 2 evidence smoke

The build stages PDF.js and Tesseract assets on the app origin. The portal accepts PDF, PNG, JPEG, and WebP with up to 10 MiB per file, 12 files, and 20 pages per draft. Browser OCR marks pages unreadable when fewer than 12 letters or numbers are recognised or overall confidence is below 35. Cloud Storage finalization checks the object’s size, MIME signature, and generation before showing it as uploaded.

For cloud mode, give the runtime identity `roles/storage.objectCreator` and `roles/storage.objectViewer` on the private evidence bucket and permission to sign as itself. Configure CORS for the exact application origin, `PUT`, and `Content-Type`, `x-goog-if-generation-match`, and `x-goog-content-length-range`. Enable the Document AI and Vertex AI APIs, grant the runtime identity `roles/documentai.apiUser` and `roles/aiplatform.user`, and set `PS2_DOCUMENT_AI_PROCESSOR_VERSION`, `PS2_GEMINI_MODEL=gemini-3.5-flash-lite`, and `PS2_GEMINI_LOCATION=global`. The runtime uses Application Default Credentials. [Cloud Storage CORS](https://docs.cloud.google.com/storage/docs/cross-origin) · [Document AI processor versions](https://docs.cloud.google.com/document-ai/docs/manage-processor-versions) · [Gemini 3.5 Flash-Lite](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash-lite)

### Controlled notice email

Enter the configured inbox at **Decision email** on the vendor review screen to request an Approved, Pending, or Rejected decision email. In the original browser, a previously submitted case also offers **Email my decision** if an email can still be requested. Cloud Run sends to the vendor-entered address when it matches the configured demo inbox. The decision and its follow-up stay available in the portal.

Mount `RESEND_API_KEY` from Secret Manager on the evaluator revision. Set `PS2_NOTICE_FROM` to the sender, `PS2_NOTICE_RECIPIENT` to the single authorized demo inbox, and `PS2_NOTICE_ORIGIN` to the application's HTTPS origin. Configure these settings after the build stages a candidate and before promoting the email-enabled revision. Emulator mode uses injected providers for tests.

The decision and in-app notice are saved before dispatch. The original browser can open the authenticated case link. Reopening a current vendor case resumes eligible retries after an interrupted request. Resend acceptance records a provider ID. Verify actual receipt separately in the controlled inbox. [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)

To repeat the isolated live checks, set `PS2_SMOKE_PROJECT`, `PS2_SMOKE_BUCKET`, and `PS2_SMOKE_SERVICE_ACCOUNT` to the demo resources. Set the provider variables above and use an authenticated Cloud SDK account allowed to impersonate the runtime identity and clean up its synthetic smoke object. The Chromium preflight origin defaults to `http://127.0.0.1:3210`. Override it with `PS2_TEST_ORIGIN` and configure the bucket to match.

```powershell
$env:PS2_SMOKE_ACCESS_TOKEN = (gcloud auth print-access-token).Trim()
try {
  node scripts/smoke-phase2-cloud.mjs
} finally {
  Remove-Item Env:PS2_SMOKE_ACCESS_TOKEN
}
```

