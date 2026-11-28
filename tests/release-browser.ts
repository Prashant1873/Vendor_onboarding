import { expect, type Page } from "@playwright/test";
import type { CaseHistory } from "../src/lib/case-access";
import type { loadIntakeRun } from "../src/lib/intake-revision";

export const liveRelease = process.env.PS2_RELEASE_LIVE === "1";

if (liveRelease) {
  const input = process.env.PS2_TEST_ORIGIN;
  const origin = input && URL.canParse(input) ? new URL(input) : undefined;
  if (!origin || origin.protocol !== "https:" || origin.origin !== input?.replace(/\/$/, ""))
    throw Error("PS2_RELEASE_LIVE requires an HTTPS origin in PS2_TEST_ORIGIN.");
}

export type ReleaseRun = Extract<Awaited<ReturnType<typeof loadIntakeRun>>, { events: unknown }>;
export type Upload = { name: string; mimeType: string; buffer: Buffer };

export async function enterRelease(page: Page, path = "/vendor") {
  const [request] = await Promise.all([
    page.waitForRequest((entry) => new URL(entry.url()).pathname === "/api/vendor/draft"),
    page.goto(path),
  ]);
  const authorization = await request.headerValue("authorization");
  if (!authorization) throw Error("Guest request did not carry authentication.");
  return { authorization };
}

export async function chooseReleaseSample(page: Page, folder: number) {
  await page.getByRole("button", { name: "Upload Document" }).click();
  const desktop = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await desktop.getByRole("button", { name: `Vendor ${folder}` }).click();
  for (const checkbox of await desktop.getByRole("checkbox").all()) await checkbox.check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
}

export async function uploadReleaseFiles(page: Page, files: Upload[], selecting?: () => void) {
  await page.getByRole("button", { name: "Upload Document" }).click();
  selecting?.();
  await page.getByLabel("Choose files from this device").setInputFiles(files);
}

export async function requireCaseId(page: Page) {
  await page.waitForURL(/\/vendor\/cases\/[A-Za-z0-9]{20}$/);
  const caseId = new URL(page.url()).pathname.split("/").at(-1);
  if (!caseId || !/^[A-Za-z0-9]{20}$/.test(caseId)) throw Error("Missing vendor case ID.");
  return caseId;
}

export async function readReleaseRun(page: Page, caseId: string, headers: Record<string, string>) {
  const path = `/api/cases/${caseId}`;
  const recordResponse = await page.request.get(path, { headers });
  expect(recordResponse.status()).toBe(200);
  const { case: record } = await recordResponse.json() as { case: CaseHistory };
  const runResponse = await page.request.get(`${path}/runs/${record.runId}`, { headers });
  expect(runResponse.status()).toBe(200);
  const run = await runResponse.json() as Awaited<ReturnType<typeof loadIntakeRun>>;
  if (!("events" in run)) throw Error("The case has no durable run events.");
  expect(run.run.revisionId).toBe(record.revisionId);
  return { record, run };
}

export function exactSourcePath(run: ReleaseRun, filename: string, page = 1) {
  const file = run.revision.files.find((value) => value.name === filename);
  if (!file || !run.run.revisionId) throw Error("Run is missing the requested source.");
  const query = new URLSearchParams({ run: run.run.id, revision: run.run.revisionId, generation: file.generation, page: String(page) });
  return `/api/cases/${run.run.caseId}/files/${file.id}?${query}`;
}

export async function verifyReleaseLog(page: Page, run: ReleaseRun) {
  const log = page.locator('details[aria-label="Run Log"]');
  await log.locator("summary").click();
  await expect(log.locator('[data-event-id="decision"]')).toBeVisible();
  expect(await log.locator("[data-event-id]").evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-event-id")))).toEqual(run.events.map(({ id }) => id));
  return log;
}
