# Phase 1: Foundation and access

**Gathered:** 2026-11-25  
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the shared Next.js TypeScript shell, guest entry to the Vendor Portal and Procurement Workspace, and server-side access controls for the cases, runs, and files in a browser's private demo session. Apply the specified dark-first theme, typography, shared controls, and visible keyboard focus at desktop and mobile widths. Phase 2 implements intake and extraction. Phase 4 adds the full procurement case list and correction workflow.

</domain>

<decisions>
## Implementation Decisions

### Guest entry and access

- **D-01:** Put **Open Vendor Portal** and **Open Procurement Workspace** on the welcome screen. Both open directly with no sign-in form, credentials, or account setup for the evaluator. This decision supersedes the pre-provisioned-account sign-in behavior in `AUTH-01`, the Phase 1 roadmap, and the welcome specification. Carry that change into the Phase 1 plan and acceptance criteria.
- **D-02:** Each browser has a private demo session shared by both workspace views. Procurement can inspect the cases created within that session. A fresh browser session starts with a separate demo. The backend enforces the session boundary for case, run, and file access, including before issuing file URLs. Keep procurement access read-only. Retain Firebase Auth as the project identity provider and resolve the guest identity and authorization mechanism during planning.
- **D-03:** Open a supported case link directly when the current browser session has access. When the case is unavailable to that session, show a short **This case is unavailable in this browser** screen with **Open Vendor Portal**. Keep case details private on that screen.

### Welcome and workspace entry

- **D-04:** Group the headline, two workspace buttons, and a short guest-access note beside the document-stack illustration on desktop. Put the controls and note above the static illustration on mobile. The note should tell users in one line that entry requires no sign-in and both views share the current browser's demo.
- **D-05:** Lead with one clear action per role. The Vendor Portal leads with **Start application**. When a draft is available, use **Continue application**. Procurement opens on its case workspace. Its empty state briefly explains that submitted applications appear there and links to the Vendor Portal. Expose actions as their destinations become available in the planned phases.
- **D-06:** Use language and interactions a vendor or procurement user would recognize. In the vendor flow, use **Upload Document** and **Submit for review**. The user chooses the files, reviews the populated application, and submits it. The system runs the review and decides the outcome after submission. The synthetic document chooser supplies sample files to this same workflow.

### Planner discretion

Choose the guest session implementation, route structure, and precise short copy. Preserve the browser isolation, backend authorization, and end-user wording established above.

</decisions>

<canonical_refs>
## Canonical References

Read these before planning or implementing.

- `.planning/ROADMAP.md` — Phase boundaries and success criteria. Apply the guest-entry decision above when interpreting the Phase 1 sign-in criterion.
- `.planning/REQUIREMENTS.md` — `BASE-01`, `AUTH-01`, `AUTH-02`, and `UI-01`, plus the downstream intake, evidence, and demo requirements.
- `.planning/PROJECT.md` — Project constraints, interviewer experience, and the existing demo-fixture intent. Apply the document chooser decision below when planning how users obtain sample files.
- `PROJECT.md` — Shared app architecture, Firebase identity, backend case authorization, private storage, and evidence provenance.
- `UI_SPEC.md` — Theme, typography, primitives, responsive shell, and welcome illustration and fallback. Use the workspace buttons in D-01 for the welcome CTA.
- `Problem_statement.md` — Vendor and procurement responsibilities, conditional evidence, and the basis for required fields and checks.
- `evals.md` — Synthetic scenario inventory, isolation checks, and expected decision and evidence behavior.
- `asa-case-study.pdf` — Case-study deliverables and guidance on synthetic test inputs.

</canonical_refs>

<code_context>
## Existing Code Insights

- The Graphify code scan returned no application graph. The repository inventory showed project documents and no Next.js source, shared controls, or auth implementation to reuse.
- Establish the shared shell, the role entry points, and the backend access check as integration points for later intake, run, and file routes.

</code_context>

<specifics>
## Specific Ideas

- The evaluator can start a case in the Vendor Portal, open Procurement in the same browser, and inspect the same saved result once the downstream workflow is available.
- Example welcome microcopy is **No sign-in needed. Both workspaces share this browser’s demo.**

</specifics>

<deferred>
## Phase 2 Handoff

- **Document-first intake.** Let the vendor upload the documents they have together, then identify the documents and prefill the fields that can be extracted reliably. Ask only for facts the documents cannot establish or for a required document that is missing, unreadable, or needs replacement. Ask for early context only when it is needed to determine the evidence requirements. The vendor reviews and can correct the populated application before selecting **Submit for review**.
- **Synthetic document chooser.** In the demo, **Upload Document** opens an in-app dialog titled **Vendor’s Desktop**. It lists **Vendor 1**, **Vendor 2**, and **Vendor 3**. Selecting a vendor opens that folder. The user chooses one or more files from it. Those files enter the ordinary upload and extraction path. Finalize how the fixture packs cover the documented evaluation scenarios during the later fixture and evaluation work.
- **Field clarification.** Normalize harmless formatting differences using field-specific deterministic rules. Use deterministic rules and fixed copy to ask the vendor to confirm or correct a missing or conflicting value. Save the answer as the application value and retain the original extracted value, its source, and the provenance of the correction. Use bounded AI recovery when a reader needs help locating evidence in an unfamiliar document. Require a supporting excerpt and validate it in TypeScript before using the candidate. A field correction and documentary proof are distinct. Request evidence where the rule requires it and record **Pending** after submission if a compulsory check remains unresolved.
- **Later workspace behavior.** Procurement receives the full read-only list and history in Phase 4. The vendor corrects and resubmits through the regular application workflow. Phase 5 verifies the complete experience from a fresh browser session.

</deferred>

---

*Context gathered 2026-11-25.*
