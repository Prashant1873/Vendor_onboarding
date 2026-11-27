---
status: complete
completed: 2026-11-27
---

# Vendor desktop redesign

The chooser has a title bar, vendor folder shortcuts, a PDF file window, and a taskbar for device uploads and file selection. Keyboard focus moves into the folder and returns to its shortcut when the vendor goes back. Existing sample PDFs and the single-file replacement flow remain available.

ESLint and TypeScript passed. Twelve Playwright scenarios passed across the test run and a retry. They covered the vendor journey at 390, 768, and 1440 pixels and at 200% browser zoom, sample and device uploads, and Pending-to-Approved replacement. The native PDF intake scenario passed on retry after a decision timed out on the first run. A separate 320-pixel light-mode check confirmed keyboard navigation and device picker access. The feature commit is `5a8abdc`.
