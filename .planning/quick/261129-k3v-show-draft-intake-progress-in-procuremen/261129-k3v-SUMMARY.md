---
status: verified
completed: 2026-11-29
source: ec1f3e18bc2ee3f3b170bfae0326ce3a669441a9
revision: ps2-vendor-00006-89n
---

# Live draft intake in Procurement

The procurement list shows the owned case as soon as the vendor starts a draft. The draft detail displays a live timeline and a timestamped intake log for PDF.js page reads, browser OCR, extraction outcomes, uploads, and field counts. The journal keeps up to 48 typed events. It stores page and progress metadata. Submission clears the draft journal and retains the same case URL for the existing revision and Run Log.

Foreground procurement polls active work every 750 ms and uses a two-second interval when idle. Hidden tabs pause refresh requests. The vendor batches progress writes and never waits for them to finish before processing evidence. Case access stays scoped to the anonymous identity shared by both workspaces in a single browser profile.

The hosted two-tab test observed both PDF.js and browser OCR before submission, then followed the same case to Approved. A separate guest was denied access. Twenty-eight distinct local browser checks passed across the main run and targeted reruns, covering upload ordering, private draft data, source retrieval, keyboard navigation and 200% zoom.

Cloud Build `0e00c9f6-f5d3-441d-b2c9-0c93d0a8870c` built source `ec1f3e1` and deployed `sha256:6c9e76a47309fbaeff404fb141e6e2f5dcc94febfc9f44e2e8f94f8714a72263`. Revision `ps2-vendor-00006-89n` serves the evaluator origin. The previous verified revision is `ps2-vendor-00005-rfr`. [Live Procurement](https://ps2-vendor-k6ya6apydq-uc.a.run.app/procurement)
