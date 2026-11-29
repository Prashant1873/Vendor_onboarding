---
phase: 05-deployment-and-evaluation
plan: "01"
status: complete
requirements-completed: [RELEASE-01]
completed: 2026-11-29
---

# Deployment and access verification

Cloud Build built the exact GitHub source revision, pushed a locked Linux image to Artifact Registry, and deployed its digest to the designated Cloud Run service. A GitHub push to the trusted `main` branch now triggers candidate deployment. Candidate revisions preserve the active traffic split until promotion. The runtime uses a dedicated identity, anonymous Firebase guest ownership, and a private evidence bucket.

The hosted smoke passed the approved Vendor and Procurement journey, live run evidence, exact page retrieval, signed upload, unauthorized request rejection, and foreign guest isolation. The local production build, standalone smoke and three Firebase runtime checks passed. Recovery and notice attempts record provider-adapter elapsed time, and the release enables redacted server-side timing traces. [Deployment and rollback evidence](05-DEPLOYMENT.md) · [Browser smoke](../../../tests/release-smoke.spec.ts)
