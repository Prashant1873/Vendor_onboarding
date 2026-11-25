<!-- GSD:project-start source:PROJECT.md -->

## Project

**PS-2 Vendor Onboarding**

A case-study web application that takes synthetic Indian vendor submissions and automatically returns **Approved**, **Pending**, or **Rejected** with visible reasoning. Vendors can correct an issue in the portal and receive email links for non-approved outcomes. Procurement can inspect the shared case history, run stages, and evidence behind each decision.

**Core Value:** A vendor can submit evidence and get a correct, explainable onboarding decision and a clear next action without a staff approval step.

### Constraints

- **Architecture** — Use one Next.js TypeScript app on Cloud Run. GitHub and Cloud Build handle deployment. Firestore stores case history, private Cloud Storage holds documents, and Firebase Auth provides identity.
- **Evidence** — Read embedded text with PDF.js and use browser Tesseract.js for scans. Document AI retries eligible unreadable evidence. Vertex AI Gemini can request bounded recovery or propose source-backed field values.
- **Decisions** — TypeScript validates evidence, sets the final status, persists results, and controls notification side effects. Algorithmic cases use zero Gemini calls. The proposed recovery budget is two generation calls and 6,000 total tokens per run.
- **Notifications** — Use an in-app request plus Resend email for applicable non-approved outcomes. Verify actual delivery in a controlled inbox and use authorised case links.
- **UI** — Dark-first navy, white, and hot pink. Watermelon UI for functional primitives, Magic UI for live run events, and Canvas UI for the welcome illustration. Use IBM Plex Mono and Departure Mono, with HORIZON for the hero once the font and embedding rights are confirmed. Follow the specified Apple-inspired motion and reduced-motion alternatives.
- **Demo** — Use fictional Indian records and clearly identify simulated registry and bank checks. Show one happy path and four defined edge cases in the verification suite. The submitted video shows a happy path and at least one meaningful edge case.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:STACK.md -->

## Technology Stack

Technology stack not yet documented. Will populate after codebase mapping or first phase.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `$gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `$gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `$gsd-debug` for investigation and bug fixing
- `$gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `$gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->

## Project source documents

Use Graphify.

Use the [GSD project brief](.planning/PROJECT.md), [requirements](.planning/REQUIREMENTS.md), and [roadmap](.planning/ROADMAP.md) for phase planning. The root [project plan](PROJECT.md), [problem statement](Problem_statement.md), [UI specification](UI_SPEC.md), [evaluation plan](evals.md), and [job description](Job_Description.md) provide the decisions and context behind them.
