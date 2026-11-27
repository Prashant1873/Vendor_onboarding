import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { sampleFolders, samplePdf } from "../src/lib/sample-evidence";
import { decisionFixtures } from "./decision-fixtures";
import { scannedPdf } from "./intake-fixture";
import { enter, privateCache, services } from "./seed-private-records";

type Marker = { at: number; elapsed: number };
type BrowserMeasure = { stage: string; offsetMs: number; durationMs: number; result: string };
type BrowserTrace = {
  selection?: Marker;
  submit?: Marker;
  rendered?: Marker;
  memory?: number;
  measures: BrowserMeasure[];
};
type BrowserWindow = Window & { perfJourney?: () => BrowserTrace };
type ServerSpan = {
  caseKey: string;
  runKey?: string;
  stage: string;
  startedAt: number;
  durationMs: number;
  result: string;
  documents?: number;
  objects?: number;
  pages?: number;
  active?: number;
  queued?: number;
};
type Traffic = {
  stage: "ticket" | "upload" | "finalize" | "submit" | "recover" | "list" | "detail" | "run";
  at: number;
  durationMs: number;
  responseBytes: number | null;
  status: number;
};
type FilePayload = { name: string; mimeType: string; buffer: Buffer };
const opaque = (id: string) => createHash("sha256").update(id).digest("hex").slice(0, 16);
const rounded = (value: number) => Math.round(value);

async function observe(page: Page, reason: string, status: string, caseId?: string) {
  await page.evaluate(({ reason, status, caseId }) => {
    const now = () => ({ at: Date.now(), elapsed: performance.now() });
    let selection: Marker | undefined;
    let submit: Marker | undefined;
    let rendered: Marker | undefined;
    const memory = performance as Performance & { memory?: { usedJSHeapSize: number } };
    let maxHeap = memory.memory?.usedJSHeapSize;
    const inspect = () => {
      const heap = memory.memory?.usedJSHeapSize;
      if (heap !== undefined) maxHeap = Math.max(maxHeap ?? 0, heap);
      if (caseId) {
        const row = document.getElementById("case-" + caseId)?.closest("tr");
        const cells = row ? Array.from(row.cells, ({ textContent }) => textContent) : [];
        if (cells.includes(reason) && cells.includes(status)) rendered ??= now();
      } else {
        const heading = document.querySelector(".decision-reason");
        if (heading?.textContent === reason &&
          heading.closest(".run-panel")?.querySelector(".run-heading")?.textContent === status) rendered ??= now();
      }
    };
    performance.clearMeasures();
    performance.clearResourceTimings();
    performance.setResourceTimingBufferSize(4096);
    performance.mark("ps2:capture");
    document.addEventListener("change", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "file") selection ??= now();
    }, { capture: true });
    document.addEventListener("click", (event) => {
      if (event.target instanceof Element &&
        event.target.closest("button")?.textContent?.trim() === "Submit for review") submit ??= now();
    }, { capture: true });
    const observer = new MutationObserver(inspect);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    (window as BrowserWindow).perfJourney = () => {
      inspect();
      return { selection, submit, rendered, memory: maxHeap,
        measures: (performance.getEntriesByType("measure") as PerformanceMeasure[])
          .filter(({ name }) => name.startsWith("ps2:"))
          .map(({ name, startTime, duration, detail }) => ({
            stage: name.slice(4), offsetMs: Math.round(startTime - (selection?.elapsed ?? 0)),
            durationMs: Math.round(duration), result: String(detail),
          })),
      };
    };
  }, { reason, status, caseId });
}

async function readTraffic(page: Page, casePath: string, selectedAt: number) {
  return page.evaluate(({ casePath, selectedAt }) => {
    const entries: Traffic[] = [];
    for (const entry of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
      const url = new URL(entry.name);
      if (url.origin !== location.origin) continue;
      const at = performance.timeOrigin + entry.startTime;
      if (at < selectedAt) continue;
      let stage: Traffic["stage"] | undefined;
      if (url.pathname === "/api/procurement/case") stage = "list";
      else if (url.pathname === casePath) stage = "detail";
      else if (url.pathname === casePath + "/submit") stage = "submit";
      else if (url.pathname === casePath + "/intake") {
        if (url.searchParams.has("file")) stage = "upload";
        else if (entry.responseStatus === 201) stage = "ticket";
        else stage = "finalize";
      } else if (url.pathname.startsWith(casePath + "/runs/")) {
        stage = url.pathname.endsWith("/recover") ? "recover" : "run";
      }
      if (stage) entries.push({
        stage, at,
        durationMs: Math.round(entry.duration),
        responseBytes: entry.encodedBodySize,
        status: entry.responseStatus,
      });
    }
    return entries;
  }, { casePath, selectedAt });
}

async function clockBound(page: Page) {
  const before = Date.now();
  const browser = await page.evaluate(() => Date.now());
  const after = Date.now();
  return Math.max(Math.abs(browser - before), Math.abs(after - browser)) + 2;
}

const nativeFiles = sampleFolders[0].map(({ name, lines }) => ({
  name, mimeType: "application/pdf", buffer: Buffer.from(samplePdf(lines)),
}));

async function scanFixture(page: Page, lines: string[], recoverable = false) {
  const width = 1280;
  const height = 560;
  const base64 = await page.evaluate(({ lines, width, height }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "black";
    context.font = "42px Arial";
    lines.forEach((line, index) => context.fillText(line, 48, 84 + index * 78));
    return canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
  }, { lines, width, height });
  const scan = scannedPdf(Buffer.from(base64, "base64"), width, height);
  const buffer = recoverable ? Buffer.concat([scan, Buffer.from("\n% ps2-perf-recovery-v1\n")]) : scan;
  return [...nativeFiles.slice(0, 3), { name: nativeFiles[3].name, mimeType: "application/pdf", buffer }];
}

async function runJourney(page: Page, procurement: Page, files: FilePayload[], expected: {
  status: string; reason: string; attempts: string[]; action?: string;
  attemptState?: "recovered" | "unresolved";
}) {
  const db = services().db;
  await page.goto("/vendor");
  await page.getByRole("button", { name: "Start application" }).click();
  await expect(page.getByRole("heading", { name: "Upload documents" })).toBeVisible();
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  const ref = db.collection("cases").doc(caseId);
  const casePath = "/api/cases/" + caseId;
  try {
    await procurement.goto("/procurement");
    await expect(procurement.getByRole("heading", { name: "No submitted applications yet" })).toBeVisible();
    const boundBefore = await clockBound(page);
    await observe(page, expected.reason, expected.status);
    await observe(procurement, expected.reason, expected.status, caseId);
    await page.getByRole("button", { name: "Upload Document" }).click();
    await page.getByRole("dialog").locator('input[type="file"]').setInputFiles(files);
    await page.getByRole("button", { name: "Review details" }).click();
    const receipt = page.waitForResponse((response) =>
      new URL(response.url()).pathname === casePath + "/submit" && response.request().method() === "POST");
    await page.getByRole("button", { name: "Submit for review" }).click();
    const submitted = await receipt;
    const receiptAt = Date.now();
    expect(submitted.ok()).toBe(true);
    privateCache(await submitted.allHeaders());
    const { runId, revisionId } = await submitted.json();
    const caseLink = procurement.locator(`a[href="/procurement/cases/${caseId}"]`);
    const row = procurement.getByRole("row").filter({ has: caseLink });
    const listObservation = expect(row.getByText(expected.reason, { exact: true })).toBeVisible();
    const listDecision = procurement.waitForResponse(async (response) => {
      if (!response.ok() || new URL(response.url()).pathname !== "/api/procurement/case") return false;
      const { cases } = await response.json();
      return cases.some((item: { id: string; revisionId: string; decision: string; reason: string }) =>
        item.id === caseId && item.revisionId === revisionId &&
        item.decision === expected.status && item.reason === expected.reason);
    });
    await expect(page.locator(".decision-reason")).toHaveText(expected.reason);
    await expect(page.getByRole("status").filter({ hasText: new RegExp(`^${expected.status}$`) })).toBeVisible();
    await listObservation;
    const listRenderedAt = await procurement.evaluate(() => (window as BrowserWindow).perfJourney?.().rendered?.at);
    const matchingList = await listDecision;
    privateCache(await matchingList.allHeaders());
    const marker = await page.evaluate(() => (window as BrowserWindow).perfJourney?.());
    if (!marker?.selection || !marker.submit || !marker.rendered) throw Error("Browser journey timing markers were not observed");
    const skewMs = Math.max(boundBefore, await clockBound(page), await clockBound(procurement));
    expect(marker.selection).toBeDefined();
    expect(marker.submit).toBeDefined();
    expect(marker.rendered).toBeDefined();
    expect(marker.measures.filter(({ stage }) => stage === "file-read")).toHaveLength(files.length);

    const detailsAt = Date.now();
    const detailRun = procurement.waitForResponse((response) =>
      response.ok() && new URL(response.url()).pathname === `${casePath}/runs/${runId}`);
    await caseLink.click();
    const detail = await detailRun;
    privateCache(await detail.allHeaders());
    const { run, decision, events } = await detail.json();
    await expect(procurement.locator(".decision-reason")).toHaveText(expected.reason);
    await expect(procurement.getByRole("status").filter({ hasText: new RegExp(`^${expected.status}$`) })).toBeVisible();
    const detailRenderedAt = Date.now();
    expect(run.revisionId).toBe(revisionId);
    expect(decision.status).toBe(expected.status);
    const finding = decision.findings.find(({ id }: { id: string }) => id === decision.primaryFindingId);
    expect(finding?.reason).toBe(expected.reason);
    expect(finding?.action).toBe(expected.action);

    const runRef = ref.collection("runs").doc(runId);
    const [durable, caseSnapshot, attempts, notices] = await Promise.all([
      runRef.get(), ref.get(), runRef.collection("attempts").get(), ref.collection("notices").get(),
    ]);
    expect(caseSnapshot.get("currentDecision")).toEqual({ runId, revisionId, status: expected.status });
    expect(durable.get("decision")).toEqual(decision);
    expect(attempts.docs.map((attempt) => attempt.get("provider"))).toEqual(expected.attempts);
    expect(attempts.docs.map((attempt) => attempt.get("state"))).toEqual(expected.attemptState ? [expected.attemptState] : []);
    const notice = notices.docs[0];
    expect(notice?.get("state")).toBe(expected.status === "Approved" ? undefined : "queued");
    const noticeAttempts = notice ? await notice.ref.collection("attempts").get() : undefined;
    const decidedAt = durable.get("decidedAt").toMillis() as number;
    const source = process.env.PS2_PERF_TRACE!;
    const caseKey = opaque(caseId);
    const runKey = opaque(runId);
    const server = (await readFile(source, "utf8")).trim().split(/\r?\n/).map((line) => JSON.parse(line) as ServerSpan)
      .filter((span) => span.caseKey === caseKey && (!span.runKey || span.runKey === runKey))
      .map(({ stage, startedAt, durationMs, result, documents, objects, pages, active, queued }) => ({
        stage, offsetMs: startedAt - marker.selection!.at, durationMs, result, documents, objects, pages, active, queued,
      }));
    expect(server.filter(({ stage }) => stage === "storage-validation")).toHaveLength(files.length);
    expect(server.some(({ stage }) => stage === "review-read")).toBe(true);
    expect(server.filter(({ stage }) => stage === "decision-transaction")).toHaveLength(1);
    expect(server.filter(({ stage }) => stage === "document-ai-call")).toHaveLength(expected.attempts.length);
    const traffic = {
      vendor: await readTraffic(page, casePath, marker.selection.at),
      procurement: await readTraffic(procurement, casePath, marker.selection.at),
    };
    const upload = (events as { label: string; at?: number; durationMs?: number }[])
      .filter(({ label }) => label === "Evidence upload")
      .map(({ at, durationMs }) => ({ offsetMs: at! - marker.selection!.at, durationMs }));
    expect(upload).toHaveLength(files.length);
    expect(upload.every(({ durationMs }) => Number.isFinite(durationMs))).toBe(true);
    const listAndDetail = await Promise.all([matchingList, detail].map(async (matched) => {
      const responseBytes = (await matched.body()).byteLength;
      const { responseEnd } = matched.request().timing();
      return { durationMs: responseEnd >= 0 ? rounded(responseEnd) : null,
        responseBytes, status: matched.status() };
    }));
    function freshness(at?: number) {
      if (at === undefined) return { available: false, uncertaintyMs: skewMs };
      const observed = at - decidedAt;
      return observed >= -skewMs
        ? { available: true, lowerMs: Math.max(0, observed - skewMs), upperMs: observed + skewMs }
        : { available: false, uncertaintyMs: skewMs };
    }
    const metrics = {
      receiptMs: receiptAt - marker.submit!.at,
      totalMs: rounded(marker.rendered!.elapsed - marker.selection!.elapsed),
      preparedMs: rounded(marker.submit!.elapsed - marker.selection!.elapsed),
      submitToVendorMs: rounded(marker.rendered!.elapsed - marker.submit!.elapsed),
      publishedAfterSubmitMs: decidedAt - marker.submit!.at,
      firstStageAfterSubmitMs: durable.get("createdAt").toMillis() - marker.submit!.at,
      validationMs: durable.get("validationDurationMs") as number,
      durableToVendor: freshness(marker.rendered!.at),
      durableToList: freshness(listRenderedAt),
      detailOpenMs: detailRenderedAt - detailsAt,
      skewMs,
    };
    expect(metrics.receiptMs).toBeGreaterThan(0);
    expect(metrics.totalMs).toBeGreaterThan(metrics.receiptMs);
    expect(metrics.validationMs).toBeGreaterThanOrEqual(0);
    return {
      caseKey, runKey, revisionKey: opaque(revisionId), files: files.map(({ buffer }) => buffer.length),
      status: expected.status, metrics, browser: marker.measures, upload, sampledJsHeapBytes: marker.memory, server,
      listAndDetail,
      providerAttempts: attempts.docs.map((attempt, index) => ({
        provider: attempt.get("provider") as string, state: attempt.get("state") as string, attempt: index + 1,
        offsetMs: attempt.get("startedAt") - marker.selection!.at, durationMs: attempt.get("durationMs") as number,
        tokens: attempt.get("usage.unknown") ? "unknown" : attempt.get("usage.total") as number | undefined,
      })),
      generationCalls: attempts.docs.filter((attempt) => attempt.get("provider") === "gemini").length,
      notice: { state: (notice?.get("state") as string | undefined) ?? "none", attempts: noticeAttempts?.size ?? 0,
        providerResponseMs: noticeAttempts?.docs[0]?.get("durationMs") as number | undefined },
      traffic: Object.fromEntries(Object.entries(traffic).map(([view, entries]) => [view, entries.map(({ at, ...entry }) => ({
        ...entry, offsetMs: rounded(at - marker.selection!.at),
      }))])),
    };
  } finally {
    await procurement.goto("about:blank");
    await page.goto("about:blank");
    const [objects] = await services().bucket.getFiles({ prefix: ref.path + "/files/" });
    await Promise.all(objects.map((object) => object.delete()));
    await db.recursiveDelete(ref);
  }
}

test("measures native, OCR and recovery decisions in both workspaces @performance", async ({ page, context, browser }) => {
  test.skip(!process.env.PS2_PERF_TRACE, "Run with the local performance launcher");
  expect(process.env.PS2_PERF_RECOVERY).toBeUndefined();
  const warm = Number(process.env.PS2_PERF_WARM_SAMPLES ?? 1);
  expect(Number.isSafeInteger(warm) && warm > 0 && warm <= 100).toBe(true);
  test.setTimeout((warm * 3 + 6) * 90_000);
  await enter(page);
  const procurement = await context.newPage();
  const fixtures = {
    native: { files: nativeFiles, expected: decisionFixtures.complete.expected },
    "browser-ocr": {
      files: await scanFixture(page, sampleFolders[0][3].lines),
      expected: decisionFixtures.complete.expected,
    },
    recovery: {
      files: await scanFixture(page, [], true),
      expected: { ...decisionFixtures.recoveredScan.expected, attemptState: "recovered" as const },
    },
    "unresolved-recovery": {
      files: await scanFixture(page, []),
      expected: { ...decisionFixtures.unreadableScan.expected, attemptState: "unresolved" as const },
    },
  };
  async function measure(fixture: keyof typeof fixtures, profile: string, vendor = page, buyer = procurement) {
    const { files, expected } = fixtures[fixture];
    const sample = await runJourney(vendor, buyer, files, expected);
    expect(sample.generationCalls).toBe(0);
    const ocr = sample.browser.filter(({ stage }) => stage === "ocr-recognize");
    expect(ocr).toHaveLength(fixture === "native" ? 0 : 1);
    console.log("PS2_PERF_SAMPLE " + JSON.stringify({
      fixture, profile, chromium: browser.version(), serviceReadyMs: Number(process.env.PS2_PERF_READY_MS), ...sample,
    }));
  }
  await measure("native", "cold-service");
  await measure("browser-ocr", "priming");
  await measure("recovery", "priming");
  for (let index = 0; index < warm; index++) {
    await measure("native", "warm");
    await measure("browser-ocr", "warm");
    await measure("recovery", "warm");
  }
  await measure("unresolved-recovery", "miss");
  const cold = await browser.newContext({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const vendor = await cold.newPage();
    await enter(vendor);
    await measure("browser-ocr", "cold-browser", vendor, await cold.newPage());
  } finally {
    await cold.close();
  }
});
