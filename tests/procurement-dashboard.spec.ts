import { expect, test } from "@playwright/test";
import type { DecisionStatus } from "../src/lib/decision-model";
import { randomUUID } from "node:crypto";
import { sampleFolders, samplePdf } from "../src/lib/sample-evidence";
import { enter, services } from "./seed-private-records";

async function seedCase(uid: string, supplier: string, status: DecisionStatus) {
  const record = services().db.collection("cases").doc();
  const run = record.collection("runs").doc();
  const revision = record.collection("revisions").doc();
  const decision = { status, primaryFindingId: "top", findings: [{ id: "top", reason: `${supplier} finding`, sources: [] }] };
  await Promise.all([
    record.set({ ownerUid: uid, status: "submitted", currentRunId: run.id, currentRevisionId: revision.id,
      currentDecision: { runId: run.id, revisionId: revision.id, status } }),
    revision.set({ caseId: record.id, values: { legalName: supplier, accountNumber: "123123123123" }, files: [], edits: {}, issues: [], candidates: [], required: [] }),
    run.set({ caseId: record.id, stage: "evidence-ready", revisionId: revision.id, createdAt: new Date(), decision }),
  ]);
  return { record, run, revision };
}

test("procurement filters owned cases and reflects a new decision while the list is open", async ({ page, browser }) => {
  test.slow();
  const guest = await enter(page, "procurement");
  await expect(page.getByRole("heading", { name: "No applications yet" })).toBeVisible();
  const pending = await seedCase(guest.uid, "Marigold Components", "Pending");
  const rejected = await seedCase(guest.uid, "Blue Iris Trading", "Rejected");
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/") && request.method() !== "GET") mutations.push(request.url());
  });
  const search = page.getByRole("searchbox", { name: "Search cases" });
  const status = page.getByRole("combobox", { name: "Status", exact: true });
  await expect(search).toBeVisible();
  await expect(page.getByRole("row", { name: /Marigold Components/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Blue Iris Trading/ })).toBeVisible();
  await expect(page.getByText("123123123123", { exact: true })).toHaveCount(0);
  await search.fill(rejected.record.id.toLowerCase());
  await expect(page.getByRole("row", { name: /Blue Iris Trading/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Marigold Components/ })).toHaveCount(0);
  await status.click();
  await page.getByRole("option", { name: "Pending" }).click();
  await expect(page.getByText("No matching cases.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await search.fill("mArIgOlD");
  const row = page.getByRole("row", { name: /Marigold Components/ });
  await expect(row.getByText("Pending", { exact: true })).toBeVisible();
  const revised = pending.record.collection("revisions").doc();
  const next = pending.record.collection("runs").doc();
  const batch = services().db.batch();
  batch.create(revised, { ...(await pending.revision.get()).data() });
  batch.create(next, { caseId: pending.record.id, revisionId: revised.id, stage: "received", createdAt: new Date() });
  batch.update(pending.record, { currentRunId: next.id, currentRevisionId: revised.id });
  await batch.commit();
  await expect(row.getByText("New revision processing")).toBeVisible();
  await expect(row.getByText("Pending", { exact: true })).toBeVisible();
  await Promise.all([
    next.update({ stage: "evidence-ready", decision: { status: "Approved", primaryFindingId: "top", findings: [{ id: "top", reason: "Evidence confirmed", sources: [] }] } }),
    pending.record.update({ currentDecision: { runId: next.id, revisionId: revised.id, status: "Approved" } }),
  ]);
  await expect(row.getByText("Approved", { exact: true })).toBeVisible();
  await expect(search).toHaveValue("mArIgOlD");
  await row.getByRole("link", { name: "Open case" }).click();
  await expect(page).toHaveURL(new RegExp(`/procurement/cases/${pending.record.id}$`));
  await expect(page.getByRole("status").filter({ hasText: /^Approved$/ })).toBeVisible();
  await page.locator("summary").filter({ hasText: /^Revision history$/ }).click();
  const history = page.getByLabel("Revision history");
  await history.selectOption(pending.run.id);
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByText("Marigold Components finding", { exact: true })).toBeVisible();
  await history.focus();
  await page.waitForResponse((response) => response.url().endsWith(`/api/cases/${pending.record.id}`));
  await expect(history).toBeFocused();
  await expect(history).toHaveValue(pending.run.id);
  await page.getByRole("link", { name: "Back to cases" }).click();
  await expect(page.getByRole("row", { name: /Marigold Components/ }).getByRole("link", { name: "Open case" })).toBeFocused();
  expect(mutations).toEqual([]);

  const foreign = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const other = await enter(foreign, "procurement");
    expect(other.uid).not.toBe(guest.uid);
    await expect(foreign.getByRole("heading", { name: "No applications yet" })).toBeVisible();
    await foreign.goto(`/procurement/cases/${pending.record.id}`);
    await expect(foreign.getByText("This case is unavailable in this browser")).toBeVisible();
  } finally {
    await foreign.close();
  }
});

test("procurement follows live PDF extraction from the owned draft to the same submitted case", async ({ page, context, browser }) => {
  test.slow();
  const procurement = await context.newPage();
  const guest = await enter(procurement, "procurement");
  await expect(procurement.getByRole("heading", { name: "No applications yet" })).toBeVisible();
  const owner = await enter(page);
  expect(owner.uid).toBe(guest.uid);
  await page.getByRole("button", { name: "Start application" }).click();
  await page.waitForURL(/\/vendor\/cases\/[A-Za-z0-9]{20}$/);
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  const casePath = `/api/cases/${caseId}`;
  const row = procurement.getByRole("row").filter({ has: procurement.getByRole("link", { name: "Open case: New application" }) });
  await expect(row.getByText("Draft", { exact: true })).toBeVisible();
  await expect(row.getByText("Waiting for evidence", { exact: true })).toBeVisible();
  await row.getByRole("link").click();
  await expect(procurement.getByRole("heading", { name: "Application draft" })).toBeVisible();

  const parseGate = Promise.withResolvers<void>();
  const uploadGate = Promise.withResolvers<void>();
  await page.route("**/ocr/pdf.worker.min.mjs", async (route) => { await parseGate.promise; await route.continue(); });
  await page.route(`**${casePath}/intake?file=*`, async (route) => { await uploadGate.promise; await route.continue(); });
  try {
    await page.getByRole("button", { name: "Upload Document" }).click();
    await page.getByLabel("Choose files from this device").setInputFiles(sampleFolders[0].map(({ name, lines }) => ({
      name, mimeType: "application/pdf", buffer: Buffer.from(samplePdf(lines)),
    })));
    await expect(procurement.getByRole("status")).toHaveText("Opening evidence · Started");
    parseGate.resolve();
    const log = procurement.getByText("Intake log", { exact: true });
    await log.click();
    await expect(procurement.getByText("PDF.js · Page 1 · Reading embedded text", { exact: true }).first()).toBeVisible();
    await expect(procurement.getByText("Page 1 · Text extracted", { exact: true }).first()).toBeVisible();
    await expect(procurement.getByText("Uploading evidence · In progress", { exact: true }).first()).toBeVisible();
    const snapshot = await page.request.get(casePath, { headers: guest.headers });
    const draft = await snapshot.json();
    expect(draft.case.status).toBe("draft");
    expect(JSON.stringify(draft)).not.toMatch(/PAN card\.pdf|AABCM1234F|Marigold Components/);

    const foreign = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
    try {
      const outsider = await enter(foreign, "procurement");
      expect((await foreign.request.get(casePath, { headers: outsider.headers })).status()).toBe(404);
      const write = await foreign.request.post(`${casePath}/intake-progress`, { headers: outsider.headers,
        data: { events: [{ id: randomUUID(), job: randomUUID(), stage: "reading" }] } });
      expect(write.status()).toBe(404);
      await expect(foreign.getByRole("heading", { name: "No applications yet" })).toBeVisible();
    } finally { await foreign.close(); }
    uploadGate.resolve();
    await expect(procurement.getByText(/Saved for review · [1-9] fields? identified/).first()).toBeVisible();
    await page.getByRole("button", { name: "Review details" }).click();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(procurement.getByRole("heading", { name: "Approved", exact: true })).toBeVisible();
    await expect(procurement).toHaveURL(new RegExp(`/procurement/cases/${caseId}$`));
    await expect(procurement.getByText("Run Log", { exact: true })).toBeVisible();
  } finally {
    parseGate.resolve();
    uploadGate.resolve();
  }
});

test("the phone filter sheet uses the same status filter and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const guest = await enter(page, "procurement");
  await seedCase(guest.uid, "Marigold Components", "Pending");
  await seedCase(guest.uid, "Blue Iris Trading", "Rejected");
  const trigger = page.getByRole("button", { name: "Filters", exact: false });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Filter cases" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("combobox", { name: "Status" }).press("Enter");
  await page.getByRole("option", { name: "Pending" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();
  await expect(trigger).toBeFocused();
  const row = page.getByRole("row", { name: /Marigold Components/ });
  const badge = row.getByText("Pending", { exact: true });
  await expect(badge).toHaveCSS("white-space", "nowrap");
  const bounds = (await page.getByRole("region", { name: "Case results" }).boundingBox())!;
  const statusBounds = (await badge.boundingBox())!;
  expect(statusBounds.x + statusBounds.width).toBeLessThanOrEqual(bounds.x + bounds.width);
  await expect(page.getByRole("row", { name: /Blue Iris Trading/ })).toHaveCount(0);
});

test("procurement paginates owned applications and resets the page on search", async ({ page }) => {
  const guest = await enter(page, "procurement");
  await Promise.all(Array.from({ length: 9 }, (_, index) =>
    seedCase(guest.uid, `Supplier ${index + 1}`, "Approved")));
  const pages = page.getByRole("navigation", { name: "Case pages" });
  const suppliers = page.getByRole("link", { name: /^Open case: Supplier/ });
  await expect(pages).toContainText("Page 1 of 2");
  await expect(suppliers).toHaveCount(8);
  await pages.getByRole("button", { name: "Next" }).click();
  await expect(pages).toContainText("Page 2 of 2");
  await expect(suppliers).toHaveCount(1);
  await page.getByRole("searchbox").fill("Supplier 1");
  await expect(suppliers).toHaveCount(1);
  await expect(suppliers.first()).toHaveText("Supplier 1");
  await expect(pages).toBeHidden();
});
