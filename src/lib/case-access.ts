import type { Firestore } from "firebase-admin/firestore";
import type { Decision, DecisionStatus } from "./decision-model";
import type { IntakeRevision } from "./intake-revision";
import { fields, type IntakeField } from "./intake-model";
import { CaseUnavailableError } from "./firebase-server";
export { CaseUnavailableError };
export function isRecordId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9]{20}$/.test(id);
}
function checkId(id: string) {
  if (!isRecordId(id)) throw new CaseUnavailableError();
}
export async function requireOwnedCase(
  db: Firestore,
  uid: string,
  caseId: string,
) {
  checkId(caseId);
  const record = await db.collection("cases").doc(caseId).get();
  const status = record.get("status");
  if (
    record.get("ownerUid") !== uid ||
    !["draft", "submitted"].includes(status)
  )
    throw new CaseUnavailableError();
  const runId = record.get("currentRunId");
  return { id: record.id, status: status as "draft" | "submitted", ...(isRecordId(runId) ? { runId } : {}) };
}

export type CorrectionTarget = { fileId: string } | { field: IntakeField };

export type CaseHistory = {
  id: string;
  status: "draft" | "submitted";
  runId?: string;
  revisionId?: string;
  correctionId?: string;
  currentDecision?: {
    runId: string; revisionId: string; status: DecisionStatus; reason?: string; action?: string;
    correctionTarget?: CorrectionTarget;
  };
  history?: { runId: string; revisionId: string; status?: DecisionStatus }[];
};

export async function loadCaseHistory(db: Firestore, uid: string, caseId: string): Promise<CaseHistory> {
  const summary = await requireOwnedCase(db, uid, caseId);
  if (summary.status === "draft") return summary;
  const ref = db.collection("cases").doc(caseId);
  return db.runTransaction(async (tx) => {
    const record = await tx.get(ref);
    if (record.get("ownerUid") !== uid || record.get("status") !== "submitted")
      throw new CaseUnavailableError();
    const runId = record.get("currentRunId");
    const revisionId = record.get("currentRevisionId");
    if (!isRecordId(runId) || !isRecordId(revisionId)) return summary;
    const publishedRun = record.get("currentDecision.runId");
    const publishedRevision = record.get("currentDecision.revisionId");
    const [runs, revisions] = await Promise.all([
      tx.get(ref.collection("runs").orderBy("createdAt", "desc")),
      tx.get(ref.collection("revisions")),
    ]);
    const revisionIds = new Set(revisions.docs.filter((revision) => revision.get("caseId") === caseId).map((revision) => revision.id));
    const scopedRuns = runs.docs.filter((run) => run.get("caseId") === caseId && revisionIds.has(run.get("revisionId")));
    const history = scopedRuns.map((run) => ({
      runId: run.id, revisionId: run.get("revisionId") as string,
      status: (run.get("decision") as Decision | undefined)?.status,
    }));
    const published = scopedRuns.find((run) => run.id === publishedRun && run.get("revisionId") === publishedRevision);
    const decision = published?.get("decision") as Decision | undefined;
    const notice = published && decision && decision.status !== "Approved"
      ? await tx.get(ref.collection("notices").doc(published.id)) : undefined;
    const primary = decision?.findings.find(({ id }) => id === decision.primaryFindingId);
    const savedNotice = notice?.get("caseId") === caseId && notice?.get("runId") === publishedRun && notice?.get("revisionId") === publishedRevision
      ? notice : undefined;
    let correctionTarget: CorrectionTarget | undefined;
    if (primary && savedNotice?.get("action")) {
      const revision = revisions.docs.find(({ id }) => id === publishedRevision);
      const files = (revision?.get("files") ?? []) as IntakeRevision["files"];
      const source = primary.sources.find((source) => source.kind === "document" &&
        files.some(({ id, generation }) => id === source.fileId && generation === source.generation));
      const submitted = primary.sources.find((source) => source.kind === "submitted");
      const codeField = primary.code.split("-")[0];
      const field = submitted?.field ?? (Object.hasOwn(fields, codeField) ? codeField as IntakeField : undefined);
      const replace = primary.result === "unreadable" || primary.code.startsWith("bank-") || !field;
      if (replace && source?.kind === "document") correctionTarget = { fileId: source.fileId };
      else if (field) correctionTarget = { field };
    }
    const correctionId = record.get("correction.runId") === runId && record.get("correction.revisionId") === revisionId
      ? record.get("correction.id") as string | undefined : undefined;
    return {
      ...summary, runId, revisionId, history, correctionId,
      ...(decision ? { currentDecision: { runId: publishedRun, revisionId: publishedRevision,
        status: decision.status, reason: savedNotice?.get("reason") ?? primary?.reason, action: savedNotice?.get("action"),
        correctionTarget } } : {}),
    };
  }, { readOnly: true });
}
export async function requireOwnedRun(
  db: Firestore,
  uid: string,
  caseId: string,
  runId: string,
) {
  checkId(runId);
  await requireOwnedCase(db, uid, caseId);
  const record = await db.doc("cases/" + caseId + "/runs/" + runId).get();
  const stage = record.get("stage");
  if (
    !record.exists ||
    record.get("caseId") !== caseId ||
    typeof stage !== "string"
  )
    throw new CaseUnavailableError();
  const revisionId = record.get("revisionId");
  if (revisionId !== undefined && !isRecordId(revisionId)) throw new CaseUnavailableError();
  return { id: record.id, caseId, stage, ...(isRecordId(revisionId) ? { revisionId } : {}) };
}
export async function requireOwnedFile(
  db: Firestore,
  uid: string,
  caseId: string,
  fileId: string,
) {
  checkId(fileId);
  await requireOwnedCase(db, uid, caseId);
  const path = "cases/" + caseId + "/files/" + fileId;
  const record = await db.doc(path).get();
  const contentType = record.get("contentType");
  const state = record.get("state");
  const generation = record.get("generation");
  const extensions: Record<string, string> = {
    "application/pdf": "pdf",
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
  };
  if (
    !record.exists ||
    record.get("caseId") !== caseId ||
    record.get("objectPath") !== path ||
    (state !== undefined && (state !== "ready" || typeof generation !== "string" || !/^\d+$/.test(generation))) ||
    typeof contentType !== "string" ||
    !Object.hasOwn(extensions, contentType)
  )
    throw new CaseUnavailableError();
  return {
    objectPath: path,
    contentType,
    filename: fileId + "." + extensions[contentType],
    ...(state === "ready" ? { generation: generation as string } : {}),
  };
}

export async function requireRevisionFile(db: Firestore, uid: string, caseId: string, fileId: string, params: URLSearchParams) {
  const runId = params.get("run");
  const revisionId = params.get("revision");
  const generation = params.get("generation");
  const page = params.get("page");
  if (!isRecordId(runId) || !isRecordId(revisionId) || !generation || !/^\d+$/.test(generation) || !page || !/^[1-9]\d*$/.test(page))
    throw new CaseUnavailableError();
  const run = await requireOwnedRun(db, uid, caseId, runId);
  if (run.revisionId !== revisionId) throw new CaseUnavailableError();
  const revision = await db.collection("cases").doc(caseId).collection("revisions").doc(revisionId).get();
  const data = revision.data() as IntakeRevision | undefined;
  if (data?.caseId !== caseId || !Array.isArray(data.files)) throw new CaseUnavailableError();
  const selected = data.files.find((file) => file.id === fileId && file.generation === generation &&
    file.pages.some((entry) => entry.page === Number(page)));
  if (!selected) throw new CaseUnavailableError();
  const file = await requireOwnedFile(db, uid, caseId, fileId);
  if (file.generation !== selected.generation || file.contentType !== selected.contentType)
    throw new CaseUnavailableError();
  return { ...file, preview: true };
}
