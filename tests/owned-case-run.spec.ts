import { test, expect } from "@playwright/test";
import {
  enter,
  privateCache,
  seedOwnedRecords,
  services,
} from "./seed-private-records";
test("case and run reads are scoped to the verified owner and parent", async ({
  page,
  browser,
}) => {
  const a = await enter(page),
    foreign = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const b = await enter(foreign),
      seed = await seedOwnedRecords(a.uid),
      other = await seedOwnedRecords(a.uid);
    expect(b.uid).not.toBe(a.uid);
    const root = "/api/cases/" + seed.caseId;
    for (const [path, body] of [
      [root, { case: { id: seed.caseId, status: "submitted" } }],
      [
        root + "/runs/" + seed.runId,
        { run: { id: seed.runId, caseId: seed.caseId, stage: "received" } },
      ],
    ] as const) {
      const [ok, denied] = await Promise.all([
        page.request.get(path, { headers: a.headers }),
        page.request.get(path, { headers: b.headers }),
      ]);
      expect(ok.status()).toBe(200);
      expect(await ok.json()).toEqual(body);
      privateCache(ok.headers());
      expect(denied.status()).toBe(404);
      expect(await denied.json()).toEqual({ error: "not_found" });
      privateCache(denied.headers());
    }
    for (const path of [
      "/api/cases/" + other.caseId + "/runs/" + seed.runId,
      "/api/cases/invalid",
    ]) {
      const res = await page.request.get(path, { headers: a.headers });
      expect(res.status()).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
    }
    const direct = await page.request.get(
      "http://127.0.0.1:8080/v1/projects/demo-ps2/databases/(default)/documents/cases/" +
        seed.caseId,
      { headers: a.headers },
    );
    expect(direct.status()).toBe(403);
    expect(
      (
        await services()
          .db.doc("cases/" + seed.caseId)
          .get()
      ).exists,
    ).toBe(true);
  } finally {
    await foreign.close();
  }
});
