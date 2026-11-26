# PS-2 UI and theme specification

## Visual direction

Design a dark-first workspace for Indian vendor onboarding. Start with near-black midnight blue and layer ink-blue surfaces, fine blue-grey edges, and white type. Hot pink identifies the primary action and active selection. The welcome screen pairs a large display headline with a dimensional document stack. In the workspaces, use depth to help readers distinguish the active decision, the open evidence, and the history behind it.

Use Palantir’s AIP site as a reference for editorial scale, spatial depth, and how it visualises technical workflows. The PS-2 composition centres on a vendor’s documents and the evidence behind a decision. The signature product view is the decision beside its source document and run history. [Palantir AIP](https://www.palantir.com/platforms/aip) · [Project plan](PROJECT.md)

The [Phase 04.1 UI design contract](.planning/phases/04.1-product-ui-and-accessibility/04.1-UI-SPEC.md) applies this specification to product UI delivery and verification in GSD. The [Phase 1 decisions](.planning/phases/01-foundation-and-access/01-CONTEXT.md#implementation-decisions) govern workspace entry and document-first intake.

## Colour tokens

Dark is the default theme. Use a solid canvas on the welcome screen and in both workspaces. Give panels depth through progressively lighter navy surfaces and use borders to show where a surface begins. The original white of an uploaded document remains visible within its navy viewer frame.

| Token | Hex | Use |
| --- | --- | --- |
| `canvas` | `#020611` | Main background. |
| `surface` | `#0A1529` | Sidebar, cards, table rows, and evidence panels. |
| `surface-raised` | `#101F37` | Drawers, popovers, and selected elevated regions. |
| `field` | `#071122` | Input wells, search, and code or evidence excerpts. |
| `text` | `#FFFFFF` | Page titles, body text, and primary numbers. |
| `text-secondary` | `#CBD6E8` | Supporting copy, labels, and row details. |
| `text-muted` | `#A5B5CD` | Timestamps, page references, and secondary metadata. |
| `divider` | `#223650` | Decorative separators, table rules, and card borders. |
| `control-border` | `#627B9F` | Required input outlines and other boundaries users need to perceive. |
| `accent` | `#FF4FA3` | Primary action fill, focus rings, links, and active navigation marks. |
| `accent-ink` | `#050B19` | Text on filled pink controls. |
| `accent-hover` | `#FF75B8` | Primary action hover. |
| `accent-pressed` | `#F54398` | Primary action pressed state. |
| `accent-tint` | `#351A35` | Selected rows or active items paired with pink text or a pink marker. |
| `hero-edge` | `#8EAFFF` | Cool highlights along the document edges. |

Use navy ink on a filled hot-pink button. White on the canvas is **20.26:1**, pink on the raised surface is **5.42:1**, and accent ink on the default pink fill is **6.46:1**. Control borders reach **3.81:1** against the raised surface. Test the final rendered combinations against WCAG 2.2 AA, including at least **4.5:1** for normal text and **3:1** for large text and applicable non-text UI. [WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/)

### Status colours and labels

| Status or meaning | Text and icon | Background | Treatment |
| --- | --- | --- | --- |
| **Approved** | `#6DE4B0` | `#122F30` | Check icon and the label “Approved”. |
| **Pending** | `#FFD080` | `#342B21` | Clock icon and the label “Pending”. Pair it with the missing evidence or outstanding check. |
| **Rejected** | `#FF9A9A` | `#372432` | Circle alert icon and the label “Rejected”. Pair it with the confirmed reason. |
| **In progress** | `#A4C8FF` | `#142C49` | Activity icon and the current stage label. |
| **System error** | `#FF9A9A` | `#372432` | Label the actual failure, such as “Upload failed”, and show the available retry. |

Status colour reinforces the icon and label. Show processing and retry states in the run timeline. Keep the last saved business decision visible when a new revision is processing and label which revision each status belongs to. Use hot pink for brand actions and selection, and the semantic colours for outcomes.

## Typography

| Role | Typeface and weight | Desktop size / line height | Mobile size / line height |
| --- | --- | --- | --- |
| Welcome hero only | **HORIZON**, display face, supplied weight | `clamp(56px, 6.5vw, 96px)` / `0.98` | `clamp(36px, 7.5vw, 56px)` / `1.05` |
| Page title | **IBM Plex Mono**, 600 | `32 / 40 px` | `24 / 32 px` |
| Section heading | **IBM Plex Mono**, 600 | `20 / 28 px` | `18 / 26 px` |
| Body, input, and explanation | **IBM Plex Mono**, 400 | `14 / 22 px` | `16 / 24 px` for inputs and primary copy |
| Buttons, labels, and table data | **IBM Plex Mono**, 400 or 500 | `13 / 20 px` | `14 / 22 px` |
| Short technical markers | **Departure Mono**, regular | `12 / 18 px` | `12 / 18 px` |

Use Departure Mono for short stage tags, times, and run labels. Use IBM Plex Mono for longer, selectable identifiers and dense data. Use tabular numerals, balanced heading wraps, and 55–70 characters per line for explanatory copy. Allow legal names and long reasons to wrap. Truncated table values must have a full-text view in the row detail.

Self-host authorised WOFF2 assets. Load IBM Plex Mono first. Load HORIZON only on the welcome surface once the exact webfont file and embedding rights are confirmed. Use a bold system display sans as the temporary fallback. Departure Mono and IBM Plex are available under the SIL Open Font License through their official distributions. Check the font stack with the rupee symbol and synthetic Indian business names. [Departure Mono](https://departuremono.com/) · [IBM Plex typography](https://www.ibm.com/design/language/typography/typeface/) · [IBM Plex releases](https://github.com/IBM/plex/releases)

## Layout and geometry

| Element | Specification |
| --- | --- |
| Layout | Use a 4 px spacing base with `4, 8, 12, 16, 24, 32, 48, 64 px` steps. Use 16 px page padding on small screens, 24 px on tablets, and 32 px on desktop. |
| Desktop shell | 224 px navigation rail, 56 px header, and a fluid main region. Use a 12-column desktop grid with 24 px gutters, with a 1440 px content cap for dashboards. |
| Evidence split | At 1100 px or wider, use roughly 55% for document preview and 45% for findings. Use accessible tabs for Evidence and Findings on narrower screens. |
| Radius | 6 px for controls and evidence rows, 10 px for panels, 12 px for dialogs, and pill shapes for compact status tags. |
| Control size | 44 px for primary controls, touch targets, and vendor inputs. Dense desktop table rows use at least 44 px and support wrapping for selected or expanded content. |
| Elevation | Use 1 px borders, a subtle top edge on the active decision and evidence panels, and restrained shadows for floating layers. Keep forms and dense tables planar. Use a fixed layering order for base content, sticky navigation, popovers, and modal dialogs. |

At narrow widths, collapse the nav to a labelled menu, move secondary dashboard filters into a Sheet, and stack the vendor form in one column. Show vendor name, status, and next action without horizontal page scroll. Keep full-width evidence tables scrollable inside a labelled region when their columns need more room. Reserve stable space for loading states so the UI stays readable during OCR and updates.

## Welcome hero

Keep the PS-2 masthead and centre a hero up to 1440 px wide below it. From 1024 px, give five grid columns to the headline and actions and seven to the illustration. Align the copy and the centre of the artwork vertically. Use at least 48 px between the two regions on desktop and 32 px when stacked. Let the hero grow with wrapping and zoom.

1. Set **Vendor onboarding** as the single display headline. Allow a balanced two-line wrap on desktop. Follow it with **Submit vendor documents and see the evidence behind each decision.** Keep the sentence to a readable measure of about 44 characters.
2. Put **Open Vendor Portal** first in a filled pink button and **Open Procurement Workspace** second in an outlined navy button. Both open their workspaces directly. Place **No sign-in needed. Both workspaces share this browser’s demo.** immediately below them. Allow the buttons to wrap at tablet widths and stack at full width on phones.
3. Build a single orthographic illustration with three offset document planes above a recessed blue grid. Give the planes visible thickness, fine blue edge lighting, and softly graduated shadows onto the grid. Render the front sheet with abstract form lines and one pink scan line. Set the illustration against the solid canvas. Keep the artwork decorative and out of the keyboard and screen reader sequence. Show no labels, figures, or example case outcomes in the scene.
4. Below 1024 px show the full copy, actions, and guest note above the image. Reserve a `5 / 4` illustration frame on desktop and `4 / 3` below 1024 px. Render the same composition as WebP for narrow layouts, reduced motion, or canvas failure. On eligible desktops, show the still while the existing canvas renderer loads and switch only after its first frame. The artwork may settle once or show one scan pass. Keep the text and links usable throughout.

## Component sources

| Library | Selected components and placement | Adaptation |
| --- | --- | --- |
| **Watermelon UI** | Button for the hero and shared actions, Alerts and Badge for evidence errors and outcomes, Dialog for **Vendor’s Desktop**, Form and Select for intake, and Collapsible for review details. Use Data Table, Select and Sheet for procurement, with Pagination where records span pages. Use Tabs for Evidence and Findings in narrow layouts. | Extend the existing shared Action and Alert wrappers with the inspected source adaptations. Use semantic tokens and one accessible primitive family for focus, selection, and dismissal. Keep a labelled native file input in the upload drop area. |
| **Magic UI** | Animated List for new events in the live run timeline. | Adapt it to append persisted run events once per event ID, in chronological order. Keep the full history and pause auto-scroll while someone inspects earlier events. Render the same semantic list immediately under reduced motion. |
| **Canvas UI** | Wireframe Object for the original welcome document-stack illustration. | Extend the existing adapter and its WebP fallback. Use the wireframe treatment for document detail and a single scan pass, with filled surfaces and shadows supplying depth in both versions. |

Use Tailwind and semantic CSS tokens for styling. Use the shared primitive family for focus, selection, opening, and dismissal. Keep branded visual effects outside focusable controls and evidence content. [Watermelon UI components](https://ui.watermelon.sh/components) · [Watermelon Data Table](https://ui.watermelon.sh/components/data-table) · [Magic UI Animated List](https://magicui.design/docs/components/animated-list) · [Canvas UI](https://canvasui.dev/) · [Canvas UI Wireframe Object](https://canvasui.dev/docs/components/wireframe-object)

## Main screens

| Screen | Layout and information hierarchy | Primary interaction |
| --- | --- | --- |
| **Welcome** | Oversized headline and workspace actions beside the layered document illustration. Stack the artwork below the copy and actions on narrow screens. | **Open Vendor Portal** and **Open Procurement Workspace**. |
| **Vendor upload** | Show a focused upload surface, file count, and per-file progress. **Upload Document** opens **Vendor’s Desktop** with access to the device picker. The review form appears at the next step. | **Upload Document** before files are ready, then **Review details**. |
| **Vendor review** | Lead with fields or documents that need attention. Group the remaining Business, Tax, and Payment details in compact summaries that can be expanded and edited. Place source excerpts and page counts behind their matching field or document. | **Submit for review** with **Back** as a secondary action. |
| **Live run** | Show the current processing milestone and a short sequence of real stages. Show timings, IDs, tool attempts, and the complete persisted trace in **Run Log**. | **Run Log** is secondary. The app reveals the saved decision when it arrives. |
| **Decision and correction** | Lead with the status, one concise reason, and the saved next action. Open the affected field or file first and then reveal the review step. Keep the previous outcome visible with its revision label during reprocessing. | **Replace document** or **Correct details**, then **Review changes** and **Resubmit**. |
| **Procurement dashboard** | Prioritise supplier, saved status, short reason, and latest activity in the list. Use search and status filters. Opening a case leads with its saved outcome and reason. Findings, evidence, Run Log, and revision history open on demand. | Select a case, then select the relevant evidence or detail. |
| **Evidence detail** | Document at left and the structured finding at right on desktop. Show submitted, extracted, and reference-confirmed values with source and page labels. Mask sensitive identifiers in overview views. | Select a field to jump to the relevant page and highlight the region when coordinates exist. Use a quoted excerpt when they do not. |

The live sequence shows when the workflow receives evidence, reads text, checks fields, retries OCR, and saves the decision. Show Document AI and Gemini when their calls occur. Keep runtime stages distinct from **Approved**, **Pending**, and **Rejected**. The procurement view is read-only for decisions. [Project workflow](PROJECT.md#run-flow) · [Evaluation cases](evals.md#happy-path-and-case-study-edge-cases)

## Progressive disclosure and copy

- Keep one active panel in each vendor state and one primary action when the vendor needs to act. Use a short labelled progress indicator that exposes the current step to assistive technology. Previous steps are available while editing. The saved draft, active run, or published decision determines which state can reopen.
- Keep one useful sentence per default panel when a heading and control need context. Put errors next to the affected control. Move identifiers, raw excerpts, timestamps, technical tool details, and full findings into labelled details, tabs, or the Run Log. Avoid repeating a title, reason, or status in adjacent panels.
- Place restrained depth and lighting in the welcome scene and active-work panel. Use the step transition and real document progress to give the experience a clear sense of movement. Keep imagery decorative, text easy to scan, and CTA contrast stable across animation and fallback states.
- Move keyboard focus to the new step heading after an explicit transition. Return focus after dismissing a chooser, sheet, or details panel. Background polling preserves focus, selection, and scroll. [Phase 04.1 UI design contract](.planning/phases/04.1-product-ui-and-accessibility/04.1-UI-SPEC.md)

## Motion specification

Follow Apple’s Human Interface Guidelines for purposeful feedback, meaningful direction, and accessible alternatives. Use brief feedback for controls and a near critically damped spring when a panel or item moves into place. These numbers are project presets inspired by Apple’s duration and bounce guidance. Implement the springs in `motion/react` and use CSS transitions for small opacity or transform changes. [Apple Motion guidelines](https://developer.apple.com/design/human-interface-guidelines/motion) · [Apple’s Animate with springs](https://developer.apple.com/videos/play/wwdc2023/10158/) · [Motion transition options](https://motion.dev/docs/react-transitions)

| Event | Normal motion | Reduced motion |
| --- | --- | --- |
| Button press and hover | 120 ms ease-out. A press can scale to `0.98` and return on release. Focus and state feedback appear immediately. | Immediate state change. |
| Tooltip or compact popover | 140–160 ms ease-out with opacity and no more than 4 px of translation. | Immediate or a short opacity fade. |
| Evidence Sheet or detail pane | Spring with `visualDuration: 0.26`, `bounce: 0`. Enter from the side where the pane belongs and dismiss in the reverse direction. | Immediate or a short opacity fade, with focus restored to the trigger. |
| Newly recorded run event | 180 ms ease-out with opacity and up to 6 px of vertical movement. Animate each new event once. | Append the same labelled event immediately. |
| Decision or error appears | 160 ms crossfade of the badge or notice. Publish the outcome and move attention to the reason when appropriate. | Immediate text update with the same accessible announcement. |
| Welcome illustration | One scan pass or a subtle settling transition, up to 800 ms. Stop rendering when idle and pause when off-screen or when the tab is hidden. | Use the static frame and skip mounting the canvas effect. |

Keep native scrolling. Animate opacity and transforms for UI transitions and avoid expensive full-screen effects. Processing indicators can show page counts and elapsed time from real events. Use an indeterminate status when total work is unknown. Announce major stage changes and the final result without reading every progress tick. [Apple reduced motion guidance](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria)

## Interaction and acceptance checks

- **Keyboard and focus.** All fields, uploads, filters, rows, tabs, and document controls are usable by keyboard. Use a 2 px pink focus ring with an offset. On pink controls, use a navy gap and an outer ring visible against the surface. Label icon-only controls and return focus after a dialog or sheet closes.
- **Errors and recovery.** Show errors inline beside the relevant field and give a specific next action. Preserve draft values on recoverable errors. Use an alert dialog when discarding an in-progress revision would lose work.
- **Empty and loading states.** Give an empty state one next action. Show a structural skeleton while loading a case or dashboard and visible status when upload, extraction, or verification is underway.
- **Decision provenance.** Verify the happy path, missing beneficiary, OCR recovery, and rejected payee across the vendor and procurement views. Check that the same revision, status, and reason appear in both. Verify that the evidence links point to the correct page and revision.
- **Workflow sequence.** Before upload, check that future fields and submit controls are out of the keyboard sequence. After upload, check that review opens only when chosen. Go back, reload a saved draft, retry a failed upload, and complete a same-case correction. Check that one explicit submit or resubmit creates one review run and that opening procurement detail preserves the chosen revision.
- **Visual review.** Capture the welcome, intake or chooser, and decision or procurement evidence views at 390 px and 1440 px. Review the 768 px layout, 200% browser zoom, and system reduced motion. Compare the still and live artwork for composition and layout stability. Test long names and loading with a failed canvas render or absent HORIZON font. Confirm that workspace entry, the decision reason, and the next action remain usable. [Evaluation plan](evals.md)
