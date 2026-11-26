import { expect, test } from "@playwright/test";
import type { RunEvent } from "../src/lib/run-events";
import { enter, services } from "./seed-private-records";

test("native evidence produces the same persisted timeline and Run Log and opens its page", async ({ page }) => {
  test.slow();
  const guest = await enter(page);
  await page.getByRole("button", { name: "Start application" }).click();
  await page.getByRole("button", { name: "Upload Document" }).click();
  const desktop = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await desktop.getByRole("button", { name: "Vendor 1" }).click();
  for (const checkbox of await desktop.getByRole("checkbox").all()) await checkbox.check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
  const upload = page.getByRole("button", { name: "Upload Document" });
  await expect(upload).toHaveAttribute("aria-disabled", "false");
  await page.getByRole("button", { name: "Review details" }).click();
  await page.route("**/recover", (route) => route.fulfill({ status: 200, json: { state: "active" } }));
  await page.getByRole("button", { name: "Submit for review" }).click();
  const timeline = page.getByRole("region", { name: "Live timeline" });
  await expect(timeline).toBeVisible();
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  const casePath = `/api/cases/${caseId}`;
  const { case: record } = await (await page.request.get(casePath, { headers: guest.headers })).json();
  async function readRun() {
    return (await page.request.get(`${casePath}/runs/${record.runId}`, { headers: guest.headers })).json();
  }
  const initial = await readRun();
  const ids = (elements: Element[]) => elements.map((element) => element.getAttribute("data-event-id"));
  const recent = timeline.locator("[data-event-id]");
  expect(await recent.evaluateAll(ids)).toEqual(initial.events.slice(-4).map(({ id }: RunEvent) => id));
  await page.reload();
  await expect(timeline).toBeVisible();
  expect(await recent.evaluateAll(ids)).toEqual(initial.events.slice(-4).map(({ id }: RunEvent) => id));
  const summary = page.locator('details[aria-label="Run Log"] > summary');
  await summary.click();
  await expect(summary).toBeFocused();
  await services().db.doc(`cases/${caseId}/runs/${record.runId}`).update({ recoveryStartedAt: Date.now() });
  await expect(timeline.locator('[data-event-id="recovery-start"]')).toHaveCount(1);
  await expect(summary).toBeFocused();
  await page.unroute("**/recover");
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  await expect(summary).toBeFocused();
  const run = await readRun();
  const events: RunEvent[] = run.events;
  expect(events).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: "PDF.js text extraction", outcome: "readable", durationMs: expect.any(Number) }),
    expect.objectContaining({ label: "Evidence upload", outcome: "uploaded" }),
    expect.objectContaining({ label: "Gemini", outcome: "skipped" }),
    expect.objectContaining({ label: "Decision saved", outcome: "Approved" }),
  ]));
  expect(run.attempts).toEqual([]);
  const expectedIds = events.map(({ id }) => id);
  const log = page.locator("details[aria-label='Run Log']");
  expect(await log.locator("[data-event-id]").evaluateAll(ids)).toEqual(expectedIds);
  const pan = run.revision.files.find(({ name }: { name: string }) => name === "PAN card.pdf");
  const sourceLink = log.getByRole("button", { name: "PAN card.pdf, page 1" }).first();
  await sourceLink.click();
  const source = page.getByRole("heading", { name: "PAN card.pdf · Page 1" });
  await expect(source).toBeFocused();
  await expect(page.getByRole("img", { name: "PAN card.pdf, page 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open source document" })).toHaveAttribute("href", /#page=1$/);
  await page.getByRole("button", { name: "Close source" }).click();
  await expect(sourceLink).toBeFocused();
  const query = new URLSearchParams({ run: record.runId, revision: record.revisionId, generation: pan.generation, page: "2" });
  const wrongPage = await page.request.get(`${casePath}/files/${pan.id}?${query}`, {
    headers: { ...guest.headers, Accept: "application/pdf" },
  });
  expect(wrongPage.status()).toBe(404);
});
