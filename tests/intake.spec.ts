import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { samplePdf } from "../src/lib/sample-evidence";
import { processIntakeRun } from "../src/lib/intake-recovery";
import { RecoveryTimeout } from "../src/lib/recovery-providers";
import { enter, services } from "./seed-private-records";
import { scannedPdf } from "./intake-fixture";

async function start(page: Page) {
  const guest = await enter(page);
  await page.getByRole("button", { name: "Start application" }).click();
  await expect(
    page.getByRole("heading", { name: "Upload documents" }),
  ).toBeVisible();
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  return { ...guest, caseId, path: `/api/cases/${caseId}` };
}

async function selectFolder(page: Page, index: number) {
  const trigger = page.getByRole("button", { name: "Upload Document" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await dialog.getByRole("button", { name: `Vendor ${index}` }).click();
  for (const checkbox of await dialog.getByRole("checkbox").all())
    await checkbox.check();
  await dialog.getByRole("button", { name: "Use selected files" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
}

test("vendor reviews native PDF evidence, saves a correction and submits the immutable revision", async ({
  page,
  browser,
}) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  const owner = await start(page);
  const worker = page.waitForResponse(
    (response) =>
      response.url().includes("/ocr/pdf.worker.min.mjs") && response.ok(),
  );
  await selectFolder(page, 1);
  await worker;
  await expect(page.getByRole("button", { name: "Submit for review" })).toHaveCount(0);
  await expect(page.getByLabel("Legal name", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Review details" })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Upload documents" })).toBeVisible();
  await page.getByRole("button", { name: "Review details" }).click();
  await expect(page.getByRole("heading", { name: "Review details" })).toBeFocused();
  await page.getByRole("button", { name: "Edit business details" }).click();
  await expect(page.getByRole("combobox", { name: "Business type" })).toHaveText(/Company/);
  await expect(page.getByLabel("Legal name", { exact: true })).toHaveValue(
    "Marigold Components Private Limited",
  );
  await page
    .getByLabel("Legal name", { exact: true })
    .fill("Marigold Components Pvt Ltd");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Review saved." }),
  ).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Upload documents" })).toBeFocused();
  await page.getByRole("button", { name: "Review details" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Edit business details" }).click();
  await expect(page.getByLabel("Legal name", { exact: true })).toHaveValue(
    "Marigold Components Pvt Ltd",
  );
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  const record = await services().db.doc(`cases/${owner.caseId}`).get();
  const revision = await record.ref
    .collection("revisions")
    .doc(record.get("currentRevisionId"))
    .get();
  expect(revision.get("edits.legalName")).toBe("Marigold Components Pvt Ltd");
  expect(revision.get("candidates")).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        field: "legalName",
        value: "Marigold Components Private Limited",
        source: expect.objectContaining({ page: 1, method: "pdf-text" }),
      }),
    ]),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  const foreign = await browser.newPage({
    baseURL: process.env.PS2_TEST_ORIGIN,
  });
  try {
    const guest = await enter(foreign);
    expect(
      (
        await foreign.request.get(
          `${owner.path}/runs/${record.get("currentRunId")}`,
          { headers: guest.headers },
        )
      ).status(),
    ).toBe(404);
    expect(
      (
        await foreign.request.post(`${owner.path}/intake`, {
          headers: guest.headers,
          data: { name: "fake.pdf", bytes: 20, contentType: "application/pdf" },
        })
      ).status(),
    ).toBe(404);
  } finally {
    await foreign.close();
  }
});

test("proprietor requirements and unreadable or missing bank evidence remain distinct", async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 768, height: 980 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page);
  await selectFolder(page, 2);
  await page.getByRole("button", { name: "Review details" }).click();
  await page.getByRole("button", { name: "Edit business details" }).click();
  await expect(page.getByRole("combobox", { name: "Business type" })).toHaveText(/Sole proprietor/);
  await expect(page.getByLabel("Trade name")).toHaveValue("Pebble Workshop");
  await page.getByRole("button", { name: "Evidence requirements" }).click();
  await expect(
    page.getByText("Provided · Supporting trade-name evidence"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit tax details" }).click();
  await page.getByRole("combobox", { name: "GST registration" }).click();
  await page.getByRole("option", { name: "Registered", exact: true }).click();
  await expect(page.getByText("Needed · GST REG-06 certificate")).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Upload Document" }).click();
  await page.getByLabel("Choose files from this device").setInputFiles([
    {
      name: "Invalid.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("Invalid evidence"),
    },
    {
      name: "Second PAN.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(
        samplePdf(["PAN Card", "Name: Mira Kaul", "PAN: ABAPK9999Q"]),
      ),
    },
    {
      name: "Cheque.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(
        samplePdf([
          "Cancelled Cheque",
          "Account Number: 120100000222",
          "IFSC: TEST0000002",
        ]),
      ),
    },
  ]);
  await expect(
    page.getByRole("button", { name: "Retry Invalid.pdf" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Review details" })).toHaveCount(0);
  await page.getByRole("button", { name: "Dismiss Invalid.pdf" }).click();
  await page.getByRole("button", { name: "Review details" }).click();
  await expect(
    page.getByText("Confirm pan. The documents show different values."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit payment details" }).click();
  await expect(page.getByLabel("Account holder")).toHaveValue("Mira Kaul");
});

test("real browser OCR reads both an image and a scanned PDF with same-origin worker assets", async ({
  page,
}) => {
  test.slow();
  const owner = await start(page);
  const external: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1:"))
      external.push(request.url());
  });
  const raster = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 330;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, 900, 330);
    const blank = canvas.toDataURL("image/png").split(",")[1];
    context.fillStyle = "black";
    context.font = "42px Arial";
    [
      "BANK LETTER",
      "Account Holder: Ada Workshop",
      "Account Number: 12345678",
      "IFSC: TEST0000001",
    ].forEach((line, index) => context.fillText(line, 35, 62 + index * 58));
    return {
      png: canvas.toDataURL("image/png").split(",")[1],
      jpeg: canvas.toDataURL("image/jpeg").split(",")[1],
      blank,
    };
  });
  await page.getByRole("button", { name: "Upload Document" }).click();
  await page.getByLabel("Choose files from this device").setInputFiles([
    {
      name: "Bank image.png",
      mimeType: "image/png",
      buffer: Buffer.from(raster.png, "base64"),
    },
    {
      name: "Bank scan.pdf",
      mimeType: "application/pdf",
      buffer: scannedPdf(Buffer.from(raster.jpeg, "base64"), 900, 330),
    },
    {
      name: "Blank.png",
      mimeType: "image/png",
      buffer: Buffer.from(raster.blank, "base64"),
    },
  ]);
  await expect(
    page.getByRole("button", { name: "Upload Document" }),
  ).toBeEnabled({ timeout: 120_000 });
  const review = await (
    await page.request.get(`${owner.path}/intake`, { headers: owner.headers })
  ).json();
  for (const name of ["Bank image.png", "Bank scan.pdf"]) {
    const file = review.files.find(
      (file: { name: string }) => name === file.name,
    );
    expect(file?.pages[0]).toMatchObject({
      page: 1,
      method: "browser-ocr",
      readable: true,
    });
    expect(file.pages[0].text).toMatch(/Ada Workshop/i);
  }
  expect(
    review.files.find((file: { name: string }) => file.name === "Blank.png")
      .pages[0],
  ).toMatchObject({ readable: false, method: "browser-ocr" });
  expect(external).toEqual([]);
});

async function upload(
  page: Page,
  owner: Awaited<ReturnType<typeof start>>,
  text: string,
  readable: boolean,
  name = "Evidence.pdf",
) {
  const bytes = Buffer.from(samplePdf(["Synthetic stored evidence"]));
  const intake = `${owner.path}/intake`;
  const ticketResponse = await page.request.post(intake, {
    headers: owner.headers,
    data: { name, bytes: bytes.length, contentType: "application/pdf" },
  });
  expect(ticketResponse.status()).toBe(201);
  const ticket = await ticketResponse.json();
  const out = await page.request.put(ticket.url, {
    headers: { ...owner.headers, ...ticket.headers },
    data: bytes,
  });
  expect(out.ok()).toBeTruthy();
  const finalized = await page.request.post(intake, {
    headers: owner.headers,
    data: {
      action: "finalize",
      id: ticket.id,
      pages: [{ page: 1, text, method: "pdf-text", readable }],
    },
  });
  expect(finalized.ok(), await finalized.text()).toBeTruthy();
  return await finalized.json();
}

test("submission replay and recovery are owner-scoped, durable and bounded", async ({
  page,
}) => {
  test.slow();
  const owner = await start(page);
  await upload(page, owner, "", false, "Unreadable scan.pdf");
  const review = await upload(
    page,
    owner,
    "Bank Letter\nAccount Title: Ada Workshop\nAccount Number: 12345678\nIFSC: TEST0000001",
    true,
    "Unfamiliar layout.pdf",
  );
  const body = {
    key: randomUUID(),
    version: review.version,
    edits: {},
    files: review.files.map(
      ({ id, generation }: { id: string; generation: string }) => ({
        id,
        generation,
      }),
    ),
  };
  const submit = `${owner.path}/submit`;
  const receipts = await Promise.all(
    [0, 1].map(() =>
      page.request.post(submit, { headers: owner.headers, data: body }),
    ),
  );
  for (const receipt of receipts)
    expect(receipt.ok(), await receipt.text()).toBeTruthy();
  const result = await receipts[0].json();
  expect(await receipts[1].json()).toEqual(result);
  expect(
    (
      await page.request.post(submit, {
        headers: owner.headers,
        data: { ...body, edits: { holder: "Different Payee" } },
      })
    ).status(),
  ).toBe(409);
  let ocrCalls = 0;
  let modelCalls = 0;
  const providers = {
    async ocr(input: { page: number }) {
      ocrCalls++;
      expect(input.page).toBe(1);
      throw new RecoveryTimeout();
    },
    model: {
      async count() {
        return 100;
      },
      async generate() {
        modelCalls++;
        return {
          output: {
            action: "candidate",
            field: "holder",
            value: "Ada Workshop",
            excerpt: "Account Title: Ada Workshop",
          },
          inputTokens: 95,
          generatedTokens: 33,
          totalTokens: 128,
        };
      },
    },
  };
  await Promise.all(
    [0, 1].map(() =>
      processIntakeRun(owner.uid, owner.caseId, result.runId, providers),
    ),
  );
  expect(
    await processIntakeRun(owner.uid, owner.caseId, result.runId, providers),
  ).toBe("complete");
  expect(ocrCalls).toBe(1);
  expect(modelCalls).toBe(1);
  const run = await (
    await page.request.get(`${owner.path}/runs/${result.runId}`, {
      headers: owner.headers,
    })
  ).json();
  expect(run.run.stage).toBe("evidence-ready");
  expect(run.attempts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        provider: "document-ai",
        state: "timeout",
        page: 1,
      }),
      expect.objectContaining({
        provider: "gemini",
        state: "recovered",
        usage: { input: 95, generated: 33, total: 128 },
        candidates: [
          expect.objectContaining({ field: "holder", value: "Ada Workshop" }),
        ],
      }),
    ]),
  );
});

test("pending evidence stays private and finalization rejects invalid bytes", async ({
  page,
}) => {
  const owner = await start(page);
  const headers = owner.headers;
  const intake = `${owner.path}/intake`;
  const bytes = Buffer.from(samplePdf(["Synthetic evidence"]));
  const allocate = (size: number) =>
    page.request.post(intake, {
      headers,
      data: { name: "Test.pdf", contentType: "application/pdf", bytes: size },
    });
  expect((await allocate(10 * 1024 * 1024 + 1)).status()).toBe(400);
  const ticket = await (await allocate(bytes.length)).json();
  const finalize = () =>
    page.request.post(intake, {
      headers,
      data: {
        action: "finalize",
        id: ticket.id,
        pages: [
          {
            page: 1,
            text: "Synthetic evidence",
            method: "pdf-text",
            readable: true,
          },
        ],
      },
    });
  expect((await finalize()).status()).toBe(409);
  const read = () =>
    page.request.get(`${owner.path}/files/${ticket.id}`, { headers });
  expect((await read()).status()).toBe(404);
  const put = (data: Buffer) =>
    page.request.put(ticket.url, {
      headers: { ...headers, ...ticket.headers },
      data,
    });
  expect((await put(Buffer.alloc(bytes.length))).status()).toBe(400);
  expect((await put(bytes)).status()).toBe(200);
  const replacement = Buffer.from(bytes);
  replacement[bytes.indexOf("Synthetic evidence")] = "X".charCodeAt(0);
  expect((await put(replacement)).status()).toBe(200);
  const first = await (await finalize()).json();
  const second = await (await finalize()).json();
  expect(second).toEqual(first);
  expect(second.files).toHaveLength(1);
  expect(await (await read()).body()).toEqual(bytes);
});

test("invalid model excerpts remain unresolved after the retry budget is spent", async ({
  page,
}) => {
  test.slow();
  const owner = await start(page);
  await upload(
    page,
    owner,
    "Bank Letter\nAccount Title: Ada One",
    true,
    "One.pdf",
  );
  await upload(
    page,
    owner,
    "Bank Letter\nAccount Title: Ada Two",
    true,
    "Two.pdf",
  );
  const review = await upload(
    page,
    owner,
    "Bank Letter\nAccount Title: Ada Three",
    true,
    "Three.pdf",
  );
  const receipt = await page.request.post(`${owner.path}/submit`, {
    headers: owner.headers,
    data: {
      key: randomUUID(),
      version: review.version,
      edits: {},
      files: review.files.map(
        ({ id, generation }: { id: string; generation: string }) => ({
          id,
          generation,
        }),
      ),
    },
  });
  expect(receipt.ok(), await receipt.text()).toBeTruthy();
  const { runId } = await receipt.json();
  let generations = 0;
  await processIntakeRun(owner.uid, owner.caseId, runId, {
    model: {
      async count() {
        return 2500;
      },
      async generate() {
        generations++;
        return {
          output: {
            action: "candidate",
            field: "holder",
            value: "Ada",
            excerpt: "Account Title: Ada",
          },
          inputTokens: 2500,
          generatedTokens: 500,
          totalTokens: 3000,
        };
      },
    },
  });
  expect(generations).toBe(2);
  const run = await (
    await page.request.get(`${owner.path}/runs/${runId}`, {
      headers: owner.headers,
    })
  ).json();
  const attempts = run.attempts.filter(
    (attempt: { provider: string }) => attempt.provider === "gemini",
  );
  expect(attempts).toHaveLength(2);
  expect(
    attempts.every(
      (attempt: { state: string; candidates: unknown[] }) =>
        attempt.state === "unresolved" && !attempt.candidates.length,
    ),
  ).toBe(true);
  expect(run.revision.issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "holder", kind: "unfamiliar" }),
    ]),
  );
  expect(run.revision.values.holder).toBeUndefined();
});
