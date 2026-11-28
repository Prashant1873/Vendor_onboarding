import { expect, test, type Page, type Request } from "@playwright/test";
import { chooseReleaseSample, enterRelease, exactSourcePath, liveRelease, readReleaseRun, requireCaseId, verifyReleaseLog } from "./release-browser";

test.skip(!liveRelease, "Hosted release verification is opt-in.");
test.use({ viewport: { width: 1440, height: 900 } });

function expectPrivate(headers: Record<string, string>) {
  expect(headers["cache-control"]).toContain("private");
  expect(headers["cache-control"]).toContain("no-store");
  expect(headers.vary.toLowerCase()).toContain("authorization");
}

async function submitApproved(page: Page, upload?: (request: Request) => void) {
  const headers = await enterRelease(page);
  await page.getByRole("button", { name: "Start application" }).click();
  const caseId = await requireCaseId(page);
  if (upload) page.on("request", upload);
  await chooseReleaseSample(page, 1);
  await page.getByRole("button", { name: "Review details" }).click();
  if (upload) page.off("request", upload);
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Approved", exact: true })).toBeVisible();
  const result = await readReleaseRun(page, caseId, headers);
  return { caseId, headers, ...result };
}

test("hosted approved sample", async ({ page, request }) => {
  test.slow();
  expect((await request.get("/vendor")).status()).toBe(200);
  const draft = await request.get("/api/vendor/draft");
  expect(draft.status()).toBe(401);
  expectPrivate(draft.headers());
  const { caseId, run } = await submitApproved(page);
  expect(run.decision?.status).toBe("Approved");
  expect(run.attempts).toEqual([]);
  expect(run).not.toHaveProperty("notice");
  expect(run.events).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: "PDF.js text extraction", outcome: "readable" }),
    expect.objectContaining({ label: "Evidence upload", outcome: "uploaded" }),
  ]));
  const file = "PAN card.pdf";
  const vendorLog = await verifyReleaseLog(page, run);
  await vendorLog.getByRole("button", { name: `${file}, page 1` }).first().click();
  await expect(page.getByRole("heading", { name: `${file} · Page 1` })).toBeVisible();
  await page.goto("/procurement");
  await page.locator(`a[href="/procurement/cases/${caseId}"]`).click();
  await expect(page.getByRole("heading", { name: "Approved", exact: true })).toBeVisible();
  await verifyReleaseLog(page, run);
  await page.getByText("Findings and evidence", { exact: true }).click();
  const evidence = page.getByRole("tabpanel", { name: "Evidence" });
  const row = evidence.getByRole("listitem").filter({ hasText: file });
  const preview = page.waitForResponse((response) =>
    new URL(response.url()).pathname + new URL(response.url()).search === exactSourcePath(run, file));
  await row.getByRole("button", { name: "Page 1", exact: true }).click();
  expect((await preview).status()).toBe(200);
  const renderedPage = page.getByRole("img", { name: `${file}, page 1` });
  await expect(renderedPage).toBeVisible();
  await expect.poll(() => renderedPage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
});

test("hosted case isolation", async ({ page, browser, request }) => {
  test.slow();
  const uploads: Request[] = [];
  const { caseId, headers, record, run } = await submitApproved(page, (entry) => {
    if (entry.method() === "PUT" && new URL(entry.url()).hostname === "storage.googleapis.com") uploads.push(entry);
  });
  expect(uploads.length).toBeGreaterThan(0);
  const uploadHeaders = await uploads[0].allHeaders();
  const origin = new URL(page.url()).origin;
  expect(uploadHeaders.origin).toBe(origin);
  expect(uploadHeaders["x-goog-if-generation-match"]).toBe("0");
  expect(Boolean(uploadHeaders["x-goog-content-length-range"])).toBe(true);
  const uploadStatus = (await uploads[0].response())?.status();
  expect([200, 201]).toContain(uploadStatus);
  const path = `/api/cases/${caseId}`;
  const source = exactSourcePath(run, "PAN card.pdf");
  const ownerRead = await request.get(source, { headers });
  expect(ownerRead.status()).toBe(200);
  expectPrivate(ownerRead.headers());
  const signed = new URL((await ownerRead.json()).url);
  expect(signed.searchParams.get("generation")).toBe(new URL(source, origin).searchParams.get("generation"));
  // Fetch outside Playwright's API log so the signed URL is never retained in call logs.
  const download = await fetch(signed).catch(() => { throw Error("Signed source retrieval failed."); });
  expect(download.status).toBe(200);
  expect(Buffer.from(await download.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  signed.search = "";
  expect([401, 403, 404]).toContain((await fetch(signed)).status);

  const foreign = await browser.newPage({ baseURL: origin });
  try {
    const remote = await enterRelease(foreign);
    const restricted = [
      await request.get(path, { headers: remote }),
      await request.get(`${path}/runs/${run.run.id}`, { headers: remote }),
      await request.get(source, { headers: remote }),
      await request.post(`${path}/runs/${run.run.id}/recover`, { headers: remote }),
      await request.post(`${path}/runs/${run.run.id}/notice`, { headers: remote }),
    ];
    for (const response of restricted) {
      expect(response.status()).toBe(404);
      expectPrivate(response.headers());
    }
    const token = remote.authorization.split(" ")[1];
    const { aud } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { aud: string };
    if (!/^[a-z0-9-]+$/.test(aud)) throw Error("Invalid Firebase project claim.");
    const firestore = `https://firestore.googleapis.com/v1/projects/${aud}/databases/(default)/documents/cases/${caseId}`;
    expect((await request.get(firestore, { headers: remote })).status()).toBe(403);
    expect(await readReleaseRun(page, caseId, headers)).toMatchObject({ record });
  } finally {
    await foreign.close();
  }
  for (const asset of ["pdf.worker.min.mjs", "tesseract/worker.min.js", "tesseract/tesseract-core-lstm.wasm", "tesseract/eng.traineddata.gz"]) {
    const response = await request.head(`/ocr/${asset}`);
    expect(response.status()).toBe(200);
  }
});
