---
phase: "02"
source: official-registry-and-provider-documentation
---

# Phase 2 implementation research

## Existing entry points

Graphify links the case page to `WorkspaceEntry`, `guestFetch`, `verifyGuest`, `requireOwnedCase`, and `requireOwnedFile`. Preserve these entry points and the canonical `cases/{caseId}/files/{fileId}` path. Extend the file record carefully because Phase 1 tests contain older synthetic records. Firebase Admin is the existing storage and authentication seam. Keep Firebase rules deny-by-default. Use the existing Playwright emulator harness for browser-to-server integration.

## Package Legitimacy Audit

Exact package identities and versions were checked with `npm view` against the public registry on 2026-11-26. Inspect the exact-version metadata, package tarball file inventory and lockfile diff again during installation. Retain repository pins and install only direct dependencies named in the plan.

| Package | Pin | Status | Primary source |
| --- | --- | --- | --- |
| `pdfjs-dist` | `6.5.438` | [VERIFIED] | [npm](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438), [Mozilla upstream](https://github.com/mozilla/pdf.js) |
| `tesseract.js` | `6.0.1` | [VERIFIED] | [npm](https://www.npmjs.com/package/tesseract.js/v/6.0.1), [Tesseract.js upstream](https://github.com/naptha/tesseract.js/tree/v6.0.1) |
| `@tesseract.js-data/eng` | `1.0.0` | [VERIFIED] | [npm](https://www.npmjs.com/package/@tesseract.js-data/eng/v/1.0.0), [trained data upstream](https://github.com/naptha/tessdata) |
| `@radix-ui/react-dialog` | `1.3.1` | [VERIFIED] | [npm](https://www.npmjs.com/package/@radix-ui/react-dialog/v/1.3.1), [Radix documentation](https://www.radix-ui.com/primitives/docs/components/dialog) |
| `google-auth-library` | `11.3.4` | [VERIFIED] | [npm](https://www.npmjs.com/package/google-auth-library/v/11.3.4), [Google Node.js authentication](https://github.com/googleapis/google-auth-library-nodejs) |

PDF.js uses browser worker code paired to the exact library build. The Mozilla bundler entry establishes a module worker from a URL relative to the package. The executor verifies the packaged Next worker in a real browser and the standalone output. Tesseract accepts images. Render only scanned PDF pages to a bounded raster, and stage the Tesseract worker, locked core assets, and English traineddata under the same app origin. Test that files never get sent to an asset CDN. [Mozilla examples](https://mozilla.github.io/pdf.js/examples/) · [Mozilla worker entry](https://github.com/mozilla/pdf.js/blob/master/external/dist/webpack.mjs) · [Tesseract worker API](https://github.com/naptha/tesseract.js/blob/v6.0.1/docs/api.md) · [Tesseract PDF FAQ](https://github.com/naptha/tesseract.js/blob/v6.0.1/docs/faq.md)

## Provider and storage boundaries

- Cloud Storage V4 signed upload uses the XML API. Use short-lived create-only scoped PUT URLs, signed Content-Type, exact declared size in x-goog-content-length-range, and create-only x-goog-if-generation-match set to 0. Authenticate finalization independently, validate metadata and file signature, and record the generation as a string. Keep the app’s upload and read paths pinned to the canonical case object. Use the same semantics in the emulator adapter and a browser smoke for the real signed flow when the demo bucket is ready. [V4 signed URLs](https://docs.cloud.google.com/storage/docs/access-control/signed-urls) · [Request preconditions](https://docs.cloud.google.com/storage/docs/request-preconditions) · [XML API headers](https://docs.cloud.google.com/storage/docs/xml-api/reference-headers) · [Bucket CORS](https://docs.cloud.google.com/storage/docs/cross-origin)
- Document AI online processing accepts PDF bytes and a 1-indexed `processOptions.individualPageSelector.pages`. Use PDF page numbers from the validated revision and the matching response page and layout text anchors. Normalize a supported image to PNG for the provider if necessary, and send its immediately associated page 1. Constrain reads to the authorized stored generation. [Process API](https://docs.cloud.google.com/document-ai/docs/reference/rest/v1/projects.locations.processors/process) · [Page selection](https://docs.cloud.google.com/document-ai/docs/reference/rest/v1/ProcessOptions)
- Authenticate Google REST calls with scoped ADC on the server. Use configured provider locations and identifiers. On Gemini, count the exact prompt before reserving generation, cap generation including thinking, and record reported usage separately from reservation. Measure token-count attempts separately. Verify the selected model’s cap and thinking behavior using actual metadata when configuring it. [CountTokens](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/count-tokens) · [Generation configuration and usage](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/inference)
- A browser transcript is client-supplied evidence with a recorded extraction method and source pointer. TypeScript validates schema, bounds, exact file association, field normalization, and excerpt membership. A verified provider transcript remains a separate source. Phase 3 uses these inputs for checks on synthetic records.
