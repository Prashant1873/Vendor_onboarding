import type { Firestore } from "firebase-admin/firestore";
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
