---
phase: "02"
status: ready-for-planning
source: inherited-project-decisions
---

# Phase 2 intake and document processing

<domain>
## Phase boundary

Carry a browser guest from the existing saved draft through document selection, extraction, review, and immutable submission. Recover eligible evidence for the resulting run. Phase 3 owns business validation and the Approved, Pending, or Rejected decision. Phase 4 owns the correction loop, notifications, and procurement dashboard. Phase 04.1 applies the product visual redesign before release.

Phase 1 is closed. Its Linux Docker build and boot passed and are recorded in [Phase 1 verification](../01-foundation-and-access/01-VERIFICATION.md).
</domain>

<decisions>
## Decisions

- **D-01:** Inherit Phase 1 D-01 through D-05. Keep the existing guest identity, case ownership checks, two direct workspace entry links, and unavailable-case behavior. Use the existing owner draft routes and shared workspace.
- **D-02:** Inherit Phase 1 D-06 and the document-first handoff. **Upload Document** opens **Vendor’s Desktop** in the demo. Vendor 1, Vendor 2, and Vendor 3 are folders. Files selected from them and supported local files use the same ordinary upload and extraction path. Identify the evidence first, prefill reliable values, and ask for missing or conflicting facts before **Submit for review**.
- **D-03:** Persist the uploaded bytes privately and use an immutable revision snapshot for each submitted application. Locate every extracted value by document, object generation, page, extraction method, and source excerpt. Distinguish source candidates and vendor edits.
- **D-04:** Use PDF.js on text-native pages and Tesseract.js in a browser worker on images and scans. Use deterministic parsing first. Document AI retries eligible unreadable evidence. Vertex Gemini assists with unfamiliar readable layouts under the documented attempt and token limits. TypeScript authorizes tool targets and validates source support.
- **D-05:** Carry the root UI spec’s shared controls, typography, focus, motion preferences, and responsive behavior into intake. Apply the Phase 04.1 hero and theme redesign only in that phase.
</decisions>

<canonical_refs>
## Canonical references

- [Roadmap](../../ROADMAP.md) and [requirements](../../REQUIREMENTS.md) define Phase 2 scope.
- [Phase 1 decisions and handoff](../01-foundation-and-access/01-CONTEXT.md) define guest entry and document-first interaction.
- [Architecture](../../../PROJECT.md) and [problem statement](../../../Problem_statement.md) define storage, field applicability, and source provenance.
- [Evaluation plan](../../../evals.md) defines the synthetic cases, recovery budgets, and runtime acceptance.
- [Root UI specification](../../../UI_SPEC.md) and [Phase 2 UI contract](02-UI-SPEC.md) define the screen and interaction checks.
- [Implementation research](02-RESEARCH.md) defines package provenance and provider API boundaries.
</canonical_refs>
