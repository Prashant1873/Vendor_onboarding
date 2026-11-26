import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { isRecordId, requireOwnedRun } from "./case-access";
import type { Decision } from "./decision-model";
import { decisionPolicy } from "./decision-store";
import { classifyEvidence, deriveReview } from "./evidence-fields";
import { CaseUnavailableError, getFirebaseServices } from "./firebase-server";
import {
  caseRef,
  IntakeError,
  isObject,
  ownDraft,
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
  pages: Pick<IntakeFile["pages"][number], "page" | "method" | "readable">[];
};
export type IntakeRevision = {
  caseId: string;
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
    .update(JSON.stringify([version, Object.entries(edits).sort(), choices, ...(correctionId ? [correctionId] : [])]))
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
    const review = deriveReview(current, edits, version);
    const now = FieldValue.serverTimestamp();
    const snapshot: IntakeRevision = {
      caseId,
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
          pages: pages.map(({ page, method, readable }) => ({ page, method, readable })),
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

export async function loadIntakeRun(
  uid: string,
  caseId: string,
  runId: string,
) {
  const { db } = getFirebaseServices();
  const run = await requireOwnedRun(db, uid, caseId, runId);
  if (!run.revisionId) return { run };
  const ref = caseRef(caseId);
  const runRef = ref.collection("runs").doc(run.id);
  const revision = await ref.collection("revisions").doc(run.revisionId).get();
  if (revision.get("caseId") !== caseId) throw new CaseUnavailableError();
  const record = revision.data() as IntakeRevision;
  const [storedRun, attempts, notice] = await Promise.all([
    runRef.get(),
    runRef.collection("attempts").orderBy("startedAt").get(),
    ref.collection("notices").doc(run.id).get(),
  ]);
  const decision = storedRun.get("decision") as Decision | undefined;
  return {
    run: { ...run, stage: storedRun.get("stage") as string },
    ...(decision ? { decision } : {}),
    ...(notice.get("caseId") === caseId && notice.get("revisionId") === run.revisionId && notice.get("runId") === run.id
      ? { notice: { reason: notice.get("reason"), action: notice.get("action") } } : {}),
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
        startedAt,
        endedAt,
        candidates,
        usage,
      };
    }),
  };
}
