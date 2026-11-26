import { expect, test } from "@playwright/test";
import { enter, services } from "./seed-private-records";

test("complete company receives a saved Approved decision in both workspaces", async ({ page }) => {
  test.slow();
  const guest = await enter(page);
  await page.getByRole("button", { name: "Start application" }).click();
  await expect(page.getByRole("heading", { name: "Application evidence" })).toBeVisible();
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  const upload = page.getByRole("button", { name: "Upload Document" });
  await upload.click();
  const desktop = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await desktop.getByRole("button", { name: "Vendor 1" }).click();
  for (const checkbox of await desktop.getByRole("checkbox").all())
    await checkbox.check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
  await expect(page.getByLabel("Legal name", { exact: true })).toHaveValue(
    "Marigold Components Private Limited",
  );
  await page.getByRole("button", { name: "Submit for review" }).click();
  const approved = page.getByText("Approved", { exact: true });
  await expect(approved).toBeVisible();

  const record = await services().db.doc(`cases/${caseId}`).get();
  const runId = record.get("currentRunId");
  const run = record.ref.collection("runs").doc(runId);
  const stored = await run.get();
  expect(record.get("currentDecision")).toMatchObject({ runId, status: "Approved" });
  expect(stored.get("decision.status")).toBe("Approved");
  expect((await run.collection("attempts").get()).size).toBe(0);
  expect((await record.ref.collection("notices").get()).size).toBe(0);

  const response = await page.request.get(`/api/cases/${caseId}/runs/${runId}`, {
    headers: guest.headers,
  });
  expect(response.ok()).toBe(true);
  const { decision } = await response.json();
  expect(decision).toEqual(stored.get("decision"));
  expect(decision.findings).toEqual(expect.arrayContaining([
    expect.objectContaining({
      code: "bank-beneficiary",
      result: "passed",
      sources: expect.arrayContaining([
        expect.objectContaining({ kind: "document", page: 1, method: "pdf-text" }),
        expect.objectContaining({ kind: "synthetic", label: "Simulated bank verification" }),
      ]),
    }),
  ]));
  await page.reload();
  await expect(approved).toBeVisible();
  await page.goto(`/procurement/cases/${caseId}`);
  await expect(approved).toBeVisible();
  await expect(page.getByText("Simulated bank verification", { exact: false }).first()).toBeVisible();
});

test("an evidence-ready run can finish on retry without rerunning recovery", async ({ page }) => {
  const guest = await enter(page);
  const record = services().db.collection("cases").doc();
  const revision = record.collection("revisions").doc();
  const run = record.collection("runs").doc();
  const file = record.collection("files").doc();
  await Promise.all([
    record.set({ ownerUid: guest.uid, status: "submitted", currentRevisionId: revision.id, currentRunId: run.id }),
    revision.set({ caseId: record.id, values: { entityType: "company" }, edits: {}, candidates: [], issues: [], required: [], submittedAt: new Date("2026-11-26T00:00:00Z"), files: [{ id: file.id, name: "Scan.pdf", pages: [{ page: 1, readable: false, method: "browser-ocr" }], generation: "1", bytes: 1, contentType: "application/pdf" }] }),
    run.set({ caseId: record.id, revisionId: revision.id, stage: "evidence-ready" }),
  ]);

  const path = `/api/cases/${record.id}/runs/${run.id}`;
  const before = await page.request.get(path, { headers: guest.headers });
  expect(await before.json()).not.toHaveProperty("decision");
  const denied = await page.request.post(`${path}/recover`);
  expect(denied.status()).toBe(401);
  const complete = () => page.request.post(`${path}/recover`, { headers: guest.headers });
  expect((await complete()).status()).toBe(200);
  const saved = await run.get();
  expect(saved.get("decision.status")).toBe("Pending");
  expect((await complete()).status()).toBe(200);
  expect((await run.get()).updateTime?.isEqual(saved.updateTime!)).toBe(true);
  expect((await run.collection("attempts").get()).size).toBe(0);
  expect((await record.collection("notices").get()).size).toBe(1);
});
