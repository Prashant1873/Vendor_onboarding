# Frontend Implementation Plan

Target mode is Operate. The welcome introduces a quiet, document-led workspace for vendors and procurement staff. The navy and hot-pink palette, document illustration and mono typography follow the product specification.

Design variance 4/10, motion intensity 3/10, visual density 5/10. The vendor flow stays spacious and procurement keeps a denser list and evidence view.

- [x] Inspect the Graphify map, shared controls, and current visual and accessibility evidence. Keep the existing Watermelon, Magic UI and Canvas UI adaptations.
- [x] Compare a compact vendor step rail, a connected step rail and the current wrapping layout. Use three equal columns on phones so each label can wrap within its own step and all three share a row.
- [x] Reuse shared components for SVG status icons and the brand mark. Add a Next.js favicon and theme tokens that keep the first visit dark, with an accessible way to switch to light mode. Match the existing mono fonts' fallback metrics.
- [x] Preserve the welcome and live-run motion. Add tactile feedback to the header controls and a short settling curve to the disclosure icon. Use instant state changes with reduced motion.
- [x] Check both themes for contrast, keyboard access, responsive reflow, and visible loading, error and empty states with the local demo.
- [x] Run the frontend skill checks and repository tests. Record findings, verification coverage and any constraints in the [frontend report](FRONTEND_REPORT.md).
