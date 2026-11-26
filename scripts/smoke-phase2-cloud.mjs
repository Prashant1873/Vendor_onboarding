import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { chromium } from "@playwright/test";
import { Impersonated, OAuth2Client } from "google-auth-library";
import { cloudRecoveryProviders } from "../src/lib/recovery-providers.ts";
import { scannedPdf } from "../tests/intake-fixture.ts";

const projectId = process.env.PS2_SMOKE_PROJECT;
const bucketName = process.env.PS2_SMOKE_BUCKET;
const principal = process.env.PS2_SMOKE_SERVICE_ACCOUNT;
const sourceToken = process.env.PS2_SMOKE_ACCESS_TOKEN;
delete process.env.PS2_SMOKE_ACCESS_TOKEN;
assert(
  projectId && bucketName && principal && sourceToken,
  "Set the project, bucket, runtime identity, and short-lived Cloud SDK token.",
);
const origin = process.env.PS2_TEST_ORIGIN ?? "http://127.0.0.1:3210";
const scopes = ["https://www.googleapis.com/auth/cloud-platform"];
const source = new OAuth2Client();
source.setCredentials({ access_token: sourceToken });
const authClient = new Impersonated({
  sourceClient: source,
  targetPrincipal: principal,
  targetScopes: scopes,
  lifetime: 600,
});
const require = createRequire(import.meta.url);
const { Storage } = createRequire(require.resolve("firebase-admin/storage"))(
  "@google-cloud/storage",
);
const storage = new Storage({ projectId, authClient });
const adminStorage = new Storage({ projectId, authClient: source });
const path = `phase02-smoke/${randomUUID()}/scan.pdf`;
const file = storage.bucket(bucketName).file(path);
const contentType = "application/pdf";

const browser = await chromium.launch();
let generation;
try {
  const tab = await browser.newPage();
  const probeOrigin = new URL("/phase02-smoke-origin", origin).href;
  await tab.route(probeOrigin, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>PS-2 cloud smoke</title>",
    }),
  );
  await tab.goto(probeOrigin);
  const raster = await tab.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 330;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.fillStyle = "white";
    context.fillRect(0, 0, 900, 330);
    context.fillStyle = "black";
    context.font = "42px Arial";
    [
      "BANK LETTER",
      "Account Holder: Ada Workshop",
      "Account Number: 12345678",
      "IFSC: TEST0000001",
    ].forEach((line, index) => context.fillText(line, 35, 62 + index * 58));
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const bytes = scannedPdf(Buffer.from(raster, "base64"), 900, 330, 2);
  const headers = {
    "Content-Type": contentType,
    "x-goog-if-generation-match": "0",
    "x-goog-content-length-range": `${bytes.length},${bytes.length}`,
  };
  const expires = Date.now() + 300_000;
  const [url] = await file.getSignedUrl({
    version: "v4",
    action: "write",
    expires,
    contentType,
    extensionHeaders: Object.fromEntries(
      Object.entries(headers).filter(([name]) => name.startsWith("x-goog-")),
    ),
  });
  const probeUpload = (encoded) =>
    tab.evaluate(
      async ({ url, headers, encoded }) => {
        const data = Uint8Array.from(atob(encoded), (byte) =>
          byte.charCodeAt(0),
        );
        const response = await fetch(url, {
          method: "PUT",
          body: data,
          headers,
          credentials: "omit",
          redirect: "error",
        });
        return response.status;
      },
      { url, headers, encoded },
    );
  assert.equal(
    await probeUpload(bytes.subarray(0, bytes.length - 1).toString("base64")),
    400,
    "signed exact length must be enforced",
  );
  assert.equal(
    await probeUpload(bytes.toString("base64")),
    200,
    "valid browser PUT must succeed",
  );
  const [metadata] = await file.getMetadata();
  generation = metadata.generation;
  assert.match(generation, /^\d+$/);
  assert.equal(Number(metadata.size), bytes.length);
  const repeat = await probeUpload(bytes.toString("base64"));
  assert.equal(repeat, 412, "signed PUT must reject an overwrite");
  const [readUrl] = await file.getSignedUrl({
    version: "v4",
    action: "read",
    expires,
    queryParams: { generation },
  });
  const read = await fetch(readUrl);
  assert.equal(read.status, 200);
  assert.deepEqual(Buffer.from(await read.arrayBuffer()), bytes);
  const anonymousRead = await fetch(
    new URL(readUrl).origin + new URL(readUrl).pathname,
  );
  assert.equal(anonymousRead.status, 403);
  console.log(
    "Cloud Storage passed browser CORS, size enforcement, create-only PUT, and private generation-specific read.",
  );

  const providers = cloudRecoveryProviders(
    projectId,
    async () => (await authClient.getAccessToken()).token,
  );
  assert(
    providers.ocr && providers.model,
    "Configure the approved processor version and Vertex model.",
  );
  const ocrStarted = performance.now();
  const ocr = await providers.ocr({ bytes, contentType, page: 2 });
  assert.match(ocr, /Ada Workshop/i);
  assert.doesNotMatch(ocr, /unselected page/i);
  console.log(
    `Document AI recovered the expected holder from scanned page 2 in ${Math.round(performance.now() - ocrStarted)} ms.`,
  );

  const input = {
    text: "Bank Letter\nAccount Title: Ada Workshop",
    fields: ["holder"],
    eligibleOcr: [],
  };
  const count = await providers.model.count(input);
  assert(count > 0 && count <= 2500);
  const modelStarted = performance.now();
  const reply = await providers.model.generate(input);
  assert.deepEqual(reply.output, {
    action: "candidate",
    field: "holder",
    value: "Ada Workshop",
    excerpt: "Account Title: Ada Workshop",
  });
  assert(reply.inputTokens > 0 && reply.inputTokens <= count);
  assert(reply.generatedTokens > 0 && reply.generatedTokens <= 500);
  assert.equal(reply.totalTokens, reply.inputTokens + reply.generatedTokens);
  console.log(
    `Vertex returned the expected grounded candidate in ${Math.round(performance.now() - modelStarted)} ms with ${reply.totalTokens} tokens (${reply.inputTokens} input, ${reply.generatedTokens} generated).`,
  );
} finally {
  await browser.close();
  if (generation)
    await adminStorage.bucket(bucketName).file(path, { generation }).delete();
}
