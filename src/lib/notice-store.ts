import { randomUUID } from "node:crypto";
import type { DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { isRecordId } from "./case-access";
import { CaseUnavailableError, getFirebaseServices } from "./firebase-server";
import { caseRef, IntakeError } from "./intake-server";
import { noticeTimeoutMs, resendTransport, type NoticeDelivery, type NoticeEnvelope, type NoticeTransport } from "./resend-notices";

const leaseMs = noticeTimeoutMs + 10_000;
const windowMs = 23 * 60 * 60 * 1000;
const maxAttempts = 4;

export type NoticeState = "queued" | "sending" | "accepted" | "retryable" | "failed" | "superseded";

export async function requireNoticeLeaseFree(tx: Transaction, record: DocumentSnapshot) {
  const runId = record.get("currentRunId");
  if (!isRecordId(runId)) return;
  const notice = await tx.get(record.ref.collection("notices").doc(runId));
  if (notice.get("state") === "sending" && notice.get("lease.expiresAt") > Date.now())
    throw new IntakeError("A notification is being sent. Your correction is saved. Try Resubmit again shortly.", 409);
}

function noticeMessage(notice: DocumentSnapshot, transport: NoticeTransport): NoticeEnvelope {
  const status = notice.get("status");
  const link = `${transport.origin}/vendor/cases/${notice.get("caseId")}`;
  return {
    from: transport.from, to: [transport.recipient], subject: `Vendor application ${status}`,
    text: [`Status: ${status}`, notice.get("reason"), notice.get("action"), `Open your case: ${link}`,
      "Open this link in the browser where you submitted your application."].filter(Boolean).join("\n\n"),
  };
}

export async function dispatchNotice(uid: string, caseId: string, runId: string, injected?: NoticeTransport) {
  if (!isRecordId(runId)) throw new CaseUnavailableError();
  const { db, mode } = getFirebaseServices();
  const transport = mode === "local" ? injected : resendTransport();
  const record = caseRef(caseId);
  const run = record.collection("runs").doc(runId);
  const notice = record.collection("notices").doc(runId);
  const claimId = randomUUID();
  const attemptRef = notice.collection("attempts").doc(claimId);
  const claim = await db.runTransaction(async (tx) => {
    const [parent, result, saved] = await tx.getAll(record, run, notice);
    if (parent.get("ownerUid") !== uid || parent.get("status") !== "submitted" || result.get("caseId") !== caseId)
      throw new CaseUnavailableError();
    if (!saved.exists) return { state: "unavailable" as const };
    const revisionId = result.get("revisionId");
    const status = saved.get("status");
    const key = saved.get("idempotencyKey");
    if (!isRecordId(revisionId) || saved.get("caseId") !== caseId || saved.get("runId") !== runId || saved.get("revisionId") !== revisionId ||
        !["Pending", "Rejected"].includes(status) || result.get("decision.status") !== status ||
        key !== `decision/${caseId}/${runId}` || typeof saved.get("reason") !== "string")
      throw new CaseUnavailableError();
    const revision = await tx.get(record.collection("revisions").doc(revisionId));
    if (revision.get("caseId") !== caseId) throw new CaseUnavailableError();
    const state = saved.get("state") as NoticeState;
    if (["accepted", "failed", "superseded"].includes(state)) return { state };
    const now = Date.now();
    const lease = saved.get("lease") as { id: string; expiresAt: number } | undefined;
    if (state === "sending" && lease && lease.expiresAt > now) return { state };
    const attempts = (saved.get("attemptCount") ?? 0) as number;
    const firstAttemptAt = (saved.get("firstAttemptAt") ?? now) as number;
    const stale = parent.get("currentRunId") !== runId || parent.get("currentRevisionId") !== revisionId ||
      parent.get("currentDecision.runId") !== runId || parent.get("currentDecision.revisionId") !== revisionId ||
      parent.get("currentDecision.status") !== status;
    const exhausted = attempts >= maxAttempts || now >= firstAttemptAt + windowMs;
    if (stale || exhausted) {
      const finalState = stale ? "superseded" as const : "failed" as const;
      if (state === "sending" && lease)
        tx.update(notice.collection("attempts").doc(lease.id), { state: "interrupted", endedAt: now });
      tx.update(notice, { state: finalState, lease: null, nextAttemptAt: null, ...(exhausted && !stale ? { errorCode: "retry-window-exhausted" } : {}) });
      return { state: finalState };
    }
    if (!transport || (saved.get("nextAttemptAt") ?? 0) > now) return { state: transport ? state : "unconfigured" as const };
    const message = (saved.get("message") as NoticeEnvelope | undefined) ?? noticeMessage(saved, transport);
    if (state === "sending" && lease)
      tx.update(notice.collection("attempts").doc(lease.id), { state: "interrupted", endedAt: now });
    const expiresAt = now + leaseMs;
    tx.create(attemptRef, { number: attempts + 1, state: "sending", startedAt: now });
    tx.update(notice, { state: "sending", attemptCount: attempts + 1, firstAttemptAt, nextAttemptAt: null,
      message, lease: { id: claimId, expiresAt } });
    return { state: "claimed" as const, key, message, startedAt: now, firstAttemptAt, attempt: attempts + 1, expiresAt };
  });
  if (claim.state !== "claimed" || !transport) return claim.state;
  let delivery: NoticeDelivery;
  let providerDurationMs: number | undefined;
  if (Date.now() + noticeTimeoutMs >= claim.expiresAt) {
    delivery = { kind: "retryable", code: "claim-aged-before-dispatch" };
  } else {
    const started = performance.now();
    try {
      delivery = await transport.send(claim.message, claim.key);
    } catch {
      delivery = { kind: "retryable", code: "transport-interrupted" };
    } finally {
      providerDurationMs = Math.round(performance.now() - started);
    }
  }
  const now = Date.now();
  const nextAttemptAt = now + 5000 * 2 ** (claim.attempt - 1);
  const canRetry = delivery.kind === "retryable" && claim.attempt < maxAttempts && nextAttemptAt < claim.firstAttemptAt + windowMs;
  const state: NoticeState = delivery.kind === "accepted" ? "accepted" : canRetry ? "retryable" : "failed";
  await db.runTransaction(async (tx) => {
    const saved = await tx.get(notice);
    if (saved.get("lease.id") !== claimId) return;
    const outcome = delivery.kind === "accepted" ? { providerId: delivery.providerId, acceptedAt: now, errorCode: null } : { errorCode: delivery.code };
    tx.update(attemptRef, { state, endedAt: now, durationMs: now - claim.startedAt,
      ...(providerDurationMs === undefined ? {} : { providerDurationMs }), ...outcome });
    tx.update(notice, { state, lease: null, nextAttemptAt: canRetry ? nextAttemptAt : null, ...outcome });
  });
  return state;
}
