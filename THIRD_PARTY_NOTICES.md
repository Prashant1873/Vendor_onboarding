# Phase 1 assets

Departure Mono by Helena Zhang is bundled with its [SIL Open Font License](src/app/fonts/DepartureMono-LICENSE.txt). [Official repository](https://github.com/rektdeckard/departure-mono)

IBM Plex Mono by IBM is served locally from the approved Fontsource distribution. The [font license](src/app/fonts/IBMPlexMono-LICENSE.txt) accompanies the application. [IBM Plex](https://github.com/IBM/plex)

The shared action and alert adapt Watermelon UI's composition and semantic patterns. [Button](https://ui.watermelon.sh/components/button) · [Alerts](https://ui.watermelon.sh/components/alerts)

The welcome renderer adapts Canvas UI’s orthographic wireframe presentation to an original document drawing. [Wireframe Object](https://canvasui.dev/docs/components/wireframe-object)

## Phase 2 assets

The application serves PDF.js 6.5.438, its worker, and the font, character map, and WASM assets from the same origin. The build stages the PDF.js license and the asset-specific notices distributed in those directories. [PDF.js](https://github.com/mozilla/pdf.js)

Browser OCR serves the Tesseract.js 6.0.1 worker and its locked Tesseract core alongside the bundled English trained data. The build stages the Tesseract and core license files. [Tesseract.js](https://github.com/naptha/tesseract.js/tree/v6.0.1) · [English trained data](https://github.com/naptha/tessdata)

The document chooser adapts the Watermelon Dialog pattern using Radix Dialog. [Watermelon Dialog](https://ui.watermelon.sh/components/dialog) · [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog)

