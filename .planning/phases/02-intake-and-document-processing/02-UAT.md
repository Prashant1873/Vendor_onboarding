---
status: complete
phase: 02-intake-and-document-processing
source: [02-VALIDATION.md, 02-VERIFICATION.md]
---

# Phase 2 acceptance checks

## Tests

### 1. Document-first vendor journey

expected: Company and proprietor fixtures pass through the chooser and review, with source evidence, field correction, and a saved immutable revision.
result: pass
evidence: Chromium covered document-first intake, both business types, conflict handling, reload, and submission replay using Firebase emulators.

### 2. Browser extraction and accessible intake

expected: The browser reads a native PDF and scanned evidence, and the chooser and page remain keyboard usable on narrow layouts and at 200% zoom.
result: pass
evidence: Chromium used the PDF and Tesseract workers, read the scanned PDF and image, classified a blank image as unreadable, and restored focus when the dialog closed.

### 3. Private uploads and live recovery

expected: A signed upload cannot overwrite its original generation, Document AI processes the requested page, and Gemini returns a source-backed result under budget.
result: pass
evidence: The isolated live GCS, Document AI, and Vertex checks passed. Emulator-backed regression covered invalid upload bytes, local overwrite protection, target binding, timeout, repeated recovery, and invalid model excerpts.

### 4. Linux image and foundation regression

expected: The current Linux image preserves Phase 1 behavior and serves the four required worker assets.
result: pass
evidence: Cloud Build verified a non-root runtime on port 8087, 200 and 401 responses, and the PDF worker, OCR worker, core, and traineddata. [Build logs](https://console.cloud.google.com/cloud-build/builds/b6a2a077-e74c-46ce-bf18-20cc04d10f02?project=ps2-vendor-demo-5b47f92e)
