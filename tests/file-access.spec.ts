import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { verifyGuest } from "../src/lib/firebase-server";
import { requireOwnedFile } from "../src/lib/case-access";
import {
  createFileGetHandler,
  deliverOwnedFile,
  type FileDeliveryOptions,
} from "../src/lib/file-delivery";
import {
  enter,
  privateCache,
  seedOwnedRecords,
  services,
} from "./seed-private-records";

test("cloud PDF previews return generation-pinned private bytes when requested", async () => {
  const file = {
    objectPath: "cases/synthetic/files/example",
    contentType: "application/pdf",
    filename: "example.pdf",
    generation: "12345",
  };
  const bytes = Buffer.from("%PDF-1.4\nSynthetic fixture");
  const delivery = {
    mode: "cloud" as const,
    download: async (path: string, generation?: string) => {
      expect(path).toBe(file.objectPath);
      expect(generation).toBe(file.generation);
      return bytes;
    },
    sign: async () => "https://example.invalid/signed-fixture",
  };
  const preview = await deliverOwnedFile({ ...file, preview: true }, delivery, true);
  expect(preview.headers.get("Content-Type")).toBe("application/pdf");
  expect(preview.headers.get("Content-Disposition")).toContain("inline");
  expect(preview.headers.get("Cache-Control")).toBe("private, no-store");
  expect(preview.headers.get("Vary")).toContain("Accept");
  expect(Buffer.from(await preview.arrayBuffer())).toEqual(bytes);
  const ordinary = await deliverOwnedFile(file, delivery, true);
  expect(await ordinary.json()).toMatchObject({ url: "https://example.invalid/signed-fixture" });
});

test("private bytes locally and a bounded cloud URL only after ownership checks", async ({
  page,
  browser,
}) => {
  const a = await enter(page),
    foreign = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const b = await enter(foreign),
      seed = await seedOwnedRecords(a.uid),
      other = await seedOwnedRecords(a.uid);
    const path = "/api/cases/" + seed.caseId + "/files/" + seed.fileId;
    const wrong = "/api/cases/" + other.caseId + "/files/" + seed.fileId;
    const local = await page.request.get(path, { headers: a.headers });
    expect(local.status()).toBe(200);
    expect(await local.body()).toEqual(seed.bytes);
    privateCache(local.headers());
    expect(local.headers()["content-disposition"]).toContain("attachment");
    const direct = await page.request.get(
      "http://127.0.0.1:9199/v0/b/demo-ps2.appspot.com/o/" +
        encodeURIComponent(seed.objectPath) +
        "?alt=media",
      { headers: a.headers },
    );
    expect(direct.status()).toBe(403);
    const ledger: { object: string; options: FileDeliveryOptions }[] = [];
    const url = "https://example.invalid/signed-fixture";
    const handler = createFileGetHandler({
      verifyGuest,
      lookup: (uid, c, f) => requireOwnedFile(services().db, uid, c, f),
      delivery: () => ({
        mode: "cloud",
        download: async () => {
          throw Error();
        },
        sign: async (object, options) => {
          ledger.push({ object, options });
          return url;
        },
      }),
    });
    const server = createServer(async (req, res) => {
      const parts = req.url!.split("/");
      const response = await handler(
        new Request("http://localhost" + req.url, {
          headers: { authorization: req.headers.authorization ?? "" },
        }),
        { params: Promise.resolve({ caseId: parts[3], fileId: parts[5] }) },
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const origin =
        "http://127.0.0.1:" + (server.address() as AddressInfo).port;
      const start = Date.now();
      const [signed, ...denied] = await Promise.all(
        [
          [origin + path, a],
          [origin + path, b],
          [origin + wrong, a],
          [path, b],
          [wrong, a],
        ].map(([p, guest]) =>
          page.request.get(p as string, {
            headers: (guest as typeof a).headers,
          }),
        ),
      );
      expect(signed.status()).toBe(200);
      privateCache(signed.headers());
      expect(ledger).toHaveLength(1);
      const [{ object, options }] = ledger;
      expect(object).toBe(seed.objectPath);
      expect(options.version).toBe("v4");
      expect(options.action).toBe("read");
      expect(options.expires).toBeGreaterThanOrEqual(start + 300000);
      expect(options.expires).toBeLessThanOrEqual(Date.now() + 300000);
      expect(await signed.json()).toEqual({
        url,
        expiresAt: new Date(options.expires).toISOString(),
      });
      for (const response of denied) {
        expect(response.status()).toBe(404);
        expect(await response.json()).toEqual({ error: "not_found" });
        privateCache(response.headers());
        expect(response.headers().location).toBeUndefined();
      }
      await services()
        .db.doc(seed.objectPath)
        .update({ objectPath: other.objectPath });
      expect(
        (await page.request.get(path, { headers: a.headers })).status(),
      ).toBe(404);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    await foreign.close();
  }
});
