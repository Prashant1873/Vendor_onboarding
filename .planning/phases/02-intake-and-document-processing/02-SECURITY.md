---
phase: "02"
slug: intake-and-document-processing
status: verified
threats_open: 0
register_authored_at_plan_time: true
asvs_level: 1
created: "2026-11-26"
---

# Phase 2 security review

| Planned threats | Implemented control and evidence |
| --- | --- |
| T-02-01, T-02-03, T-02-13 | Every new route verifies the existing Firebase guest. Ticket creation, finalization, submission, and recovery check the case owner. A run binds the case to a persisted revision. Browser and API tests cover a foreign guest and preserve the existing Phase 1 owner-only file behavior. |
| T-02-02, T-02-04, T-02-05 | Byte, file, page, and text limits apply before persistence. V4 uploads bind content type, exact size, generation zero, and an expiring canonical object URL. Finalization verifies MIME signature and exact generation. Pending records are inaccessible through the file read route. Live Chromium checked CORS, size enforcement, overwrite denial, unsigned read denial, and a generation-specific signed read. A local Firestore write claim and existing-object check preserve the original bytes when the emulator accepts repeated generation-zero writes. |
| T-02-06 to T-02-08, T-02-11, T-02-12 | The server reparses bounded, source-tagged browser text and records it as browser-derived evidence. Vendor-entered values and original candidates are stored separately in the submitted revision. A version and an idempotency receipt guard concurrent submissions. React renders evidence as text. The demo chooser bundles fictional generated PDFs. |
| T-02-09, T-02-10 | Browser processing uses same-origin, lockfile-pinned assets, caps PDF pages, PDF image decoding, raster dimensions, OCR time, and transcript size, and releases worker and canvas resources. Chromium read text from an image and scanned PDF without requesting an external asset. |
| T-02-14 to T-02-16 | Only the owner’s active revision can initiate recovery. The OCR attempt guard checks the stored file generation and page before any external operation. A durable attempt and renewable processing cycle prevent replay. The live Document AI check recovered only the selected second page, and the injected emulator timeout left the page unresolved with a recorded attempt. |
| T-02-17 to T-02-19 | A model response can help only with an eligible field or a server-approved OCR target. A candidate must cite a complete source line, supported label, and matching value. The server reserves usage and attempts transactionally, records provider metadata, and limits subsequent work when coverage is uncertain. Gemini receives a bounded excerpt, and credentials and document contents stay out of attempt telemetry. |
| T-02-SC | Existing direct pins were preserved. The five new exact packages were checked against official registry metadata and the installed worker assets against the lockfile. |

The cloud smoke uses synthetic evidence and a dedicated runtime identity in the separate demo project. Application deployment and production Firebase provisioning are Phase 5 work. [Cloud smoke instructions](../../../README.md#phase-2-evidence-smoke)
