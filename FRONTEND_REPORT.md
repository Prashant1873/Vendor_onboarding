# PS-2 frontend verification

Completed on 26 November 2026. Scope covers the welcome, vendor intake and correction, and procurement workspaces through application commit `4dee066`.

## Verification results

| Check | Result | Scope |
| --- | --- | --- |
| Frontend-skill automated report | **A+ · 100/100** | All **20/20** tooling suites passed using Frontend-skill commit `1ab5d9e`. |
| PS-2 source scan | **0 blocking and 0 advisory findings** | 49 source files. |
| PS-2 cognitive UX scan | **0/100** average and peak friction | 16 markup files. |
| PS-2 build checks | **Passed** | ESLint, TypeScript, and the optimized Next.js build at application commit `4dee066`. |
| PS-2 desktop evidence follow-up | **5/5 Playwright tests passed** | Application commit `4dee066`, local Firebase emulators. |
| PS-2 full emulator regression | **58/58 Playwright tests passed** | Earlier frontend baseline `838e395`, before the sticky evidence change. |

The A+ score combines the runner's tooling suites, source detector, and static UX scan. Frontend-skill's complete test tree also passed all 20 suites on clean Ubuntu and Windows checkouts. [GitHub Actions run](https://github.com/Prashant1873/frontend-skill/actions/runs/45862053788)

## Changes

- The app opens in dark mode by default. The header's **Light theme** button provides a keyboard-accessible switch. The browser restores a saved preference before rendering and retains it across both workspaces.
- All three vendor steps share one row at phone widths. Each label wraps within its own column, and the active step uses `aria-current="step"`.
- The browser tab, header, status indicators and shared controls use SVG marks. Font fallbacks match the existing IBM Plex Mono and Departure Mono metrics. The hero uses the system display fallback while HORIZON embedding rights are pending.
- The header controls and evidence source link provide a 44 px target. Reduced motion suppresses the added control movement.
- In procurement, the open source pane pins beside the findings in viewports at least 1100 px wide and 540 px tall. The pane can scroll to the application values and other documents. Narrower layouts use the Findings and Evidence tabs.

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
- At 1440 px, the selected PDF and Close source button stayed visible after scrolling down 900 px. Closing the preview returned focus to the control that opened it. The follow-up also covered Run Log source access and both narrow layouts. [Procurement evidence verification](.planning/quick/261126-uvp-pin-procurement-evidence-during-review/261126-uvp-SUMMARY.md)

The earlier rendered detector scan returned zero findings across six Chromium states covering both welcome themes, narrow welcome and intake, the chooser, and the empty procurement workspace. The desktop evidence follow-up used the Playwright checks above.

## Reproduce the report

From the PS-2 root, run the report with the sibling Frontend-skill checkout at commit `1ab5d9e`.

```powershell
New-Item -ItemType Directory -Force playwright-report/frontend-refinement | Out-Null
node ../Frontend-skill/scripts/test-report.mjs --target src --output playwright-report/frontend-refinement/skill-output-complete.md
```

The browser scan is under `playwright-report/frontend-refinement/`, and the latest procurement journey captures are under `playwright-report/pinned-procurement/`. [Raw automated scorecard](playwright-report/frontend-refinement/skill-output-complete.md)
