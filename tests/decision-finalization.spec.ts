import { expect, test, type Page } from "@playwright/test";
import type { DocumentReference } from "firebase-admin/firestore";
import {
  decisionFixtures,
  decisionRevision,
  referenceDate,
} from "./decision-fixtures";
import { enter, privateCache, services } from "./seed-private-records";

async function seedRun(
  record: DocumentReference,
  name: "complete" | "missingBeneficiary",
  stage = "evidence-ready",
) {
  const revision = record.collection("revisions").doc();
  const run = record.collection("runs").doc();
  await services().db.runTransaction(async (tx) => {
    tx.create(revision, {
      ...decisionRevision(decisionFixtures[name].documents),
      caseId: record.id,
      submittedAt: new Date(`${referenceDate}T00:00:00Z`),
    });
    tx.create(run, { caseId: record.id, revisionId: revision.id, stage });
    tx.update(record, { currentRevisionId: revision.id, currentRunId: run.id });
  });
  return {
    revId: revision.id,
    run,
    path: `/api/cases/${record.id}/runs/${run.id}`,
  };
}

async function setup(page: Page) {
  const guest = await enter(page);
  const record = services().db.collection("cases").doc();
  await record.set({ ownerUid: guest.uid, status: "submitted" });
  const complete = (path: string) =>
    page.request.post(`${path}/recover`, { headers: guest.headers });
  return { guest, record, complete };
}

test("a late decision stays in history and cannot queue a stale notice", async ({
  page,
  browser,
}) => {
  const { record, guest, complete } = await setup(page);
  const unfinished = await seedRun(record, "missingBeneficiary", "received");
  const older = await seedRun(record, "missingBeneficiary");
  const current = await seedRun(record, "complete");

  expect((await complete(current.path)).status()).toBe(200);
  const published = await record.get();
  expect(published.get("currentDecision")).toEqual({
    revisionId: current.revId,
    runId: current.run.id,
    status: "Approved",
  });

  expect((await complete(older.path)).status()).toBe(200);
  const saved = await older.run.get();
  expect(saved.get("decision.status")).toBe("Pending");
  expect(saved.get("decision.primaryFindingId")).toBe("bank-beneficiary");
  const history = await page.request.get(older.path, {
    headers: guest.headers,
  });
  expect(history.ok()).toBe(true);
  privateCache(history.headers());
  expect((await history.json()).decision).toEqual(saved.get("decision"));
  expect((await record.get()).updateTime?.isEqual(published.updateTime!)).toBe(
    true,
  );
  expect((await record.collection("notices").get()).empty).toBe(true);

  expect((await complete(older.path)).status()).toBe(200);
  expect((await older.run.get()).updateTime?.isEqual(saved.updateTime!)).toBe(
    true,
  );
  expect((await complete(unfinished.path)).status()).toBe(404);
  expect((await unfinished.run.get()).get("decision")).toBeUndefined();
  expect((await unfinished.run.collection("attempts").get()).empty).toBe(true);

  const foreign = await browser.newPage({
    baseURL: process.env.PS2_TEST_ORIGIN,
  });
  try {
    const outsider = await enter(foreign);
    expect(
      (
        await foreign.request.get(older.path, { headers: outsider.headers })
      ).status(),
    ).toBe(404);
    expect(
      (
        await foreign.request.post(`${older.path}/recover`, {
          headers: outsider.headers,
        })
      ).status(),
    ).toBe(404);
    const wrongParent = services().db.collection("cases").doc();
    await wrongParent.set({ ownerUid: guest.uid, status: "submitted" });
    expect(
      (
        await complete(`/api/cases/${wrongParent.id}/runs/${older.run.id}`)
      ).status(),
    ).toBe(404);
  } finally {
    await foreign.close();
  }
});

test("concurrent finalization creates one immutable result and one scoped notice", async ({
  page,
}) => {
  const { record, complete } = await setup(page);
  const { run, revId, path } = await seedRun(record, "missingBeneficiary");
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => complete(path)),
  );
  for (const response of responses) expect(response.status()).toBe(200);

  const saved = await run.get();
  const notices = await record.collection("notices").get();
  expect(notices.size).toBe(1);
  expect(notices.docs[0].id).toBe(run.id);
  const { expected } = decisionFixtures.missingBeneficiary;
  expect(notices.docs[0].data()).toMatchObject({
    caseId: record.id,
    revisionId: revId,
    runId: run.id,
    status: "Pending",
    state: "queued",
    reasonCode: expected.code,
    reason: expected.reason,
    action: expected.action,
    idempotencyKey: `decision/${record.id}/${run.id}`,
  });
  expect(notices.docs[0].get("createdAt").isEqual(saved.get("decidedAt"))).toBe(
    true,
  );
  expect((await record.get()).get("currentDecision")).toMatchObject({
    revisionId: revId,
    runId: run.id,
    status: "Pending",
  });
  expect((await run.collection("attempts").get()).empty).toBe(true);
  expect((await complete(path)).status()).toBe(200);
  expect((await run.get()).updateTime?.isEqual(saved.updateTime!)).toBe(true);
  expect((await record.collection("notices").get()).size).toBe(1);
});

test("a failed notice write rolls back publication and the same request can retry", async ({
  page,
}) => {
  const { record, complete } = await setup(page);
  const { run, path } = await seedRun(record, "missingBeneficiary");
  const notice = record.collection("notices").doc(run.id);
  await notice.create({ fixtureConflict: true });
  expect((await complete(path)).status()).toBe(503);
  expect((await run.get()).get("decision")).toBeUndefined();
  expect((await record.get()).get("currentDecision")).toBeUndefined();
  expect((await notice.get()).data()).toEqual({ fixtureConflict: true });

  await notice.delete();
  expect((await complete(path)).status()).toBe(200);
  expect((await run.get()).get("decision.status")).toBe("Pending");
  expect((await notice.get()).get("state")).toBe("queued");
});
