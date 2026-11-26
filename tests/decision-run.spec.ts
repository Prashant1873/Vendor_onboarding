import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { processIntakeRun } from "../src/lib/intake-recovery";
import { RecoveryTimeout } from "../src/lib/recovery-providers";
import { samplePdf } from "../src/lib/sample-evidence";
import {
  bankLetter,
  decisionFixtures,
  evidenceFiles,
} from "./decision-fixtures";
import { enter, services } from "./seed-private-records";

test("complete company receives a saved Approved decision in both workspaces", async ({
  page,
}) => {
  test.slow();
  const guest = await enter(page);
  await page.getByRole("button", { name: "Start application" }).click();
  await expect(
    page.getByRole("heading", { name: "Upload documents" }),
  ).toBeVisible();
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  const upload = page.getByRole("button", { name: "Upload Document" });
  await upload.click();
  const desktop = page.getByRole("dialog", { name: "Vendor’s Desktop" });
  await desktop.getByRole("button", { name: "Vendor 1" }).click();
  for (const checkbox of await desktop.getByRole("checkbox").all())
    await checkbox.check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
  await page.getByRole("button", { name: "Review details" }).click();
  await page.getByRole("button", { name: "Edit business details" }).click();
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
  expect(record.get("currentDecision")).toMatchObject({
    runId,
    status: "Approved",
  });
  expect(stored.get("decision.status")).toBe("Approved");
  expect((await run.collection("attempts").get()).size).toBe(0);
  expect((await record.ref.collection("notices").get()).size).toBe(0);

  const response = await page.request.get(
    `/api/cases/${caseId}/runs/${runId}`,
    {
      headers: guest.headers,
    },
  );
  expect(response.ok()).toBe(true);
  const { decision } = await response.json();
  expect(decision).toEqual(stored.get("decision"));
  expect(decision.findings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        code: "bank-beneficiary",
        result: "passed",
        sources: expect.arrayContaining([
          expect.objectContaining({
            kind: "document",
            page: 1,
            method: "pdf-text",
          }),
          expect.objectContaining({
            kind: "synthetic",
            label: "Simulated bank verification",
          }),
        ]),
      }),
    ]),
  );
  await page.reload();
  await expect(approved).toBeVisible();
  await page.goto(`/procurement/cases/${caseId}`);
  await expect(approved).toBeVisible();
  await expect(page.getByText("Simulated bank verification", { exact: false }).first()).toBeHidden();
  await page.getByText("Findings and evidence", { exact: true }).click();
  await expect(
    page.getByText("Simulated bank verification", { exact: false }).first(),
  ).toBeVisible();
});

async function submitFixture(page: Page, name: keyof typeof decisionFixtures) {
  const guest = await enter(page);
  const fixture = decisionFixtures[name];
  const { db, bucket } = services();
  const record = db.collection("cases").doc();
  await record.set({ ownerUid: guest.uid, status: "draft" });
  const files = [];
  for (const { pages, name, contentType } of evidenceFiles(fixture.documents)) {
    const file = record.collection("files").doc();
    const bytes = Buffer.from(samplePdf(["Fictional decision fixture"]));
    let generation = "1";
    if (pages.some(({ readable }) => !readable)) {
      const object = bucket.file(file.path);
      await object.save(bytes, { contentType });
      const [metadata] = await object.getMetadata();
      generation = String(metadata.generation);
    }
    await file.set({
      caseId: record.id,
      name,
      objectPath: file.path,
      contentType,
      bytes: bytes.length,
      generation,
      state: "ready",
    });
    for (const page of pages)
      await file.collection("pages").doc(String(page.page)).set(page);
    files.push({ id: file.id, generation });
  }
  const path = `/api/cases/${record.id}`;
  const response = await page.request.post(`${path}/submit`, {
    headers: guest.headers,
    data: {
      key: randomUUID(),
      version: 0,
      files,
      edits: "edits" in fixture ? fixture.edits : {},
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  const { runId } = await response.json();
  return {
    guest,
    record,
    runId,
    path: `${path}/runs/${runId}`,
    expected: fixture.expected,
  };
}

for (const name of [
  "missingBeneficiary",
  "wrongRegistration",
  "unrelatedBeneficiary",
  "recoveredScan",
  "unreadableScan",
] as const) {
  test(`ordinary run records outcome and notice policy for ${name}`, async ({ page }, testInfo) => {
    const { guest, record, runId, path, expected } = await submitFixture(
      page,
      name,
    );
    const scanned = name === "recoveredScan" || name === "unreadableScan";
    if (scanned) {
      let ocrCalls = 0;
      const result = await processIntakeRun(guest.uid, record.id, runId, {
        async ocr({ page }) {
          ocrCalls++;
          expect(page).toBe(1);
          if (name === "unreadableScan") throw new RecoveryTimeout();
          return bankLetter.join("\n");
        },
      });
      expect(result).toBe("complete");
      expect(ocrCalls).toBe(1);
    }
    const complete = await page.request.post(`${path}/recover`, {
      headers: guest.headers,
    });
    expect(complete.ok(), await complete.text()).toBe(true);
    const response = await page.request.get(path, { headers: guest.headers });
    const { run, decision, attempts, events } = await response.json();
    expect(decision.status).toBe(expected.status);
    expect(
      attempts.map(({ provider }: { provider: string }) => provider),
    ).toEqual(expected.attempts);
    if (scanned) expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: "Browser OCR", outcome: "unreadable" }),
      expect.objectContaining({ label: "Document AI", outcome: name === "unreadableScan" ? "timeout" : "recovered", durationMs: expect.any(Number) }),
    ]));
    const finding = decision.findings.find(
      ({ id }: { id: string }) => id === decision.primaryFindingId,
    );
    expect(finding).toMatchObject({
      code: expected.code,
      result: expected.result,
      reason: expected.reason,
    });
    if ("sourceId" in expected)
      expect(finding.sources).toContainEqual(
        expect.objectContaining({ kind: "synthetic", id: expected.sourceId }),
      );

    const notices = await record.collection("notices").get();
    if ("action" in expected) {
      expect(notices.size).toBe(1);
      expect(notices.docs[0].data()).toMatchObject({
        runId,
        reasonCode: expected.code,
        reason: expected.reason,
        action: expected.action,
      });
      await page.goto(`/vendor/cases/${record.id}`);
      await expect(
        page.getByText(expected.status, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(expected.action, { exact: true }),
      ).toBeVisible();
    } else {
      expect(notices.size).toBe(0);
      expect(
        decision.findings.find(
          ({ code }: { code: string }) => code === "bank-beneficiary",
        ).sources,
      ).toContainEqual(
        expect.objectContaining({
          kind: "document",
          method: "document-ai",
          page: 1,
          attemptId: attempts[0].id,
        }),
      );
    }
    await writeFile(testInfo.outputPath("decision.json"), JSON.stringify({
      caseId: record.id,
      runId,
      revisionId: run.revisionId,
      status: decision.status,
      finding,
      recovery: attempts.map(({ id, provider, fileId, page, state }: {
        id: string; provider: string; fileId: string; page: number; state: string;
      }) => ({ id, provider, fileId, page, state })),
    }, null, 2));
  });
}

test("an evidence-ready run can finish on retry without rerunning recovery", async ({
  page,
}) => {
  const guest = await enter(page);
  const record = services().db.collection("cases").doc();
  const revision = record.collection("revisions").doc();
  const run = record.collection("runs").doc();
  const file = record.collection("files").doc();
  await Promise.all([
    record.set({
      ownerUid: guest.uid,
      status: "submitted",
      currentRevisionId: revision.id,
      currentRunId: run.id,
    }),
    revision.set({
      caseId: record.id,
      values: { entityType: "company" },
      edits: {},
      candidates: [],
      issues: [],
      required: [],
      submittedAt: new Date("2026-11-26T00:00:00Z"),
      files: [
        {
          id: file.id,
          name: "Scan.pdf",
          pages: [{ page: 1, readable: false, method: "browser-ocr" }],
          generation: "1",
          bytes: 1,
          contentType: "application/pdf",
        },
      ],
    }),
    run.set({
      caseId: record.id,
      revisionId: revision.id,
      stage: "evidence-ready",
    }),
  ]);

  const path = `/api/cases/${record.id}/runs/${run.id}`;
  const before = await page.request.get(path, { headers: guest.headers });
  expect(await before.json()).not.toHaveProperty("decision");
  const denied = await page.request.post(`${path}/recover`);
  expect(denied.status()).toBe(401);
  const complete = () =>
    page.request.post(`${path}/recover`, { headers: guest.headers });
  expect((await complete()).status()).toBe(200);
  const saved = await run.get();
  expect(saved.get("decision.status")).toBe("Pending");
  expect((await complete()).status()).toBe(200);
  expect((await run.get()).updateTime?.isEqual(saved.updateTime!)).toBe(true);
  expect((await run.collection("attempts").get()).size).toBe(0);
  expect((await record.collection("notices").get()).size).toBe(1);
});
