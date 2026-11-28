import { randomUUID } from "node:crypto";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { isRecordId } from "./case-access";
import { CaseUnavailableError, getFirebaseServices } from "./firebase-server";
import { caseRef, IntakeError } from "./intake-server";
import type { IntakeRevision } from "./intake-revision";
import type { Candidate, IntakeFile, PageTranscript } from "./intake-model";
import type { RunEvent } from "./run-events";

export type Provider = "document-ai" | "gemini-count" | "gemini";
export type Target = { file: IntakeRevision["files"][number]; page: number };
export type RecoveryState =
  | "recovered"
  | "unresolved"
  | "unavailable"
  | "timeout"
  | "failed"
  | "interrupted"
  | "budget-stopped";
type Usage =
  | { input: number; generated: number; total: number }
  | { unknown: true };
type AttemptOutcome = {
  state: RecoveryState;
  candidates?: Candidate[];
  usage?: Usage;
  recoveredPage?: PageTranscript;
};
export type Attempt = { id: string; startedAt: number; providerDurationMs?: number };
const leaseDuration = 180_000;

export function attemptId(provider: Provider, target: Target) {
  return `${provider}-${target.file.id}-${target.page}`;
}

export async function beginRecovery(
  uid: string,
  caseId: string,
  runId: string,
) {
  if (!isRecordId(runId)) throw new CaseUnavailableError();
  const record = caseRef(caseId);
  const run = record.collection("runs").doc(runId);
  const { db } = getFirebaseServices();
  const leaseId = randomUUID();
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const [owner, status] = await tx.getAll(record, run);
    const revisionId = status.get("revisionId");
    if (
      owner.get("ownerUid") !== uid ||
      owner.get("status") !== "submitted" ||
      owner.get("currentRunId") !== runId ||
      owner.get("currentRevisionId") !== revisionId ||
      status.get("caseId") !== caseId ||
      !isRecordId(revisionId)
    )
      throw new CaseUnavailableError();
    const revision = await tx.get(
      record.collection("revisions").doc(revisionId),
    );
    if (revision.get("caseId") !== caseId) throw new CaseUnavailableError();
    const current = status.get("recoveryLease");
    if (status.get("stage") === "evidence-ready")
      return { kind: "complete" as const };
    if (current?.expires > now) return { kind: "active" as const };
    const attempts = await tx.get(run.collection("attempts"));
    for (const attempt of attempts.docs) {
      if (attempt.get("state") === "running")
        tx.update(attempt.ref, {
          state: "interrupted",
          endedAt: now,
          durationMs: now - attempt.get("startedAt"),
          ...(attempt.get("provider") === "gemini"
            ? { usage: { unknown: true } }
            : {}),
        });
    }
    const completed = new Map(
      attempts.docs.map((attempt) => [attempt.id, attempt.data()]),
    );
    tx.update(run, {
      recoveryLease: { id: leaseId, expires: now + leaseDuration },
      stage: "recovering",
      ...(!status.get("recoveryStartedAt") ? { recoveryStartedAt: FieldValue.serverTimestamp() } : {}),
    });
    return {
      kind: "claimed" as const,
      uid,
      record,
      run,
      revisionId,
      revision: revision.data() as IntakeRevision,
      completed,
      leaseId,
      began: now,
    };
  });
}

export async function recordRecoverySkips(active: ActiveRecovery, events: Omit<RunEvent, "at">[]) {
  if (!events.length) return;
  await getFirebaseServices().db.runTransaction(async (tx) => {
    await assertActive(tx, active);
    const refs = events.map(({ id }) => active.run.collection("events").doc(id));
    const existing = await tx.getAll(...refs);
    events.forEach((event, index) => {
      if (!existing[index].exists)
        tx.create(refs[index], { ...event, at: FieldValue.serverTimestamp(), revisionId: active.revisionId });
    });
  });
}

export type ActiveRecovery = Extract<
  Awaited<ReturnType<typeof beginRecovery>>,
  { kind: "claimed" }
>;

async function assertActive(tx: Transaction, active: ActiveRecovery) {
  const [record, run] = await tx.getAll(active.record, active.run);
  if (
    record.get("ownerUid") !== active.uid ||
    record.get("currentRevisionId") !== active.revisionId ||
    record.get("currentRunId") !== active.run.id ||
    run.get("revisionId") !== active.revisionId ||
    run.get("recoveryLease")?.id !== active.leaseId ||
    run.get("recoveryLease")?.expires <= Date.now()
  )
    throw new IntakeError("The processing request is no longer current.", 409);
  return run;
}

async function boundFile(
  tx: Transaction,
  active: ActiveRecovery,
  target: Target,
) {
  const file = active.revision.files.find(
    (file) =>
      file.id === target.file.id && file.generation === target.file.generation,
  );
  if (!file?.pages.some((entry) => entry.page === target.page))
    throw new CaseUnavailableError();
  const ref = active.record.collection("files").doc(file.id);
  const [record, page] = await tx.getAll(
    ref,
    ref.collection("pages").doc(String(target.page)),
  );
  if (
    record.get("caseId") !== active.record.id ||
    record.get("objectPath") !== ref.path ||
    record.get("state") !== "ready" ||
    record.get("generation") !== file.generation ||
    record.get("contentType") !== file.contentType ||
    record.get("bytes") !== file.bytes ||
    page.get("page") !== target.page
  )
    throw new CaseUnavailableError();
  return { path: ref.path, transcript: page.data() as PageTranscript };
}

export async function scopedPage(active: ActiveRecovery, target: Target) {
  return getFirebaseServices().db.runTransaction(
    async (tx) => {
      await assertActive(tx, active);
      return boundFile(tx, active, target);
    },
    { readOnly: true },
  );
}

export async function claimAttempt(
  active: ActiveRecovery,
  provider: Provider,
  target: Target,
  reason: string,
  inputTokens?: number,
) {
  const { db } = getFirebaseServices();
  const ref = active.run
    .collection("attempts")
    .doc(attemptId(provider, target));
  const startedAt = Date.now();
  return db.runTransaction(async (tx) => {
    const run = await assertActive(tx, active);
    await boundFile(tx, active, target);
    if ((await tx.get(ref)).exists) return undefined;
    if (provider === "gemini" || provider === "gemini-count") {
      const budget = run.get("geminiBudget") ?? {
        counts: 0,
        attempts: 0,
        input: 0,
        output: 0,
      };
      if (run.get("modelStopped")) return undefined;
      if (provider === "gemini-count") {
        if (budget.counts >= 2 || budget.attempts >= 2) return undefined;
        budget.counts++;
      } else {
        if (
          !inputTokens ||
          !Number.isSafeInteger(inputTokens) ||
          inputTokens > 2500 ||
          budget.attempts >= 2 ||
          budget.input + inputTokens > 5000 ||
          budget.output + 500 > 1000
        )
          return undefined;
        budget.attempts++;
        budget.input += inputTokens;
        budget.output += 500;
      }
      tx.update(active.run, { geminiBudget: budget });
    }
    tx.create(ref, {
      provider,
      fileId: target.file.id,
      generation: target.file.generation,
      page: target.page,
      revisionId: active.revisionId,
      reason,
      state: "running",
      startedAt,
      leaseId: active.leaseId,
    });
    return { id: ref.id, startedAt };
  });
}

export async function finishAttempt(
  active: ActiveRecovery,
  attempt: Attempt,
  result: AttemptOutcome,
) {
  const { db } = getFirebaseServices();
  const ref = active.run.collection("attempts").doc(attempt.id);
  const endedAt = Date.now();
  await db.runTransaction(async (tx) => {
    await assertActive(tx, active);
    const record = await tx.get(ref);
    if (
      record.get("leaseId") !== active.leaseId ||
      record.get("state") !== "running"
    )
      return;
    tx.update(ref, {
      ...result,
      endedAt,
      durationMs: endedAt - attempt.startedAt,
      ...(attempt.providerDurationMs === undefined ? {} : { providerDurationMs: attempt.providerDurationMs }),
    });
    if (result.state === "budget-stopped")
      tx.update(active.run, { modelStopped: true });
  });
  active.completed.set(attempt.id, result);
}

export async function releaseRecovery(
  active: ActiveRecovery,
  complete: boolean,
) {
  const { db } = getFirebaseServices();
  await db.runTransaction(async (tx) => {
    await assertActive(tx, active);
    tx.update(active.run, {
      recoveryLease: null,
      stage: complete ? "evidence-ready" : "recovering",
      ...(complete ? { evidenceReadyAt: FieldValue.serverTimestamp() } : {}),
    });
  });
}

export function toPageFile(
  file: Target["file"],
  page: PageTranscript,
): IntakeFile {
  return { ...file, pages: [page] };
}
