import { expect, test } from "@playwright/test";
import type { RunEvent } from "../src/lib/run-events";
import { enter } from "./seed-private-records";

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
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  const casePath = `/api/cases/${caseId}`;
  const { case: record } = await (await page.request.get(casePath, { headers: guest.headers })).json();
  const run = await (await page.request.get(`${casePath}/runs/${record.runId}`, { headers: guest.headers })).json();
  const events: RunEvent[] = run.events;
  expect(events).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: "PDF.js text extraction", outcome: "readable", durationMs: expect.any(Number) }),
    expect.objectContaining({ label: "Evidence upload", outcome: "uploaded" }),
    expect.objectContaining({ label: "Gemini", outcome: "skipped" }),
    expect.objectContaining({ label: "Decision saved", outcome: "Approved" }),
  ]));
  expect(run.attempts).toEqual([]);
  await page.reload();
  const timeline = page.getByRole("region", { name: "Live timeline" });
  await expect(timeline).toBeVisible();
  await page.getByText("Run Log", { exact: true }).click();
  const ids = (elements: Element[]) => elements.map((element) => element.getAttribute("data-event-id"));
  const expectedIds = events.map(({ id }) => id);
  expect(await timeline.locator("[data-event-id]").evaluateAll(ids)).toEqual(expectedIds);
  expect(await page.locator("details[aria-label='Run Log'] [data-event-id]").evaluateAll(ids)).toEqual(expectedIds);
  const pan = run.revision.files.find(({ name }: { name: string }) => name === "PAN card.pdf");
  await timeline.getByRole("button", { name: "PAN card.pdf, page 1" }).first().click();
  const source = page.getByRole("heading", { name: "PAN card.pdf · Page 1" });
  await expect(source).toBeFocused();
  await expect(page.locator("iframe[title='PAN card.pdf, page 1']")).toHaveAttribute("src", /#page=1$/);
  const query = new URLSearchParams({ run: record.runId, revision: record.revisionId, generation: pan.generation, page: "2" });
  const wrongPage = await page.request.get(`${casePath}/files/${pan.id}?${query}`, { headers: guest.headers });
  expect(wrongPage.status()).toBe(404);
});
