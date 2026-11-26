# Phase 2 API coverage

| Capability | Decision | Scope |
| --- | --- | --- |
| Firebase Auth anonymous identity and session-scoped case APIs | INTEGRATE | Reuse the signed-in guest and server-side case ownership checks from Phase 1. |
| Firestore draft edits, private file metadata, immutable revisions and recovery attempts | INTEGRATE | Versioned review saves, atomic submissions, active run leases, and bounded attempts. |
| Cloud Storage V4 signed writes and reads | INTEGRATE | Exact-length, create-only browser PUT. Recheck metadata and content type before accepting evidence. Read the recorded object generation. |
| PDF.js and browser Tesseract | INTEGRATE | Same-origin workers extract embedded or scanned text and tag the original page. |
| Document AI `processDocument` | INTEGRATE | Recover an eligible unreadable page with online Enterprise Document OCR and persist its outcome. |
| Vertex AI `countTokens` and `generateContent` | INTEGRATE | Measure the request, reserve its bounds, and validate a returned field candidate or an eligible OCR suggestion. |
| Batch OCR, external registries, approval logic and transactional email | OPT-OUT | Outside Phase 2 scope. |

[Plan-to-requirement evidence](02-VALIDATION.md)
