# Phase 4 UI Design Contract

**Status** Ready for planning

**Sources** `UI_SPEC.md`, `.planning/phases/01-foundation-and-access/01-CONTEXT.md`, and `04-CONTEXT.md`

## Shared controls and layout

Reuse the `WorkspaceShell`, `Action`, and `Alert` in `src/components/ui.tsx`, the existing Radix dialog in `src/components/vendor-desktop.tsx`, and the theme and fonts in `src/app/globals.css` and `src/app/layout.tsx`. Use dark navy `#050B19` for the canvas with the existing white text, hot-pink action token, and status tokens. Status combines text and color. Keep the existing IBM Plex Mono and Departure Mono roles. Use 16 px spacing between related sections, 24 px between panels, and 44 px targets for primary controls. Use 16 px padding at narrow widths. Keep state transitions readable with reduced motion. The Phase 04.1 contract covers the welcome illustration, component migration, and visual review matrix.

## Vendor intake and decision

- **Start application** opens a fresh case when there is no active application draft. **Continue application** resumes the initial draft if present. **Upload Document** opens **Vendor’s Desktop** with Vendor 1, Vendor 2, and Vendor 3 folders. Choose files, then review the populated form and select **Submit for review**. Retain the native file picker and restore focus to the invoking control after the chooser closes.
- Put the status, saved primary reason, and next action in one panel. **Correct details** opens the editable form and **Replace document** targets the affected evidence. Use **Resubmit** for the correction. A file or field failure retains the editable draft and shows a specific next action. The original **Pending** decision stays visible while the new revision processes, with both revision labels explicit. Announce the new **Approved** decision once when it arrives.
- Give **Revision history** one entry per revision with distinct decision and processing states. Keep the in-app request visible on email failure. Label accepted email as **Accepted by email provider** if shown. Retain **This case is unavailable in this browser** and **Open Vendor Portal** for inaccessible links.

## Procurement and evidence

- Show supplier, case ID, latest saved status, top reason, revision, and last run. Place **Search cases** and a **Status** filter above the list. Offer All statuses, Approved, Pending, and Rejected. A processing case remains discoverable under All statuses and under its last saved status if one exists. Show loading, no submitted cases, no matches, and retryable errors separately.
- On case selection, show the latest published decision, current processing stage, and **Revision history**. Render both **Live timeline** and **Run Log** from the same run data. A log row shows stage or tool, attempt or skip, time, measured duration where available, outcome, and a safe source label. Old telemetry can be labelled **Timing unavailable**. Only announce changes in meaningful stage or status.
- Show **Evidence** and **Findings** with labelled sections. Put them side by side when space permits and use labelled tabs at narrow widths. A finding with a document source opens the exact page and revision and moves focus to its evidence heading. Display a source excerpt when coordinates are unavailable. Keep the document on a light surface. Use a **Simulated reference** label for synthetic results. Mask sensitive identifiers in overview and email copy. Procurement has no correction or decision controls.

## UI Considerations

- At 390 px, the chooser and correction controls remain usable by keyboard and focus returns to the opener when the chooser closes.
- While a replacement revision processes, the previous decision keeps its revision label and the new revision shows a separate processing state.
- Run Log and timeline rows agree for the selected run, and selecting a historical finding opens its exact evidence without leaving that revision.
- Loading, empty, no-match, unavailable and recoverable-error states expose the relevant next action with visible focus.
