---
phase: quick-261129-swa
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - .planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md
  - .planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md
  - README.md
autonomous: true
requirements:
  - RELEASE-01
  - RELEASE-02
estimate:
  tokens: 12000
  raw_tokens: 12000
  tasks: 2
  confidence: low
must_haves:
  truths:
    - "Evaluator handoff (05-SUBMISSION.md) uses Talos — Vendor Onboarding branding, names ps2-vendor-00013-2rk as the active evaluator revision, notes that PS-2 Vendor Onboarding Demo.mp4 was captured on initial revision ps2-vendor-00005-rfr before Talos branding, live draft intake, optional decision email, and visual polish updates, and documents the live email option."
    - "Deployment record (05-DEPLOYMENT.md) records commit f3556fcc9421b95817f6d65d71d58fdc5feb1206, Cloud Build dd2d8d86-61ed-4c5e-b617-ff07d3aa3971, active revision ps2-vendor-00013-2rk, digest sha256:26e5a2b0cdcb2fd58e874161ef1a16b2af304e12b05c7dae5465d37bfb651ee9, rollback revision ps2-vendor-00010-4tx, ps2-resend-controlled-uat:1 email configuration, Talos branding, and post-promotion release-smoke verification (2/2 passed)."
    - "README.md uses the Talos — Vendor Onboarding heading and introduces the Talos platform name while preserving all PS2_* environment variables, Cloud Build/Run instructions, and demo-ps2 local emulator setup."
  artifacts:
    - path: ".planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md"
      provides: "Updated Talos evaluator handoff, active revision ps2-vendor-00013-2rk, historical recording note, and optional decision email walkthrough guidance"
    - path: ".planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md"
      provides: "Updated Cloud Run release table, email-enabled revision configuration, Talos branding note, and post-promotion smoke verification record"
    - path: "README.md"
      provides: "Updated Talos — Vendor Onboarding title and intro with unchanged technical runbooks"
  key_links:
    - from: ".planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md"
      to: ".planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md"
      via: "Shared active evaluator revision ps2-vendor-00013-2rk and live service origin https://ps2-vendor-k6ya6apydq-uc.a.run.app"
    - from: "README.md"
      to: ".planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md"
      via: "Consistent Talos — Vendor Onboarding product title and Evaluator handoff link"
---

<objective>
Synchronize the Phase 5 evaluator handoff, Cloud Run deployment record, and repository README with the promoted Talos Cloud Run release (`ps2-vendor-00013-2rk`).

Purpose: Ensure evaluators and operators reading the handoff, deployment log, and README see exact commit, build, digest, revision, rollback, Resend email, Talos branding, and smoke-test provenance without modifying `.planning/STATE.md` or creating git commits (left to the orchestrator).
Output: Updated `.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md`, `.planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md`, and `README.md`, plus `.planning/quick/261129-swa-redeploy-talos-release-and-sync-handoff-/261129-swa-SUMMARY.md`.
</objective>

<execution_context>
@~/.gemini/antigravity/gsd-core/workflows/execute-plan.md
@~/.gemini/antigravity/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md
@.planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md
@.planning/phases/05-deployment-and-evaluation/05-INBOX-UAT.md
@README.md
</context>

<tasks>

<task type="auto">
  <name>Task 1: Sync Phase 5 evaluator handoff and Cloud Run deployment record for ps2-vendor-00013-2rk</name>
  <files>.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md, .planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md</files>
  <read_first>
    - .planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md
    - .planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md
    - .planning/phases/05-deployment-and-evaluation/05-INBOX-UAT.md
  </read_first>
  <action>
    Update `.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md`:
    1. Update the top heading and live demo link wording to use `Talos — Vendor Onboarding` (for example, `# Talos — Vendor Onboarding — Evaluator handoff` and `[Open the live Talos — Vendor Onboarding demo](https://ps2-vendor-k6ya6apydq-uc.a.run.app)`).
    2. Keep the recording metadata (`PS-2 Vendor Onboarding Demo.mp4`, **1 minute 34 seconds**, H.264, 1440 × 900, SHA-256 `499e50a0f44ed52767e9e65e6f97d1e5c5da24efd771fa45801de619f31277fb`) and source repository link (`https://github.com/Prashant1873/Vendor_onboarding`).
    3. Update the revision paragraph to state that the active evaluator revision is `ps2-vendor-00013-2rk`, and accurately clarify that `PS-2 Vendor Onboarding Demo.mp4` was captured on the initial verified evaluator revision (`ps2-vendor-00005-rfr`) before the Talos branding, live draft intake progress, optional decision email, and visual polish updates; note that the promoted `ps2-vendor-00013-2rk` revision passed the post-promotion live smoke suite (`tests/release-smoke.spec.ts` 2/2) and retains the same vendor, correction, and procurement behavior.
    4. In the walkthrough and closing paragraph, note the live email option: vendors can enter the authorized demo inbox in **Decision email** on the review step (or use **Email my decision** on an existing submitted case in the original browser) alongside in-app correction notices, while referencing [inbox verification](05-INBOX-UAT.md) for the controlled delivery evidence.

    Update `.planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md`:
    1. Update the release table rows to the promoted Talos release:
       - `Source`: GitHub `Prashant1873/Vendor_onboarding`, branch `main`, commit `f3556fcc9421b95817f6d65d71d58fdc5feb1206`
       - `Build`: Cloud Build `dd2d8d86-61ed-4c5e-b617-ff07d3aa3971`, `us-central1`, from push trigger `ps2-main-release`
       - `Evaluator revision`: `ps2-vendor-00013-2rk`, 100% traffic
       - `Image digest`: `sha256:26e5a2b0cdcb2fd58e874161ef1a16b2af304e12b05c7dae5465d37bfb651ee9`
       - `Verified rollback revision`: `ps2-vendor-00010-4tx`
       - Add or update a row/note for `Notice configuration`: `PS2_NOTICE_FROM`, `PS2_NOTICE_RECIPIENT`, `PS2_NOTICE_ORIGIN`, and Secret Manager `RESEND_API_KEY` from `ps2-resend-controlled-uat:1`.
    2. Update the Cloud Build execution URL to `https://console.cloud.google.com/cloud-build/builds;region=us-central1/dd2d8d86-61ed-4c5e-b617-ff07d3aa3971?project=494416418847`.
    3. Record the Talos branding (`Talos — Vendor Onboarding` page title and `Talos` header brand with the old product prefix removed from the UI), the email-enabled revision configuration (`ps2-resend-controlled-uat:1`), and post-promotion verification (`tests/release-smoke.spec.ts` 2/2 passed: `hosted approved sample` and `hosted case isolation`, live `Talos — Vendor Onboarding` title and `Talos` header brand check, and local `npm run test:foundation` passing 63 tests with 15 skipped).
    4. Preserve existing architecture, IAM, bucket, provider, timing retention, and rollback command guidance. Do NOT modify `.planning/STATE.md` and do NOT run `git commit`.
  </action>
  <verify>
    <automated>node -e "const fs = require('fs'); const sub = fs.readFileSync('.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md', 'utf8'); const dep = fs.readFileSync('.planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md', 'utf8'); const subChecks = ['Talos — Vendor Onboarding', 'ps2-vendor-00013-2rk', 'ps2-vendor-00005-rfr', '499e50a0f44ed52767e9e65e6f97d1e5c5da24efd771fa45801de619f31277fb', 'Decision email']; const depChecks = ['f3556fcc9421b95817f6d65d71d58fdc5feb1206', 'dd2d8d86-61ed-4c5e-b617-ff07d3aa3971', 'ps2-vendor-00013-2rk', 'sha256:26e5a2b0cdcb2fd58e874161ef1a16b2af304e12b05c7dae5465d37bfb651ee9', 'ps2-vendor-00010-4tx', 'ps2-resend-controlled-uat:1', 'PS2_NOTICE_FROM', 'PS2_NOTICE_RECIPIENT', 'PS2_NOTICE_ORIGIN', 'RESEND_API_KEY', 'tests/release-smoke.spec.ts', 'Talos — Vendor Onboarding']; for (const s of subChecks) { if (!sub.includes(s)) throw new Error('05-SUBMISSION.md missing: ' + s); } for (const s of depChecks) { if (!dep.includes(s)) throw new Error('05-DEPLOYMENT.md missing: ' + s); } console.log('Phase 5 docs verified');"</automated>
  </verify>
  <acceptance_criteria>
    - `.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md` includes `Talos — Vendor Onboarding` in heading and live demo link, sets `ps2-vendor-00013-2rk` as active evaluator revision, explains that `PS-2 Vendor Onboarding Demo.mp4` (`499e50a0...`) reflects initial revision `ps2-vendor-00005-rfr` prior to Talos branding, live draft intake, optional decision email, and visual polish updates, and documents the live decision email option.
    - `.planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md` table and body contain commit `f3556fcc9421b95817f6d65d71d58fdc5feb1206`, build `dd2d8d86-61ed-4c5e-b617-ff07d3aa3971`, revision `ps2-vendor-00013-2rk`, digest `sha256:26e5a2b0cdcb2fd58e874161ef1a16b2af304e12b05c7dae5465d37bfb651ee9`, rollback `ps2-vendor-00010-4tx`, `ps2-resend-controlled-uat:1` Resend notice config, Talos branding check, and `tests/release-smoke.spec.ts` 2/2 pass plus `npm run test:foundation` 63 passed (15 skipped).
  </acceptance_criteria>
  <done>Evaluator handoff and Cloud Run deployment documentation match the promoted Talos revision `ps2-vendor-00013-2rk`.</done>
</task>

<task type="auto">
  <name>Task 2: Update README.md with Talos — Vendor Onboarding title and intro while preserving technical instructions</name>
  <files>README.md</files>
  <read_first>
    - README.md
  </read_first>
  <action>
    Update `README.md`:
    1. Replace the top-level Markdown H1 heading on line 1 with `# Talos — Vendor Onboarding`.
    2. Update the opening paragraph immediately under line 1 to introduce **Talos** as the platform name (for example: `**Talos** evaluates synthetic Indian vendor evidence and returns an Approved, Pending, or Rejected decision with the reason, source evidence, and any corrective action. Each browser gets a private Firebase guest identity.`).
    3. Keep every technical instruction, local command, Cloud Run/Cloud Build procedure, `PS2_*` environment variable name, Secret Manager instruction, and local emulator project identifier (`demo-ps2`) unchanged and accurate.
    4. Do NOT edit `.planning/STATE.md` and do NOT run `git commit` (the orchestrator handles `STATE.md` and the docs commit).
  </action>
  <verify>
    <automated>node -e "const fs = require('fs'); const readme = fs.readFileSync('README.md', 'utf8'); if (!readme.startsWith('# Talos — Vendor Onboarding\n') && !readme.startsWith('# Talos — Vendor Onboarding\r\n')) throw new Error('Missing Talos H1'); for (const s of ['Talos', 'PS2_FIREBASE_PROJECT_ID', 'PS2_NOTICE_FROM', 'PS2_RELEASE_LIVE', 'demo-ps2']) { if (!readme.includes(s)) throw new Error('README missing: ' + s); } console.log('README verified');"</automated>
  </verify>
  <acceptance_criteria>
    - `README.md` starts with `# Talos — Vendor Onboarding` and mentions `Talos` in its intro paragraph.
    - `README.md` retains all technical commands, `PS2_*` environment variable names (`PS2_FIREBASE_PROJECT_ID`, `PS2_NOTICE_FROM`, `PS2_RELEASE_LIVE`, etc.), and emulator project `demo-ps2`.
  </acceptance_criteria>
  <done>`README.md` reflects the Talos platform branding with all operational and local development instructions preserved.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Public documentation and handoff artifacts | Markdown files are committed to a public GitHub repository; they must never expose Secret Manager secret payloads, Resend API keys, or unauthorized mailbox addresses. |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-quick-01 | Information Disclosure | `05-SUBMISSION.md`, `05-DEPLOYMENT.md`, `README.md` | medium | mitigate | Reference only Secret Manager secret version name (`ps2-resend-controlled-uat:1`) and env var names (`PS2_NOTICE_FROM`, `PS2_NOTICE_RECIPIENT`, `PS2_NOTICE_ORIGIN`, `RESEND_API_KEY`); omit secret values and personal inbox addresses. |
| T-quick-SC | Tampering | npm/pip/cargo installs | high | mitigate | Documentation-only quick plan; no packages installed and lockfile remains unchanged. |
</threat_model>

<verification>
1. Run the two automated `node -e` checks from Tasks 1 and 2 and confirm both exit 0.
2. Run `git diff --stat` and `git diff` to verify only `.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md`, `.planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md`, and `README.md` were modified (`.planning/STATE.md` untouched).
</verification>

<success_criteria>
- `.planning/phases/05-deployment-and-evaluation/05-SUBMISSION.md`, `.planning/phases/05-deployment-and-evaluation/05-DEPLOYMENT.md`, and `README.md` are synchronized with the verified `ps2-vendor-00013-2rk` Talos Cloud Run release.
- No secrets, API keys, or personal mailbox addresses are written into tracked docs.
- `.planning/STATE.md` is left unmodified for the orchestrator, and `.planning/quick/261129-swa-redeploy-talos-release-and-sync-handoff-/261129-swa-SUMMARY.md` is created by the executor.
</success_criteria>

<output>
Create `.planning/quick/261129-swa-redeploy-talos-release-and-sync-handoff-/261129-swa-SUMMARY.md` when done. Do not update `.planning/STATE.md` or commit files; return control to the orchestrator for state update and docs commit.
</output>
