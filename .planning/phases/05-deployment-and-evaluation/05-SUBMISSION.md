# Evaluator handoff

- [Open the live PS-2 vendor onboarding demo](https://ps2-vendor-k6ya6apydq-uc.a.run.app)
- Recording `PS-2 Vendor Onboarding Demo.mp4`, delivered in the project conversation. Duration **1 minute 34 seconds**. H.264, 1440 × 900. SHA-256 `499e50a0f44ed52767e9e65e6f97d1e5c5da24efd771fa45801de619f31277fb`.
- [Source repository](https://github.com/Prashant1873/Vendor_onboarding)

The active evaluator revision is `ps2-vendor-00005-rfr`. The recording uses the initial verified evaluator revision. The promoted revision reproduced the happy path and retains the same vendor, correction, and procurement behavior. [Release evaluation](05-EVALUATION.md)

1. Open **Vendor Portal**, choose **Start application**, then **Upload Document**. Select the files in **Vendor 1** from **Vendor’s Desktop**. Review the details and submit. The saved decision is **Approved**.
2. Start a fresh application using **Vendor 3**. The cancelled cheque leaves the case **Pending** because it does not establish the holder. Choose **Replace document**, select the replacement bank letter from Vendor 3, review the change, and resubmit. The revised decision is **Approved**.
3. Open **Procurement Workspace** in the same browser. Select the corrected case and inspect **Revision history**, **Run Log**, and the replacement bank letter’s source page. Both decisions remain available.

All evidence is fictional. The registry and bank decisions use simulated reference data. Each browser has its own Firebase guest identity, so keep the same browser profile when switching workspaces. The public evaluator revision shows in-app correction notices. The separate [inbox verification](05-INBOX-UAT.md) records actual email delivery.
