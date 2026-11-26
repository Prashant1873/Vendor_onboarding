# PS-2 frontend verification

Reviewed on 26 November 2026. Scope covers the welcome, vendor intake and correction, and procurement workspaces.

## Changes

- Dark remains the default. The header's **Light theme** button provides a keyboard-accessible switch. The browser restores a saved preference before rendering and retains it across both workspaces.
- All three vendor steps share one row at phone widths. Each label wraps within its own column, and the active step uses `aria-current="step"`.
- The browser tab, header, status indicators and shared controls use SVG marks. Font fallbacks match the existing IBM Plex Mono and Departure Mono metrics. The hero uses the system display fallback while HORIZON embedding rights are pending.
- The header controls and evidence source link provide a 44 px target. Reduced motion suppresses the added control movement.

## Contrast

Calculated from the active theme tokens using relative luminance. The Playwright workspace checks also measure rendered primary controls and keyboard focus.

| Pair | Dark | Light |
| --- | ---: | ---: |
| Primary text on panel | 18.23:1 | 16.88:1 |
| Secondary text on panel | 12.43:1 | 9.28:1 |
| Muted text on canvas | 9.45:1 | 5.61:1 |
| Primary action ink on pink | 6.46:1 | 6.46:1 |
| Focus indicator on raised surface | 5.42:1 | 6.96:1 |
| Control border on field | 4.36:1 | 4.01:1 |
| Approved | 9.07:1 | 6.40:1 |
| Pending | 9.64:1 | 6.72:1 |
| Rejected | 7.08:1 | 6.50:1 |
| In progress | 8.27:1 | 7.16:1 |
| Alert | 9.11:1 | 7.50:1 |

## Browser coverage

- The light-theme journey at 390 px covers loading, an empty procurement list, upload and review, a Pending decision, a failed replacement upload, retry, approval, and the source PDF page in procurement.
- The dark-theme journeys at 768 px and 1440 px cover approval, keyboard or pointer navigation, and the source PDF. The welcome checks also cover reduced motion, the still illustration, graphics-context loss, and unavailable webfonts.
- The 320 px check covers the keyboard theme switch, persistence after reload, contrast, the SVG favicon response, and the single-row progress indicator without horizontal scrolling.
- At 200% Chromium zoom, keyboard navigation, the upload chooser, submission, procurement evidence, and recovery from an unavailable case work without horizontal page overflow.

All 58 Playwright tests passed against the local Firebase emulators. ESLint, TypeScript, and the optimized production build passed.

## Frontend skill checks

The source detector returned zero findings on the application files. The bundled browser detector returned zero findings across six rendered states in Chromium, covering both welcome themes, narrow welcome and intake, the chooser, and the empty procurement workspace. The UX scanner returned a peak friction score of 0/100 across 16 markup files.

The installed skill's 20-suite runner reported 4 passes and 16 failures, which produced its automatic grade of D (68/100). Fifteen test entry points are absent from the installation. The detector suite passed 25 assertions and could not run nine fixture assertions because their HTML files are absent. The static HTML parser modules are also missing, so the bundled detector fell back to regex for static HTML. The grade reflects those gaps in the local skill installation.

The raw skill output and local screenshots are under `playwright-report/frontend-refinement/`.
