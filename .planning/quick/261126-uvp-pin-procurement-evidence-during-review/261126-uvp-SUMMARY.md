---
status: complete
completed: 2026-11-26
---

# Procurement evidence stays visible during review

An open source pane now pins beside the findings in procurement when the viewport is at least 1100 px wide and 540 px tall. The pane fits the viewport and can scroll to its application values and other source documents. Narrow layouts use the existing tabs.

Five Playwright tests passed against local Firebase emulators. The desktop test scrolled the page by 900 px and found the PDF and Close source button still visible. The journeys also verified the 390 px and 768 px layouts, 200% browser zoom, Run Log source access, and focus restoration. ESLint, TypeScript, and the frontend detector passed. The code is in `4dee066`.
