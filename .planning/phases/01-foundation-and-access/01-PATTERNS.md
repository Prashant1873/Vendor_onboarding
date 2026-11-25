# Phase 01 Foundation and access pattern map

**Mapped** 2026-11-25  
**Files analyzed** 9 proposed file groups  
**Analogs found** 0 / 9

The Graphify application scan returned an empty graph. The Git index contains planning documents and configuration, so Phase 01 establishes the application's first implementation conventions. The paths below describe likely responsibilities. The planner chooses final paths and whether to combine related files.

## File Classification

| Proposed file or group | Role | Data flow | Closest analog |
| --- | --- | --- | --- |
| `package.json`, `tsconfig.json`, Next.js and local runtime configuration | config | request-response | None |
| `app/layout.tsx`, global styles, shared controls | component | request-response | None |
| `app/page.tsx`, welcome illustration and entry controls | component | event-driven | None |
| Vendor and procurement workspace entry pages | route | request-response | None |
| Firebase initialization and browser guest identity | provider | event-driven | None |
| Guest session establishment and verification | service | request-response | None |
| Shared case, run, and file authorization | utility | request-response | None |
| Case link handling and unavailable-state view | route | request-response | None |
| Phase 01 guest entry, isolation, and responsive shell checks | test | request-response | None |

## Pattern Assignments

- Use D-01 and D-04 through D-06 in [01-CONTEXT.md](01-CONTEXT.md) for the welcome and workspace entry points. Use the project UI specification for shared tokens, typography, controls, focus, and responsive layout.
- Use D-02 and D-03 for guest identity and access. Preserve one browser's shared session across both entry points. Resolve the Firebase guest identity mechanism and routing in the plan.
- Use BASE-01 and UI-01 in [requirements](../../REQUIREMENTS.md) for the single-app foundation. Apply D-01 where AUTH-01 describes pre-provisioned accounts.

## Shared Patterns

- Require the server's verified session identity when reading cases, runs, or files. Authorize the case before issuing a private file URL. Keep procurement read-only.
- Use the same unavailable-case experience when the current session cannot access a linked case. Keep case details private on that screen.
- Reuse the shell, shared controls, focus styles, and responsive tokens across both workspace entry points. Plan a same-browser and separate-browser check for the session boundary.

## No Analog Found

All groups above require greenfield implementation. Phase research was disabled. The phase context, roadmap, requirements, and project source documents provide the planning inputs for these groups.

## Metadata

**Analog search scope** Graphify application scan and repository Git index  
**Tracked application files scanned** 0  
**Pattern extraction date** 2026-11-25
