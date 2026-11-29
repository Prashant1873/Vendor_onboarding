# Talos — Vendor Onboarding — Evaluator handoff

- [Open the live Talos — Vendor Onboarding demo](https://ps2-vendor-k6ya6apydq-uc.a.run.app)
- Recording `PS-2 Vendor Onboarding Demo.mp4`, delivered in the project conversation. Duration **1 minute 34 seconds**. H.264, 1440 × 900. SHA-256 `499e50a0f44ed52767e9e65e6f97d1e5c5da24efd771fa45801de619f31277fb`.
- [Source repository](https://github.com/Prashant1873/Vendor_onboarding)

The active evaluator revision is `ps2-vendor-00013-2rk`. `PS-2 Vendor Onboarding Demo.mp4` was captured on the initial verified evaluator revision (`ps2-vendor-00005-rfr`) before the Talos branding, live draft intake progress, optional decision email, and visual polish updates. The promoted `ps2-vendor-00013-2rk` revision passed the post-promotion live smoke suite (`tests/release-smoke.spec.ts` 2/2) and retains the same vendor, correction, and procurement behavior. [Release evaluation](05-EVALUATION.md)

1. Open **Vendor Portal**, choose **Start application**, then **Upload Document**. Select the files in **Vendor 1** from **Vendor’s Desktop**. On the review step, optionally enter the authorized demo inbox in **Decision email** to request a live decision email, then submit. The saved decision is **Approved**.
2. Start a fresh application using **Vendor 3**. The cancelled cheque leaves the case **Pending** because it does not establish the holder. Choose **Replace document**, select the replacement bank letter from Vendor 3, review the change, and resubmit. The revised decision is **Approved**. (On an existing submitted case in the original browser, you can also use **Email my decision** to send to the authorized demo inbox.)
3. Open **Procurement Workspace** in the same browser. Select the corrected case and inspect **Revision history**, **Run Log**, and the replacement bank letter’s source page. Both decisions remain available.

All evidence is fictional. The registry and bank decisions use simulated reference data. Each browser has its own Firebase guest identity, so keep the same browser profile when switching workspaces. Alongside in-app correction notices, the live revision supports optional decision email delivery to the authorized demo inbox via **Decision email** or **Email my decision**. See [inbox verification](05-INBOX-UAT.md) for the controlled delivery evidence.
