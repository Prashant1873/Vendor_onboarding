import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { cpus, platform } from "node:os";
import { expect, test, type Page } from "@playwright/test";
import { decisionFixtures, gstin, legalName, pan } from "./decision-fixtures";
import { enterRelease, exactSourcePath, liveRelease, readReleaseRun, requireCaseId, uploadReleaseFiles, type ReleaseRun } from "./release-browser";
import { correctedFile, fixtureVersion, releaseCases, releaseFiles, type ReleaseCase } from "./release-fixtures";

const expectedApproved = decisionFixtures.complete.expected;
type Expected = typeof releaseCases[ReleaseCase]["expected"];
const key = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 16);
const modelDisabled = process.env.PS2_RELEASE_MODEL_DISABLED === "1";
const benchmark = process.env.PS2_RELEASE_BENCH === "1";

test.skip(!liveRelease, "Hosted release verification is opt-in.");
test.use({ viewport: { width: 1440, height: 900 } });

function verifyDecision(run: ReleaseRun, expected: Expected) {
  const decision = run.decision;
  expect(decision).toMatchObject({ status: expected.status, rulesVersion: "ps2-demo-v1", referenceVersion: "ps2-fictional-v1" });
  expect(decision?.referenceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const finding = decision?.findings.find(({ id }) => id === decision.primaryFindingId);
  expect(finding).toMatchObject({ code: expected.code, result: expected.result, reason: expected.reason });
  expect(finding?.action).toBe("action" in expected ? expected.action : undefined);
  if ("sourceId" in expected) expect(finding?.sources).toContainEqual(expect.objectContaining({ kind: "synthetic", id: expected.sourceId }));
  if (expected.status === "Approved") expect(run).not.toHaveProperty("notice");
  else expect(run.notice).toMatchObject({ reason: expected.reason, action: "action" in expected && expected.action });
  return finding;
}

function verifyTools(run: ReleaseRun, scenario: ReleaseCase, disabled = false) {
  const attempts = run.attempts;
  const expected = scenario === "Gemini grounding" && !disabled
    ? ["gemini-count", "gemini"] : releaseCases[scenario].expected.attempts;
  expect(attempts.map(({ provider }) => provider)).toEqual(expected);
  for (const attempt of attempts) {
    expect(attempt.providerDurationMs).toBeGreaterThanOrEqual(0);
    expect(attempt.page).toBe(1);
  }
  if (scenario === "recoverable scan" || scenario === "unreadable scan") {
    expect(run.events).toContainEqual(expect.objectContaining({ label: "Browser OCR", outcome: "unreadable", evidence: expect.objectContaining({ page: 1 }) }));
    expect(attempts[0].state).toBe(scenario === "recoverable scan" ? "recovered" : "unresolved");
  }
  if (scenario === "browser OCR") expect(run.events).toContainEqual(expect.objectContaining({ label: "Browser OCR", outcome: "readable" }));
  if (scenario !== "Gemini grounding" || disabled) return;
  const generations = attempts.filter(({ provider }) => provider === "gemini");
  expect(generations.length).toBeLessThanOrEqual(2);
  let input = 0;
  let generated = 0;
  let total = 0;
  for (const attempt of generations) {
    expect(attempt.usage?.unknown).not.toBe(true);
    expect(attempt.usage?.input).toBeGreaterThan(0);
    expect(attempt.usage?.input).toBeLessThanOrEqual(2500);
    expect(attempt.usage?.generated).toBeLessThanOrEqual(500);
    input += attempt.usage.input;
    generated += attempt.usage.generated;
    total += attempt.usage.total;
  }
  expect(input).toBeLessThanOrEqual(5000);
  expect(generated).toBeLessThanOrEqual(1000);
  expect(total).toBeLessThanOrEqual(6000);
  const document = run.revision.files.find(({ name }) => name === releaseCases[scenario].file);
  expect(generations[0]).toMatchObject({ state: "recovered", fileId: document?.id,
    candidates: [expect.objectContaining({ field: "holder", value: legalName,
      source: expect.objectContaining({ fileId: document?.id, generation: document?.generation, page: 1, excerpt: `Account Title: ${legalName}` }) })] });
}

async function submitFixture(page: Page, scenario: ReleaseCase, expected = releaseCases[scenario].expected, procurement?: Page) {
  const headers = await enterRelease(page);
  const files = await releaseFiles(page, scenario);
  await page.getByRole("button", { name: "Start application" }).click();
  const caseId = await requireCaseId(page);
  if (procurement) await procurement.goto("/procurement");
  let start = performance.now();
  if (procurement) await page.evaluate(() => performance.mark("ps2:capture"));
  await uploadReleaseFiles(page, files, () => { start = performance.now(); });
  await page.getByRole("button", { name: "Review details" }).click();
  if (scenario === "wrong GST registration") {
    await page.getByRole("button", { name: "Edit tax details" }).click();
    await page.getByLabel("GSTIN", { exact: true }).fill(releaseCases[scenario].gstin);
  }
  const procurementVisible = procurement?.getByRole("row").filter({
    has: procurement.locator(`a[href="/procurement/cases/${caseId}"]`),
  }).getByText(expected.reason, { exact: true }).waitFor({ state: "visible", timeout: 120_000 })
    .then(() => Date.now(), () => undefined);
  const ack = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/cases/${caseId}/submit`);
  const submitted = performance.now();
  await page.getByRole("button", { name: "Submit for review" }).click();
  expect((await ack).status()).toBe(200);
  const acknowledgementMs = Math.round(performance.now() - submitted);
  await expect(page.getByRole("heading", { name: expected.status, exact: true })).toBeVisible({ timeout: 120_000 });
  await expect(page.locator(".decision-reason")).toHaveText(expected.reason);
  const decisionMs = Math.round(performance.now() - start);
  const saved = await readReleaseRun(page, caseId, headers);
  const procurementVisibleAt = await procurementVisible;
  if (procurement) expect(procurementVisibleAt).toBeDefined();
  const browserStages = procurement ? await page.evaluate(() => performance.getEntriesByType("measure")
    .filter(({ name }) => name.startsWith("ps2:"))
    .map(({ name, duration }) => ({ label: name.slice(4), durationMs: Math.round(duration) }))) : [];
  return { caseId, headers, ...saved, acknowledgementMs, decisionMs, procurementVisibleAt, browserStages,
    fileBytes: files.map(({ buffer }) => buffer.byteLength) };
}

async function verifySource(page: Page, run: ReleaseRun, filename: string, headers: Record<string, string>, finding?: ReturnType<typeof verifyDecision>) {
  const document = run.revision.files.find(({ name }) => name === filename);
  expect(document?.pages).toContainEqual(expect.objectContaining({ page: 1 }));
  if (finding && finding.result !== "passed") expect(finding.sources).toContainEqual(
    expect.objectContaining({ kind: "document", fileId: document?.id, page: 1, generation: document?.generation }));
  const response = await page.request.get(exactSourcePath(run, filename), { headers: { ...headers, Accept: "application/pdf" } });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
}

async function verifyProcurement(page: Page, caseId: string, expected: Expected) {
  await page.goto("/procurement");
  await page.locator(`a[href="/procurement/cases/${caseId}"]`).click();
  await expect(page.getByRole("heading", { name: expected.status, exact: true })).toBeVisible();
  await expect(page.locator(".decision-reason")).toHaveText(expected.reason);
}

for (const scenario of Object.keys(releaseCases) as ReleaseCase[]) {
  const { file, expected } = releaseCases[scenario];
  test(`hosted correctness${scenario === "happy path" ? " | hosted" : " |"} ${scenario}`, async ({ page }, info) => {
    test.skip(modelDisabled, "Run the enabled model matrix against the main release revision.");
    test.slow();
    const { caseId, headers, record, run } = await submitFixture(page, scenario);
    const finding = verifyDecision(run, expected);
    verifyTools(run, scenario);
    await verifySource(page, run, file, headers, finding);
    expect(run.revision.values).toMatchObject({ legalName, pan, gstin: scenario === "wrong GST registration" ? releaseCases[scenario].gstin : gstin });
    if (scenario === "missing holder correction") {
      expect(run.revision.values.holder).toBeFalsy();
      await page.getByRole("button", { name: "Replace document", exact: true }).click();
      await page.getByRole("button", { name: `Replace document: ${file}`, exact: true }).click();
      await page.getByLabel("Choose files from this device").setInputFiles(correctedFile);
      await page.getByRole("button", { name: "Review changes" }).click();
      await page.getByRole("button", { name: "Resubmit" }).click();
      await expect(page.getByRole("heading", { name: "Approved", exact: true })).toBeVisible();
      const corrected = await readReleaseRun(page, caseId, headers);
      expect(corrected.record.revisionId).not.toBe(record.revisionId);
      expect(corrected.record.history).toContainEqual({ runId: run.run.id, revisionId: record.revisionId, status: "Pending" });
      verifyDecision(corrected.run, expectedApproved);
      verifyTools(corrected.run, "happy path");
      await verifySource(page, corrected.run, correctedFile.name, headers);
      await verifySource(page, run, file, headers);
      await verifyProcurement(page, caseId, expectedApproved);
    } else {
      await verifyProcurement(page, caseId, expected);
    }
    await writeFile(info.outputPath("release-result.json"), JSON.stringify({ fixtureVersion, scenario,
      caseKey: key(caseId), runKey: key(run.run.id), revisionKey: key(run.run.revisionId!),
      status: run.decision?.status, referenceDate: run.decision?.referenceDate,
      tools: run.attempts.map(({ provider, state, providerDurationMs, usage }) => ({ provider, state, providerDurationMs, usage })) }, null, 2));
  });
}

for (const scenario of ["wrong GST registration", "Gemini grounding"] as const) {
  test(`hosted model-disabled ${scenario}`, async ({ page }) => {
    test.skip(!modelDisabled, "Requires a separate revision with model recovery disabled.");
    test.slow();
    const expected = scenario === "Gemini grounding" ? decisionFixtures.missingBeneficiary.expected : releaseCases[scenario].expected;
    const { run } = await submitFixture(page, scenario, expected);
    verifyDecision(run, expected);
    verifyTools(run, scenario, true);
    if (scenario === "Gemini grounding") {
      expect(run.revision.values.holder).toBeFalsy();
      expect(run.events).toContainEqual(expect.objectContaining({ label: "Gemini", outcome: "skipped", reason: "Model recovery is unavailable in this runtime." }));
    }
  });
}

for (const scenario of ["happy path", "browser OCR", "recoverable scan"] as const) {
  test(`hosted timing ${scenario}`, async ({ browser, baseURL }, info) => {
    test.skip(!benchmark, "Hosted timing requires PS2_RELEASE_BENCH=1.");
    const warmSamples = Number(process.env.PS2_RELEASE_WARM_SAMPLES ?? 20);
    if (!Number.isInteger(warmSamples) || warmSamples < 1 || warmSamples > 20) throw Error("Expected 1–20 warm samples per path.");
    const revision = process.env.PS2_RELEASE_REVISION;
    if (!revision) throw Error("Set PS2_RELEASE_REVISION to the recorded Cloud Run revision.");
    test.setTimeout((warmSamples + 1) * 180_000);
    const samples = [];
    const context = await browser.newContext({ baseURL });
    const device = `${platform()} · ${cpus()[0]?.model ?? "CPU unavailable"}`;
    try {
      for (let index = 0; index <= warmSamples; index++) {
        const page = await context.newPage();
        const procurement = await context.newPage();
        const { run, caseId, acknowledgementMs, decisionMs, procurementVisibleAt, browserStages, fileBytes } = await submitFixture(page, scenario, expectedApproved, procurement);
        verifyTools(run, scenario);
        verifyDecision(run, expectedApproved);
        const publishedAt = run.events.find(({ id }) => id === "decision")?.at;
        if (publishedAt === undefined || procurementVisibleAt === undefined) throw Error("Decision publication or observation time missing.");
        samples.push({ scenario, category: index === 0 ? "cold-browser" : "warm-browser", revision, fixtureVersion,
          caseKey: key(caseId), runKey: key(run.run.id), revisionKey: key(run.run.revisionId!), outcome: run.decision?.status,
          rulesVersion: run.decision?.rulesVersion, referenceDate: run.decision?.referenceDate,
          browser: browser.version(), device, fileBytes, network: "observed, unthrottled", serviceStart: "unclassified",
          acknowledgementMs, decisionMs, publicationToProcurementMs: procurementVisibleAt - publishedAt,
          publicationClock: "unverified client vs Firestore UTC clocks", browserStages,
          stages: run.events.map(({ label, durationMs, outcome }) => ({ label, durationMs, outcome })),
          attempts: run.attempts.map(({ provider, state, providerDurationMs, usage }) => ({ provider, state, providerDurationMs, usage })) });
        await writeFile(info.outputPath("release-timings.json"), JSON.stringify(samples, null, 2));
        await procurement.close();
        await page.evaluate(() => localStorage.clear());
        await page.close();
      }
    } finally {
      await context.close();
    }
  });
}
