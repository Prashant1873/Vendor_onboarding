import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { dispatchNotice } from "../src/lib/notice-store";
import { submitIntake } from "../src/lib/intake-revision";
import type { DecisionStatus } from "../src/lib/decision-model";
import { resendTransport, type NoticeTransport } from "../src/lib/resend-notices";
import { enter, services } from "./seed-private-records";

async function noticeFixture(uid: string, status: DecisionStatus = "Pending") {
  const record = services().db.collection("cases").doc();
  const run = record.collection("runs").doc();
  const revision = record.collection("revisions").doc();
  const notice = record.collection("notices").doc(run.id);
  const reason = status === "Rejected" ? "The beneficiary is unrelated." : "The cheque omits the account holder.";
  const action = "Provide a bank letter for account ending 0333.";
  await Promise.all([
    record.set({ ownerUid: uid, status: "submitted", currentRunId: run.id, currentRevisionId: revision.id,
      currentDecision: { runId: run.id, revisionId: revision.id, status } }),
    run.set({ caseId: record.id, revisionId: revision.id, stage: "evidence-ready", createdAt: new Date(),
      decision: { status, primaryFindingId: "top", findings: [{ id: "top", code: "fixture-decision", reason, action, sources: [] }] } }),
    revision.set({ caseId: record.id, values: {}, files: [], candidates: [], edits: {}, issues: [], required: [] }),
    ...(status === "Approved" ? [] : [notice.set({ caseId: record.id, runId: run.id, revisionId: revision.id, status, state: "queued",
      idempotencyKey: `decision/${record.id}/${run.id}`, recipient: "controlled@example.test", reason, action })]),
  ]);
  return { record, run, revision, notice, reason, action };
}

function transport(send: NoticeTransport["send"]): NoticeTransport {
  return { from: "sender@example.test", recipient: "controlled@example.test", origin: "https://demo.example.test", send };
}

test("the Resend adapter sends the idempotency header and classifies provider responses", async () => {
  const responses = [
    Response.json({ name: "concurrent_idempotent_requests" }, { status: 409 }),
    Response.json({ id: "resend-test" }),
  ];
  const settings = {
    RESEND_API_KEY: "fake-key", PS2_NOTICE_FROM: "sender@example.test",
    PS2_NOTICE_RECIPIENT: "controlled@example.test", PS2_NOTICE_ORIGIN: "https://demo.example.test",
  };
  const message = { from: settings.PS2_NOTICE_FROM, to: [settings.PS2_NOTICE_RECIPIENT], subject: "Pending", text: "Fixture" };
  const adapter = resendTransport(settings, async (url, init) => {
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("test-key");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(message);
    return responses.shift()!;
  });
  expect(await adapter?.send(message, "test-key")).toEqual({ kind: "retryable", code: "provider-request-in-progress" });
  expect(await adapter?.send(message, "test-key")).toEqual({ kind: "accepted", providerId: "resend-test" });
});

test("vendor enters an email on review and their approval is sent once to that address", async ({ page }) => {
  test.slow();
  const guest = await enter(page);
  await page.getByRole("button", { name: "Start application" }).click();
  await page.waitForURL(/\/vendor\/cases\/[A-Za-z0-9]{20}$/);
  const caseId = new URL(page.url()).pathname.split("/").at(-1)!;
  await page.getByRole("button", { name: "Upload Document" }).click();
  const desktop = page.getByRole("dialog");
  await desktop.getByRole("button", { name: "Vendor 1" }).click();
  for (const option of await desktop.getByRole("checkbox").all()) await option.check();
  await desktop.getByRole("button", { name: "Use selected files" }).click();
  await page.getByRole("button", { name: "Review details" }).click();
  const email = page.getByLabel("Decision email");
  await expect(email).toHaveAttribute("type", "email");
  await email.fill("controlled@example.test");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden();
  await page.reload();
  await expect(email).toHaveValue("controlled@example.test");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Approved", exact: true })).toBeVisible();
  const record = services().db.collection("cases").doc(caseId);
  const runId = (await record.get()).get("currentRunId") as string;
  const notice = record.collection("notices").doc(runId);
  expect((await notice.get()).data()).toMatchObject({ status: "Approved", recipient: "controlled@example.test", state: "queued" });
  const mismatched = transport(async () => { throw Error("An address outside the demo inbox cannot dispatch."); });
  expect(await dispatchNotice(guest.uid, caseId, runId, { ...mismatched, recipient: "someone-else@example.test" })).toBe("unconfigured");
  const messages: Parameters<NoticeTransport["send"]>[] = [];
  const allowed = transport(async (...args) => { messages.push(args); return { kind: "accepted", providerId: "approval-fixture" }; });
  expect(await dispatchNotice(guest.uid, caseId, runId, allowed)).toBe("accepted");
  expect(await dispatchNotice(guest.uid, caseId, runId, allowed)).toBe("accepted");
  expect(messages).toHaveLength(1);
  expect(messages[0][0]).toMatchObject({ to: ["controlled@example.test"], subject: "Vendor application Approved" });
  expect(messages[0][0].text).toContain(`/vendor/cases/${caseId}`);
  const response = await page.request.get(`/api/cases/${caseId}/runs/${runId}`, { headers: guest.headers });
  const published = await response.json();
  expect(published.notice).toMatchObject({ state: "accepted", emailRequested: true });
  expect(JSON.stringify(published)).not.toContain("controlled@example.test");
});

test("an existing approval can request an email from the owning browser", async ({ page, browser }) => {
  const owner = await enter(page);
  const { record, run, notice } = await noticeFixture(owner.uid, "Approved");
  await page.goto(`/vendor/cases/${record.id}`);
  await page.getByText("Email my decision", { exact: true }).click();
  await page.getByLabel("Decision email").fill("controlled@example.test");
  const path = `/api/cases/${record.id}/runs/${run.id}/notice`;
  const foreign = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const other = await enter(foreign);
    const denied = await foreign.request.post(path, { headers: other.headers, data: { contactEmail: "controlled@example.test" } });
    expect(denied.status()).toBe(404);
    expect((await notice.get()).exists).toBe(false);
  } finally { await foreign.close(); }
  await page.getByRole("button", { name: "Email decision" }).click();
  await expect(page.getByText("Email delivery is unavailable for this address. Your decision is available here.")).toBeVisible();
  expect((await notice.get()).data()).toMatchObject({ status: "Approved", recipient: "controlled@example.test" });
});

test("an uncertain provider result retries the same payload and key and records only provider acceptance", async ({ page }) => {
  test.slow();
  const guest = await enter(page);
  const { record, run, notice, reason, action } = await noticeFixture(guest.uid);
  const attempts: Parameters<NoticeTransport["send"]>[] = [];
  const simulated = transport(async (...args) => {
    attempts.push(args);
    return attempts.length === 1 ? { kind: "retryable", code: "provider-timeout" } : { kind: "accepted", providerId: "resend-fixture" };
  });
  const localEndpoint = await page.request.post(`/api/cases/${record.id}/runs/${run.id}/notice`, { headers: guest.headers });
  expect(await localEndpoint.json()).toEqual({ state: "unconfigured" });
  expect(await dispatchNotice(guest.uid, record.id, run.id, simulated)).toBe("retryable");
  expect((await notice.get()).data()).toMatchObject({ state: "retryable", reason, action, errorCode: "provider-timeout" });
  await notice.update({ nextAttemptAt: Date.now() - 1 });
  const changedConfiguration = { ...simulated, recipient: "changed@example.test", origin: "https://changed.example.test" };
  expect(await dispatchNotice(guest.uid, record.id, run.id, changedConfiguration)).toBe("accepted");
  expect(await dispatchNotice(guest.uid, record.id, run.id, simulated)).toBe("accepted");
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  const [message, key] = attempts[0];
  expect(key).toBe(`decision/${record.id}/${run.id}`);
  expect(message.to).toEqual(["controlled@example.test"]);
  expect(message.text).toContain(reason);
  expect(message.text).toContain(action);
  expect(message.text).toContain(`https://demo.example.test/vendor/cases/${record.id}`);
  expect(message.text).not.toContain("120100000333");
  const delivered = await notice.get();
  expect(delivered.data()).toMatchObject({ state: "accepted", providerId: "resend-fixture", acceptedAt: expect.any(Number) });
  expect(delivered.get("deliveredAt")).toBeUndefined();
  const recorded = (await notice.collection("attempts").orderBy("number").get()).docs;
  expect(recorded.map((attempt) => attempt.data())).toEqual([
    expect.objectContaining({ state: "retryable", errorCode: "provider-timeout", providerDurationMs: expect.any(Number) }),
    expect.objectContaining({ state: "accepted", providerDurationMs: expect.any(Number) }),
  ]);
  for (const attempt of recorded) expect(attempt.get("providerDurationMs")).toBeGreaterThanOrEqual(0);
  const portal = await page.request.get(`/api/cases/${record.id}/runs/${run.id}`, { headers: guest.headers });
  expect((await portal.json()).notice).toMatchObject({ state: "accepted", reason, action });
});

test("a dispatch claim excludes a concurrent send and a conflicting correction submission", async ({ page }) => {
  test.slow();
  const guest = await enter(page);
  const { record, run, revision, notice } = await noticeFixture(guest.uid, "Rejected");
  const file = record.collection("files").doc();
  await file.set({ caseId: record.id, objectPath: file.path, state: "ready", generation: "1", contentType: "application/pdf", name: "Replacement.pdf", bytes: 8 });
  await file.collection("pages").doc("1").set({ page: 1, method: "pdf-text", readable: true, text: "Fictional bank letter" });
  const correctionId = randomUUID();
  await record.update({ correction: { id: correctionId, revisionId: revision.id, runId: run.id, version: 0, edits: {}, files: [{ id: file.id, generation: "1", pageCount: 1 }] } });
  const claim = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  let calls = 0;
  const simulated = transport(async () => {
    calls++;
    claim.resolve();
    await finish.promise;
    return { kind: "accepted", providerId: "rejected-fixture" };
  });
  const sending = dispatchNotice(guest.uid, record.id, run.id, simulated);
  await Promise.race([claim.promise, sending.then((state) => { throw Error(`Unexpected ${state}`); })]);
  try {
    const payload = { correctionId, key: randomUUID(), version: 0, edits: {}, files: [{ id: file.id, generation: "1" }] };
    expect(await dispatchNotice(guest.uid, record.id, run.id, simulated)).toBe("sending");
    await expect(submitIntake(record.id, guest.uid, payload)).rejects.toThrow("notification is being sent");
    finish.resolve();
    expect(await sending).toBe("accepted");
    expect((await submitIntake(record.id, guest.uid, payload)).revisionId).not.toBe(revision.id);
  } finally {
    finish.resolve();
    await sending;
  }
  expect(calls).toBe(1);
  expect((await notice.get()).get("state")).toBe("accepted");
});

test("expired, superseded and approval without an email never send and a foreign guest is denied", async ({ page, browser }) => {
  test.slow();
  const owner = await enter(page);
  const pending = await noticeFixture(owner.uid);
  const approved = await noticeFixture(owner.uid, "Approved");
  const superseded = await noticeFixture(owner.uid);
  let calls = 0;
  const simulated = transport(async () => { calls++; return { kind: "accepted", providerId: "unexpected" }; });
  const other = await browser.newPage({ baseURL: process.env.PS2_TEST_ORIGIN });
  try {
    const foreign = await enter(other);
    const denied = await other.request.post(`/api/cases/${pending.record.id}/runs/${pending.run.id}/notice`, { headers: foreign.headers });
    expect(denied.status()).toBe(404);
  } finally {
    await other.close();
  }
  await pending.notice.update({ state: "retryable", firstAttemptAt: Date.now() - 24 * 60 * 60 * 1000, attemptCount: 1 });
  await superseded.record.update({ currentRunId: approved.run.id });
  expect(await dispatchNotice(owner.uid, pending.record.id, pending.run.id, simulated)).toBe("failed");
  expect((await pending.notice.get()).get("reason")).toBe(pending.reason);
  expect(await dispatchNotice(owner.uid, approved.record.id, approved.run.id, simulated)).toBe("unavailable");
  expect(await dispatchNotice(owner.uid, superseded.record.id, superseded.run.id, simulated)).toBe("superseded");
  expect(calls).toBe(0);
});
