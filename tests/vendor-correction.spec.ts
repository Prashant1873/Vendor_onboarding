import { expect, test } from "@playwright/test";
import { enter, services } from "./seed-private-records";

test("Vendor’s Desktop supports a same-case Pending to Approved correction", async ({ page, browser }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  const guest = await enter(page);
  await page.getByRole("button", { name: "Start application" }).click();
  const upload = page.getByRole("button", { name: "Upload Document" });
  await expect(upload).toBeEnabled();
  const url = new URL(page.url()).pathname;
  const caseId = url.split("/").at(-1)!;
  const { db } = services();
  const record = db.collection("cases").doc(caseId);
  const path = `/api/cases/${caseId}`;
  await upload.focus();
  await page.keyboard.press("Enter");
  const desktop = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await desktop.getByRole("button", { name: "Vendor 3" }).click();
  for (const item of await desktop.getByRole("checkbox").all()) await item.check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
  await expect(upload).toBeFocused();
  await page.getByRole("button", { name: "Review details" }).click();
  await page.getByRole("button", { name: "Edit business details" }).click();
  const submit = page.getByRole("button", { name: "Submit for review" });
  await expect(submit).toBeEnabled();
  await expect(page.getByLabel("Legal name", { exact: true })).toHaveValue("Marigold Components Private Limited");
  await submit.click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  const first = await record.get();
  const runId = first.get("currentRunId");
  const revisionId = first.get("currentRevisionId");
  const pending = await record.collection("notices").doc(runId).get();
  await expect(page.getByText(pending.get("action"), { exact: true })).toBeVisible();
  const initial = await record.collection("revisions").doc(revisionId).get();
  const cheque = initial.get("files").find(({ name }: { name: string }) => name === "Cancelled cheque.pdf");
  const oldFile = await page.request.get(`${path}/files/${cheque.id}`, { headers: guest.headers });
  expect(oldFile.ok()).toBe(true);

  await page.getByRole("button", { name: "Replace document", exact: true }).click();
  const replace = page.getByRole("button", { name: "Replace document: Cancelled cheque.pdf" });
  await expect(replace).toBeVisible();
  await expect(page.getByRole("button", { name: "Resubmit" })).toHaveCount(0);
  await page.getByRole("button", { name: "Other evidence and details" }).click();
  await page.getByLabel("Legal name", { exact: true }).fill("Marigold Components Pvt Ltd");
  await page.getByRole("button", { name: "Review changes" }).click();
  await expect(page.getByRole("heading", { name: "Review changes" })).toBeFocused();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  const correction = (await record.get()).get("correction.id");
  const intake = `${path}/intake?correction=${correction}`;
  const stale = await page.request.patch(intake, { headers: guest.headers, data: { version: 0, edits: {} } });
  expect(stale.status()).toBe(409);
  const reserved = await page.request.post(intake, { headers: guest.headers, data: {
    name: "Invalid replacement.pdf", bytes: 8, contentType: "application/pdf", replaces: cheque.id,
  } });
  expect(reserved.status()).toBe(201);
  const abandoned = await reserved.json();
  const badUpload = await page.request.put(abandoned.url, {
    headers: { ...guest.headers, "Content-Type": "application/pdf" }, data: Buffer.from("notapdf!"),
  });
  expect(badUpload.status()).toBe(400);
  const afterFailure = await page.request.get(intake, { headers: guest.headers });
  expect((await afterFailure.json()).files).toEqual(expect.arrayContaining([expect.objectContaining({ id: cheque.id, generation: cheque.generation })]));
  const foreign = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const other = await enter(foreign);
    expect((await foreign.request.get(intake, { headers: other.headers })).status()).toBe(404);
  } finally {
    await foreign.close();
  }

  await page.reload();
  await expect(replace).toBeVisible();
  await page.getByRole("button", { name: "Other evidence and details" }).click();
  await expect(page.getByLabel("Legal name", { exact: true })).toHaveValue("Marigold Components Pvt Ltd");
  await page.getByRole("button", { name: "Other evidence and details" }).click();
  const uploadRoute = "**/intake?file=*";
  const failUpload = async (route: import("@playwright/test").Route) => {
    if (route.request().method() === "PUT")
      await route.fulfill({ status: 400, json: { error: "Upload rejected. Try again." } });
    else await route.continue();
  };
  await page.route(uploadRoute, failUpload);
  await replace.click();
  await desktop.getByRole("button", { name: "Vendor 3" }).click();
  await desktop.getByRole("radio", { name: "Bank letter for Vendor 3.pdf" }).check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
  await expect(desktop).toBeHidden();
  const retry = page.getByRole("button", { name: "Retry Bank letter for Vendor 3.pdf" });
  await expect(retry).toBeVisible();
  await expect(replace).toBeVisible();
  await page.unroute(uploadRoute, failUpload);
  await retry.click();
  await expect(page.getByRole("button", { name: "Replace document: Bank letter for Vendor 3.pdf" })).toBeEnabled();
  const staleUpload = await page.request.post(intake, { headers: guest.headers, data: { action: "finalize", id: abandoned.id } });
  expect(staleUpload.status()).toBe(409);

  await page.route("**/recover", (route) => route.fulfill({ status: 200, json: { state: "active" } }));
  await page.getByRole("button", { name: "Review changes" }).click();
  await expect(page.getByRole("list", { name: "Changed items" })).toContainText("Bank letter for Vendor 3.pdf");
  const submitted = page.waitForRequest((request) => request.url().endsWith("/submit"));
  await page.getByRole("button", { name: "Resubmit" }).click();
  const data = (await submitted).postDataJSON();
  await expect(page.getByRole("heading", { name: "Previous decision · Pending" })).toBeVisible();
  await expect(page.getByText("Processing submitted evidence…")).toBeVisible();
  await page.unroute("**/recover");
  await expect(page.getByText("Approved", { exact: true })).toBeVisible({ timeout: 20_000 });
  const updated = await record.get();
  expect(updated.get("currentRevisionId")).not.toBe(revisionId);
  const replay = await page.request.post(`${path}/submit`, { headers: guest.headers, data });
  expect(await replay.json()).toMatchObject({ runId: updated.get("currentRunId"), revisionId: updated.get("currentRevisionId") });
  expect((await record.collection("revisions").get()).size).toBe(2);
  const historical = await page.request.get(`${path}/files/${cheque.id}`, { headers: guest.headers });
  expect(await historical.body()).toEqual(await oldFile.body());
  const current = await record.collection("revisions").doc(updated.get("currentRevisionId")).get();
  expect(current.get("files")).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: cheque.id })]));
  expect(current.get("files")).toEqual(expect.arrayContaining([expect.objectContaining({ name: "Bank letter for Vendor 3.pdf" })]));
  await page.locator("summary").filter({ hasText: /^Revision history$/ }).click();
  await page.getByLabel("Revision history").selectOption(runId);
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  const historyQuery = new URLSearchParams({ run: runId, revision: revisionId, generation: cheque.generation, page: "1" });
  const scopedPath = `${path}/files/${cheque.id}`;
  const historicalPreview = await page.request.get(`${scopedPath}?${historyQuery}`, { headers: guest.headers });
  expect(historicalPreview.headers()["content-disposition"]).toContain("inline");
  expect(await historicalPreview.body()).toEqual(await oldFile.body());
  historyQuery.set("revision", updated.get("currentRevisionId"));
  expect((await page.request.get(`${scopedPath}?${historyQuery}`, { headers: guest.headers })).status()).toBe(404);
  await page.goto("/vendor");
  await page.getByRole("button", { name: "Start application" }).click();
  await expect(page).not.toHaveURL(new RegExp(`${caseId}$`));
  await expect(page.getByRole("heading", { name: "Upload documents" })).toBeVisible();
});

test("a field-only correction keeps the exact evidence while creating a new decision", async ({ page }) => {
  test.slow();
  await enter(page);
  await page.getByRole("button", { name: "Start application" }).click();
  const upload = page.getByRole("button", { name: "Upload Document" });
  await expect(upload).toHaveAttribute("aria-disabled", "false");
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  const record = services().db.collection("cases").doc(caseId);
  await upload.click();
  const desktop = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await desktop.getByRole("button", { name: "Vendor 1" }).click();
  for (const checkbox of await desktop.getByRole("checkbox").all()) await checkbox.check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
  await page.getByRole("button", { name: "Review details" }).click();
  await page.getByRole("button", { name: "Edit tax details" }).click();
  const gstin = page.getByLabel("GSTIN", { exact: true });
  await gstin.fill("29AABCM1234F1ZT");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  const initialId = (await record.get()).get("currentRevisionId");
  const initial = await record.collection("revisions").doc(initialId).get();
  await page.getByRole("button", { name: "Correct details" }).click();
  await expect(gstin).toHaveValue("29AABCM1234F1ZT");
  await gstin.fill("27AABCM1234F1ZX");
  await page.getByRole("button", { name: "Review changes" }).click();
  await page.getByRole("button", { name: "Resubmit" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  const currentId = (await record.get()).get("currentRevisionId");
  const current = await record.collection("revisions").doc(currentId).get();
  expect(currentId).not.toBe(initialId);
  expect(current.get("files")).toEqual(initial.get("files"));
});
