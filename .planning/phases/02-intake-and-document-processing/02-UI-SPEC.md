---
phase: "02"
slug: intake-and-document-processing
status: verified
shadcn_initialized: false
preset: none
created: "2026-11-26"
---

# Phase 2 UI design contract

Use the [root UI specification](../../../UI_SPEC.md#main-screens) and the [Phase 1 document-first handoff](../01-foundation-and-access/01-CONTEXT.md#phase-2-handoff) for behavior and copy. Existing shared navigation, buttons, alerts, typography, and focus tokens are the implementation baseline. [Phase 04.1](../04.1-product-ui-and-accessibility/04.1-UI-SPEC.md) owns the midnight-blue theme migration and the new welcome hero.

## Design System

| Surface | Components and behavior |
| --- | --- |
| Vendor case | Existing WorkspaceShell, Action, and Alert. Render upload first, grouped extracted fields second, then **Submit for review**. |
| Evidence chooser | Adapt the Watermelon UI Dialog pattern with one Radix modal. **Vendor’s Desktop** shows Vendor 1 through Vendor 3, folder navigation, labelled file checkboxes, and **Use selected files**. A labelled local multi-file input sends files through the same intake handler. |
| Review | Use labelled text fields and selections, short evidence excerpts with document names and 1-indexed page numbers, inline alerts, and distinct submitted and extracted values when they differ. |
| Processing | Use labelled per-file progress and a polite live region for stage changes. Keep the last saved draft visible through recoverable failures. |

Use the root specification’s 4 px spacing scale, 44 px minimum primary touch targets, and supplied type scale. At 390 px, present a single column with the main action in normal flow. Keep the chooser focus contained and restore it when closed. File items, selected states, and reasons remain legible at 200% zoom and with reduced motion.

## Copywriting Contract

| Element | Copy |
| --- | --- |
| Upload trigger | **Upload Document** |
| Chooser title | **Vendor’s Desktop** |
| Folder controls | **Vendor 1**, **Vendor 2**, **Vendor 3** |
| Import action | **Use selected files** |
| Local input | **Choose files from this device** |
| Commit action | **Submit for review** |
| Recoverable upload error | **Upload failed**. Retry the named file. |
| Missing or unreadable input | Name the field or document and ask for the missing fact, a readable copy, or an applicable supporting document. |

## UI Considerations

| Category | Element(s) | Status | Resolution / Reason |
| --- | --- | --- | --- |
| Empty | Draft | ✅ covered | Opening an empty saved draft shows Upload Document and guidance on accepted evidence. |
| Partial | Batch and review | ✅ covered | Review shows successfully extracted fields when a different file fails, identifies the failed file, and offers retry. |
| Loading and error | Upload and extraction | ✅ covered | The affected file and page have progress or a recovery reason. Existing inputs survive retry. |
| Provenance | Review fields | ✅ covered | A confirmed value or correction displays its distinction from the original evidence and the page reference remains inspectable. |
| Overflow and focus | Intake and chooser | 🧪 backstop | At 390 px, 768 px, and 200% browser zoom, primary controls remain usable, tab order is logical, and closing the chooser restores focus to its trigger. |

## Registry Safety

| Registry | Blocks used | Approach |
| --- | --- | --- |
| Watermelon UI and Radix | Dialog composition | Inspect the documented source and dependency pins. Implement in the existing shared control family. |

**Validation:** Chromium verified company and proprietor flows at 390 px and 768 px, reduced motion, focus restoration, and actual 200% browser zoom. [Phase verification](02-VERIFICATION.md)
