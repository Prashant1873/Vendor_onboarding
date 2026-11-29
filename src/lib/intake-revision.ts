import { createHash } from "node:crypto";
import { FieldValue, type DocumentSnapshot } from "firebase-admin/firestore";
import { isRecordId, requireOwnedRun } from "./case-access";
import type { Decision } from "./decision-model";
import { decisionPolicy } from "./decision-store";
import { eventTime, recoveryToolLabels, type RunEvent } from "./run-events";
import { requireNoticeLeaseFree } from "./notice-store";
import { permittedNoticeRecipient, resendTransport } from "./resend-notices";
import { classifyEvidence, deriveReview } from "./evidence-fields";
import { CaseUnavailableError, getFirebaseServices } from "./firebase-server";
import {
  caseRef,
  IntakeError,
  isObject,
  ownDraft,
  parseContactEmail,
  parseValues,
  readyFiles,
} from "./intake-server";
import {
  maxFiles,
  type Candidate,
  type DocumentKind,
  type EvidenceDate,
  type IntakeFile,
  type IntakeValues,
  type RequiredEvidence,
  type ReviewIssue,
} from "./intake-model";

type FilePointer = Omit<IntakeFile, "pages"> & {
  documentKind?: DocumentKind;
  pages: Omit<IntakeFile["pages"][number], "text">[];
};
export type IntakeRevision = {
  caseId: string;
  contactEmail?: string;
  values: IntakeValues;
  edits: IntakeValues;
  candidates: Candidate[];
  dates?: EvidenceDate[];
  issues: ReviewIssue[];
  required: RequiredEvidence[];
  files: FilePointer[];
};

export async function submitIntake(
  caseId: string,
  uid: string,
  input: Record<string, unknown>,
) {
  const { key, version, files, correctionId } = input;
  if (
    typeof key !== "string" ||
    !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(key) ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    (correctionId !== undefined && (typeof correctionId !== "string" || !/^[a-f\d-]{36}$/i.test(correctionId))) ||
    !Array.isArray(files) ||
    !files.length ||
    files.length > maxFiles
  )
    throw new IntakeError("Review your uploaded evidence before submitting.");
  const edits = parseValues(input.edits);
  const requestedEmail = Object.hasOwn(input, "contactEmail") ? parseContactEmail(input.contactEmail) : undefined;
  const choices = files
    .map((file) => {
      if (
        !isObject(file) ||
        !isRecordId(file.id) ||
        typeof file.generation !== "string" ||
        !/^\d+$/.test(file.generation)
      )
        throw new IntakeError("Invalid evidence reference.");
      return { id: file.id, generation: file.generation };
    })
    .sort((first, second) => first.id.localeCompare(second.id));
  if (new Set(choices.map(({ id }) => id)).size !== choices.length)
    throw new IntakeError("An evidence file was selected more than once.");
  const hash = createHash("sha256")
    .update(JSON.stringify([version, Object.entries(edits).sort(), choices, ...(correctionId ? [correctionId] : []),
      ...(requestedEmail === undefined ? [] : [requestedEmail])]))
    .digest("hex");
  const ref = caseRef(caseId);
  const { db } = getFirebaseServices();
  const revision = ref.collection("revisions").doc();
  const run = ref.collection("runs").doc();
  const receipt = ref.collection("submissions").doc(key);
  const workspace = db.collection("workspaces").doc(uid);
  return db.runTransaction(async (tx) => {
    const draft = await tx.get(ref);
    if (draft.get("ownerUid") !== uid) throw new CaseUnavailableError();
    const previous = await tx.get(receipt);
    if (previous.exists) {
      if (previous.get("hash") !== hash)
        throw new IntakeError(
          "This submission key is already attached to a different review.",
          409,
        );
      return {
        revisionId: previous.get("revisionId") as string,
        runId: previous.get("runId") as string,
      };
    }
    const reviewDraft = await ownDraft(tx, ref, uid, correctionId);
    if (reviewDraft.version !== version)
      throw new IntakeError(
        "The draft changed. Reload the latest version and review it before submitting.",
        409,
      );
    if (reviewDraft.correction) await requireNoticeLeaseFree(tx, draft);
    const current = (await readyFiles(tx, ref, reviewDraft.correction?.files)).sort((first, second) =>
      first.id.localeCompare(second.id),
    );
    if (
      current.length !== choices.length ||
      !current.every(
        (file, index) =>
          file.id === choices[index].id &&
          file.generation === choices[index].generation,
      )
    )
      throw new IntakeError(
        "The reviewed evidence has changed. Reload the latest draft.",
        409,
      );
    const workspaceRecord = await tx.get(workspace);
    const contactEmail = requestedEmail === undefined ? reviewDraft.contactEmail : requestedEmail;
    const review = deriveReview(current, edits, version, { uid, caseId });
    const now = FieldValue.serverTimestamp();
    const snapshot: IntakeRevision = {
      caseId,
      ...(contactEmail ? { contactEmail } : {}),
      values: review.values,
      edits: review.edits,
      candidates: review.candidates,
      dates: review.dates,
      issues: review.issues,
      required: review.required,
      files: current.map(({ pages, ...file }) => {
        const documentKind = classifyEvidence(pages.filter(({ readable }) => readable).map(({ text }) => text).join("\n"));
        return {
          ...file,
          ...(documentKind ? { documentKind } : {}),
          pages: pages.map(({ page, method, readable, timing, pdfProbeTiming }) => ({
            page, method, readable, ...(timing ? { timing } : {}), ...(pdfProbeTiming ? { pdfProbeTiming } : {}),
          })),
        };
      }),
    };
    tx.create(revision, {
      ...snapshot,
      submittedAt: now,
      reviewedDraftVersion: version,
    });
    tx.create(run, {
      caseId,
      revisionId: revision.id,
      stage: "received",
      decisionPolicy,
      createdAt: now,
    });
    tx.create(receipt, { hash, revisionId: revision.id, runId: run.id });
    tx.update(ref, {
      status: "submitted",
      contactEmail: FieldValue.delete(),
      intakeEvents: FieldValue.delete(),
      currentRevisionId: revision.id,
      currentRunId: run.id,
      updatedAt: now,
      ...(reviewDraft.correction ? { correction: FieldValue.delete() } : {}),
    });
    if (workspaceRecord.get("activeDraftId") === caseId)
      tx.update(workspace, { activeDraftId: FieldValue.delete() });
    return { revisionId: revision.id, runId: run.id };
  });
}

function projectEvents(storedRun: DocumentSnapshot, files: FilePointer[], attempts: DocumentSnapshot[], skips: DocumentSnapshot[], decision?: Decision) {
  const events: RunEvent[] = [];
  for (const file of files) {
    for (const page of file.pages) {
      const evidence = { fileId: file.id, generation: file.generation, page: page.page };
      if (page.pdfProbeTiming) events.push({ id: `probe-${file.id}-${page.page}`, label: "PDF.js text extraction",
        outcome: "OCR needed", at: page.pdfProbeTiming.startedAt, durationMs: page.pdfProbeTiming.durationMs, evidence });
      events.push({ id: `read-${file.id}-${page.page}`, label: page.method === "pdf-text" ? "PDF.js text extraction" : "Browser OCR",
        outcome: page.readable ? "readable" : "unreadable", at: page.timing?.startedAt, durationMs: page.timing?.durationMs, evidence });
    }
    if (file.uploadTiming) events.push({ id: `upload-${file.id}`, label: "Evidence upload", outcome: "uploaded",
      at: file.uploadTiming.startedAt, durationMs: file.uploadTiming.durationMs,
      evidence: { fileId: file.id, generation: file.generation, page: 1 } });
  }
  events.push({ id: "received", label: "Submission received", outcome: "saved", at: eventTime(storedRun.get("createdAt")) });
  const began = eventTime(storedRun.get("recoveryStartedAt"));
  if (began !== undefined) events.push({ id: "recovery-start", label: "Evidence processing", outcome: "started", at: began });
  for (const stored of skips) {
    if (stored.get("revisionId") !== storedRun.get("revisionId")) continue;
    const { label, outcome, reason, evidence } = stored.data()!;
    events.push({ id: stored.id, label, outcome, reason, evidence, at: eventTime(stored.get("at")) });
  }
  const attemptCounts: Record<string, number> = {};
  for (const stored of attempts) {
    const { provider, fileId, generation, page, startedAt, durationMs, state, reason, usage } = stored.data()!;
    if (stored.get("revisionId") !== storedRun.get("revisionId") || !Object.hasOwn(recoveryToolLabels, provider)) continue;
    const file = files.find((entry) => entry.id === fileId && entry.generation === generation && entry.pages.some((item) => item.page === page));
    attemptCounts[provider] = (attemptCounts[provider] ?? 0) + 1;
    events.push({ id: stored.id, label: recoveryToolLabels[provider as keyof typeof recoveryToolLabels], outcome: state,
      at: eventTime(startedAt), durationMs, reason, attempt: attemptCounts[provider],
      ...(usage ? { tokens: usage.unknown ? "unknown" : usage.total } : {}),
      ...(file ? { evidence: { fileId, generation, page } } : {}),
    });
  }
  const ready = eventTime(storedRun.get("evidenceReadyAt"));
  if (ready !== undefined || storedRun.get("stage") === "evidence-ready")
    events.push({ id: "evidence-ready", label: "Evidence ready", outcome: "completed", at: ready });
  if (decision) {
    const at = eventTime(storedRun.get("decidedAt"));
    events.push({ id: "checks", label: "Deterministic checks", outcome: "completed", at, durationMs: storedRun.get("validationDurationMs") });
    events.push({ id: "decision", label: "Decision saved", outcome: decision.status, at });
  }
  return events.sort((first, second) => (first.at ?? 0) - (second.at ?? 0));
}

export async function loadIntakeRun(
  uid: string,
  caseId: string,
  runId: string,
) {
  const { db, mode } = getFirebaseServices();
  const run = await requireOwnedRun(db, uid, caseId, runId);
  if (!run.revisionId) return { run };
  const ref = caseRef(caseId);
  const runRef = ref.collection("runs").doc(run.id);
  const revision = await ref.collection("revisions").doc(run.revisionId).get();
  if (revision.get("caseId") !== caseId) throw new CaseUnavailableError();
  const record = revision.data() as IntakeRevision;
  const [storedRun, attempts, notice, skips] = await Promise.all([
    runRef.get(),
    runRef.collection("attempts").orderBy("startedAt").get(),
    ref.collection("notices").doc(run.id).get(),
    runRef.collection("events").get(),
  ]);
  const decision = storedRun.get("decision") as Decision | undefined;
  const recipient: unknown = notice.get("recipient");
  const transport = mode === "cloud" ? resendTransport() : undefined;
  return {
    run: { ...run, stage: storedRun.get("stage") as string },
    events: projectEvents(storedRun, record.files, attempts.docs, skips.docs, decision),
    ...(decision ? { decision } : {}),
    ...(notice.get("caseId") === caseId && notice.get("revisionId") === run.revisionId && notice.get("runId") === run.id
      ? { notice: {
        reason: notice.get("reason"), action: notice.get("action"), state: notice.get("state"),
        emailRequested: typeof recipient === "string",
        canDispatch: permittedNoticeRecipient(recipient, transport) || Boolean(transport && notice.get("message")),
        nextAttemptAt: notice.get("nextAttemptAt") ?? notice.get("lease.expiresAt"),
      } } : {}),
    revision: {
      values: record.values,
      edits: record.edits,
      candidates: record.candidates,
      issues: record.issues,
      files: record.files,
      required: record.required,
    },
    attempts: attempts.docs.map((attempt) => {
      const {
        provider,
        fileId,
        page,
        reason,
        state,
        durationMs,
        providerDurationMs,
        startedAt,
        endedAt,
        candidates,
        usage,
      } = attempt.data();
      return {
        id: attempt.id,
        provider,
        fileId,
        page,
        reason,
        state,
        durationMs,
        providerDurationMs,
        startedAt,
        endedAt,
        candidates,
        usage,
      };
    }),
  };
}
