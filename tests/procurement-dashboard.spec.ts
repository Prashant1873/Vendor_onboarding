import { expect, test } from "@playwright/test";
import type { DecisionStatus } from "../src/lib/decision-model";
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
  await expect(page.getByRole("heading", { name: "No submitted applications yet" })).toBeVisible();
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
  await status.selectOption("Pending");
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
  await page.getByLabel("Revision history").selectOption(pending.run.id);
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByText("Marigold Components finding", { exact: true })).toBeVisible();
  expect(mutations).toEqual([]);

  const foreign = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const other = await enter(foreign, "procurement");
    expect(other.uid).not.toBe(guest.uid);
    await expect(foreign.getByRole("heading", { name: "No submitted applications yet" })).toBeVisible();
    await foreign.goto(`/procurement/cases/${pending.record.id}`);
    await expect(foreign.getByText("This case is unavailable in this browser")).toBeVisible();
  } finally {
    await foreign.close();
  }
});
