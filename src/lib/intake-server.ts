import type { DocumentReference, DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { createHash, randomUUID } from "node:crypto";
import { isRecordId } from "./case-access";
import { deriveReview } from "./evidence-fields";
import type { IntakeRevision } from "./intake-revision";
import { browserTiming, parseBrowserTiming } from "./run-events";
import { validNoticeEmail } from "./notice-email";
import {
  CaseUnavailableError,
  getFirebaseServices,
  privateError,
  privateJson,
} from "./firebase-server";
import {
  fields,
  isEvidenceType,
  maxFileBytes,
  maxFiles,
  maxPages,
  maxPageText,
  normalizeField,
  type EvidenceType,
  type IntakeField,
  type IntakeFile,
  type IntakeValues,
  type PageTranscript,
} from "./intake-model";

type PerformanceStage =
  | "storage-validation" | "review-read" | "review-parse" | "decision-transaction"
  | "recovery-claim" | "recovery-eligibility" | "recovery-evidence"
  | "document-ai-call" | "gemini-count-call" | "gemini-call";

export function traceIntakePerformance(
  caseId: string,
  stage: PerformanceStage,
  startedAt: number,
  started: number,
  counts: {
    documents?: number;
    objects?: number;
    pages?: number;
    active?: number;
    queued?: number;
    hits?: number;
    misses?: number;
  } = {},
  runId?: string,
  result: "ok" | "failed" | "timeout" = "ok",
) {
  if (process.env.PS2_PERF_TRACE !== "1") return;
  const opaque = (id: string) => createHash("sha256").update(id).digest("hex").slice(0, 16);
  console.info("PS2_PERF_SPAN " + JSON.stringify({
    caseKey: opaque(caseId), ...(runId ? { runKey: opaque(runId) } : {}),
    stage, ...browserTiming(startedAt, started), result, ...counts,
  }));
}

export class IntakeError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export function intakeError(error: unknown) {
  if (error instanceof IntakeError)
    return privateJson({ error: error.message }, error.status);
  return privateError(error);
}

export async function boundedBody(request: Request, cap: number) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > cap) throw new IntakeError("The request is too large.", 413);
  if (!request.body) throw new IntakeError("The request is empty.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > cap) {
        await reader.cancel();
        throw new IntakeError("The request is too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function readObject(request: Request, limit = 16_384) {
  const bytes = await boundedBody(request, limit);
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new IntakeError("Invalid request data.");
  }
  if (!isObject(value)) throw new IntakeError("Invalid request data.");
  return value;
}

export function parseValues(input: unknown): IntakeValues {
  if (!isObject(input)) throw new IntakeError("Invalid application fields.");
  const values: IntakeValues = {};
  for (const [key, value] of Object.entries(input)) {
    if (
      !Object.hasOwn(fields, key) ||
      typeof value !== "string" ||
      value.length > 160
    )
      throw new IntakeError("Invalid application field.");
    const field = key as IntakeField;
    if (
      value &&
      field === "entityType" &&
      !["company", "proprietor"].includes(value)
    )
      throw new IntakeError("Choose a supported business type.");
    if (value && field === "gstRegistered" && !["yes", "no"].includes(value))
      throw new IntakeError("Choose a GST registration option.");
    values[field] = normalizeField(field, value);
  }
  return values;
}

export function parseContactEmail(value: unknown): string | null {
  if (typeof value !== "string") throw new IntakeError("Enter a valid email address.");
  const email = value.trim();
  if (!email) return null;
  if (!validNoticeEmail(email)) throw new IntakeError("Enter a valid email address.");
  return email;
}

export function caseRef(caseId: string) {
  if (!isRecordId(caseId)) throw new CaseUnavailableError();
  return getFirebaseServices().db.collection("cases").doc(caseId);
}

export async function ownDraft(
  tx: Transaction,
  ref: DocumentReference,
  uid: string,
  correctionId?: string,
) {
  const snapshot = await tx.get(ref);
  if (snapshot.get("ownerUid") !== uid) throw new CaseUnavailableError();
  const correction = snapshot.get("correction") as Correction | undefined;
  if (correctionId && correction?.id === correctionId &&
      snapshot.get("status") === "submitted" &&
      correction.revisionId === snapshot.get("currentRevisionId") &&
      correction.runId === snapshot.get("currentRunId"))
    return { version: correction.version, edits: correction.edits, contactEmail: correction.contactEmail, correction };
  if (!correctionId && snapshot.get("status") === "draft")
    return { version: (snapshot.get("intakeVersion") ?? 0) as number, edits: (snapshot.get("intakeEdits") ?? {}) as IntakeValues,
      contactEmail: snapshot.get("contactEmail") as string | null | undefined };
  throw new IntakeError("The application review changed. Reload the latest revision.", 409);
}

type Selection = { id: string; generation: string; pageCount: number };
type Correction = {
  id: string;
  revisionId: string;
  runId: string;
  version: number;
  edits: IntakeValues;
  contactEmail?: string | null;
  files: Selection[];
};

export async function beginCorrection(ref: DocumentReference, uid: string, runId: unknown) {
  if (!isRecordId(runId)) throw new CaseUnavailableError();
  return getFirebaseServices().db.runTransaction(async (tx) => {
    const record = await tx.get(ref);
    if (record.get("ownerUid") !== uid) throw new CaseUnavailableError();
    const revisionId = record.get("currentRevisionId");
    if (record.get("status") !== "submitted" || record.get("currentRunId") !== runId ||
        record.get("currentDecision.runId") !== runId || record.get("currentDecision.revisionId") !== revisionId ||
        !["Pending", "Rejected"].includes(record.get("currentDecision.status")) || !isRecordId(revisionId))
      throw new IntakeError("Only the current decision can be corrected.", 409);
    const [revision, run, notice] = await Promise.all([
      tx.get(ref.collection("revisions").doc(revisionId)),
      tx.get(ref.collection("runs").doc(runId)),
      tx.get(ref.collection("notices").doc(runId)),
    ]);
    if (revision.get("caseId") !== ref.id || run.get("caseId") !== ref.id || run.get("revisionId") !== revisionId ||
        notice.get("caseId") !== ref.id || notice.get("runId") !== runId || notice.get("revisionId") !== revisionId || !notice.get("action"))
      throw new CaseUnavailableError();
    const existing = record.get("correction") as Correction | undefined;
    if (existing?.revisionId === revisionId && existing.runId === runId)
      return { correctionId: existing.id };
    const snapshot = revision.data() as IntakeRevision;
    const correction: Correction = {
      id: randomUUID(), revisionId, runId, version: 0, edits: snapshot.edits,
      contactEmail: notice.get("recipient") ?? snapshot.contactEmail ?? null,
      files: snapshot.files.map(({ id, generation, pages }) => ({ id, generation, pageCount: pages.length })),
    };
    tx.update(ref, { correction });
    return { correctionId: correction.id };
  });
}

export async function readyFiles(tx: Transaction, ref: DocumentReference, selection?: Selection[]) {
  const files = ref.collection("files");
  const records: DocumentSnapshot[] = selection
    ? await Promise.all(selection.map(({ id }) => tx.get(files.doc(id))))
    : (await tx.get(files.where("state", "==", "ready"))).docs;
  return Promise.all(
    records.map(async (record, index): Promise<IntakeFile> => {
      if (selection && (record.get("generation") !== selection[index].generation || record.get("state") !== "ready" || record.get("caseId") !== ref.id))
        throw new IntakeError("A selected evidence file is unavailable.", 409);
      const pages = await tx.get(
        record.ref.collection("pages").orderBy("page"),
      );
      const uploadTiming = record.get("uploadTiming");
      return {
        id: record.id,
        name: record.get("name"),
        contentType: record.get("contentType"),
        bytes: record.get("bytes"),
        generation: record.get("generation"),
        ...(uploadTiming ? { uploadTiming } : {}),
        pages: pages.docs.map((page) => page.data() as PageTranscript),
      };
    }),
  );
}

export function readReview(ref: DocumentReference, uid: string, correctionId?: string) {
  return getFirebaseServices().db.runTransaction(
    async (tx) => {
      const readAt = Date.now();
      const readStarted = performance.now();
      const draft = await ownDraft(tx, ref, uid, correctionId);
      const files = await readyFiles(tx, ref, draft.correction?.files);
      const pages = files.reduce((sum, file) => sum + file.pages.length, 0);
      const original = draft.correction
        ? (await tx.get(ref.collection("revisions").doc(draft.correction.revisionId))).data() as IntakeRevision | undefined
        : undefined;
      if (draft.correction && original?.caseId !== ref.id) throw new CaseUnavailableError();
      traceIntakePerformance(ref.id, "review-read", readAt, readStarted, {
        documents: 1 + files.length + pages + Number(Boolean(original)), pages,
      });
      const parseAt = Date.now();
      const parseStarted = performance.now();
      const cacheStats = { hits: 0, misses: 0 };
      const parsed = deriveReview(
        files,
        draft.edits,
        draft.version,
        { uid, caseId: ref.id },
        cacheStats,
      );
      const contactEmail = draft.contactEmail === undefined ? original?.contactEmail : draft.contactEmail;
      const review = { ...parsed, ...(contactEmail ? { contactEmail } : {}) };
      traceIntakePerformance(ref.id, "review-parse", parseAt, parseStarted, { pages, ...cacheStats });
      if (!original) return review;
      return { ...review, correctionBase: {
        fileIds: original.files.map(({ id }) => id),
        edits: original.edits,
      } };
    },
    { readOnly: true },
  );
}

export async function saveReview(
  ref: DocumentReference,
  uid: string,
  input: Record<string, unknown>,
  correctionId?: string,
) {
  const edits = parseValues(input.edits);
  const contactEmail = Object.hasOwn(input, "contactEmail") ? parseContactEmail(input.contactEmail) : undefined;
  await getFirebaseServices().db.runTransaction(async (tx) => {
    const draft = await ownDraft(tx, ref, uid, correctionId);
    const version = draft.version;
    if (input.version !== version)
      throw new IntakeError(
        "The draft changed in another tab. Reload the latest version and review your edits.",
        409,
      );
    tx.update(ref, draft.correction
      ? { "correction.edits": edits, "correction.version": version + 1, ...(contactEmail === undefined ? {} : { "correction.contactEmail": contactEmail }) }
      : { intakeEdits: edits, intakeVersion: version + 1, ...(contactEmail === undefined ? {} : { contactEmail }) });
  });
  return readReview(ref, uid, correctionId);
}

const ticketLifetime = 5 * 60 * 1000;
const storageHeaders = (contentType: EvidenceType, bytes: number) => ({
  "Content-Type": contentType,
  "x-goog-if-generation-match": "0",
  "x-goog-content-length-range": `${bytes},${bytes}`,
});

export async function allocateTicket(
  ref: DocumentReference,
  uid: string,
  input: Record<string, unknown>,
  correctionId?: string,
) {
  const { name, contentType, bytes, replaces } = input;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 160 ||
    /[\x00-\x1f\x7f]/.test(name) ||
    !isEvidenceType(contentType) ||
    typeof bytes !== "number" ||
    !Number.isSafeInteger(bytes) ||
    bytes < 1 ||
    bytes > maxFileBytes
  ) {
    throw new IntakeError("Choose a PDF, PNG, JPEG or WebP file up to 10 MiB.");
  }
  const { db, bucket, mode } = getFirebaseServices();
  const file = ref.collection("files").doc();
  const expires = Date.now() + ticketLifetime;
  await db.runTransaction(async (tx) => {
    const { correction } = await ownDraft(tx, ref, uid, correctionId);
    if (replaces !== undefined && (!isRecordId(replaces) || !correction?.files.some(({ id }) => id === replaces)))
      throw new IntakeError("Choose an evidence file from the current review to replace.", 409);
    const records = await tx.get(ref.collection("files"));
    const pending = records.docs.filter(
      (record) => record.get("state") === "pending",
    );
    const expired = pending.filter(
      (record) => record.get("expires") <= Date.now(),
    );
    const active = pending.filter((record) => record.get("correctionId") === correctionId && record.get("expires") > Date.now());
    if (correction
      ? active.length >= maxFiles || (!replaces && correction.files.length + active.filter((record) => !record.get("replaces")).length >= maxFiles)
      : records.size - expired.length >= maxFiles)
      throw new IntakeError(
        `A draft can contain up to ${maxFiles} files.`,
        409,
      );
    for (const record of expired) tx.delete(record.ref);
    tx.create(file, {
      caseId: ref.id,
      objectPath: file.path,
      name: name.trim(),
      contentType,
      bytes,
      expires,
      state: "pending",
      ...(correctionId ? { correctionId } : {}),
      ...(replaces ? { replaces } : {}),
    });
  });
  if (mode === "local")
    return {
      id: file.id,
      url: `/api/cases/${ref.id}/intake?file=${file.id}`,
      headers: { "Content-Type": contentType },
      mode,
    };
  const headers = storageHeaders(contentType, bytes);
  try {
    const [url] = await bucket.file(file.path).getSignedUrl({
      version: "v4",
      action: "write",
      expires,
      contentType,
      extensionHeaders: {
        "x-goog-if-generation-match": headers["x-goog-if-generation-match"],
        "x-goog-content-length-range": headers["x-goog-content-length-range"],
      },
    });
    return { id: file.id, url, headers, mode };
  } catch (error) {
    await file.delete().catch(() => undefined);
    throw error;
  }
}

function matchesMime(bytes: Buffer, type: EvidenceType) {
  switch (type) {
    case "application/pdf":
      return bytes.subarray(0, 5).equals(Buffer.from("%PDF-"));
    case "image/png":
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case "image/jpeg":
      return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    case "image/webp":
      return (
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
      );
  }
}

function fileRef(ref: DocumentReference, id: unknown) {
  if (!isRecordId(id)) throw new CaseUnavailableError();
  return ref.collection("files").doc(id);
}

async function requireTicket(
  tx: Transaction,
  ref: DocumentReference,
  uid: string,
  id: unknown,
) {
  const file = fileRef(ref, id);
  const ticket = await tx.get(file);
  if (
    !ticket.exists ||
    ticket.get("caseId") !== ref.id ||
    ticket.get("objectPath") !== file.path ||
    !["pending", "ready"].includes(ticket.get("state"))
  ) {
    throw new CaseUnavailableError();
  }
  const draft = await ownDraft(tx, ref, uid, ticket.get("correctionId"));
  const replaces = ticket.get("replaces");
  if (draft.correction && !draft.correction.files.some(({ id }) => id === (ticket.get("state") === "ready" ? ticket.id : replaces)) &&
      (ticket.get("state") === "ready" || replaces))
    throw new IntakeError("The selected evidence changed. Reload the review.", 409);
  if (
    ticket.get("state") === "pending" &&
    ticket.get("expires") <= Date.now()
  ) {
    throw new IntakeError("The upload ticket expired. Retry this file.", 410);
  }
  return { ticket, draft };
}

function ownedTicket(ref: DocumentReference, uid: string, id: unknown) {
  return getFirebaseServices().db.runTransaction(
    (tx) => requireTicket(tx, ref, uid, id),
    { readOnly: true },
  );
}

export async function uploadLocal(
  request: Request,
  ref: DocumentReference,
  uid: string,
  id: unknown,
) {
  const { bucket, db, mode } = getFirebaseServices();
  if (mode !== "local") throw new CaseUnavailableError();
  const { ticket } = await ownedTicket(ref, uid, id);
  const size = ticket.get("bytes");
  const type = ticket.get("contentType");
  if (ticket.get("state") === "ready") return;
  if (request.headers.get("content-type") !== type)
    throw new IntakeError("The file type does not match the upload ticket.");
  const bytes = await boundedBody(request, size);
  if (bytes.length !== size || !matchesMime(bytes, type))
    throw new IntakeError(
      "The file does not match the selected evidence type.",
    );
  // The Storage emulator can accept a repeated PUT even with a generation precondition.
  const state = await db.runTransaction(async (tx) => {
    const { ticket: current } = await requireTicket(tx, ref, uid, id);
    if (current.get("state") === "ready") return "ready";
    if (current.get("localUploadActive")) return "active";
    tx.update(ticket.ref, { localUploadActive: true });
    return "claimed";
  });
  if (state === "ready") return;
  const object = bucket.file(ticket.ref.path);
  if (state === "active") {
    const [exists] = await object.exists();
    if (!exists)
      throw new IntakeError("This file is still uploading. Try again.", 409);
    return;
  }
  try {
    const [exists] = await object.exists();
    if (!exists) {
      await object.save(bytes, {
        resumable: false,
        contentType: type,
        preconditionOpts: { ifGenerationMatch: 0 },
      });
    }
  } catch (error) {
    if (!(isObject(error) && Number(error.code) === 412)) throw error;
  } finally {
    await ticket.ref.update({ localUploadActive: false });
  }
}

function parsePages(raw: unknown, type: EvidenceType): PageTranscript[] {
  if (
    !Array.isArray(raw) ||
    raw.length < 1 ||
    raw.length > maxPages ||
    (type !== "application/pdf" && raw.length !== 1)
  )
    throw new IntakeError("Invalid evidence page count.");
  return raw.map((entry, index) => {
    if (
      !isObject(entry) ||
      entry.page !== index + 1 ||
      typeof entry.text !== "string" ||
      entry.text.length > maxPageText ||
      typeof entry.readable !== "boolean" ||
      (entry.method !== "pdf-text" && entry.method !== "browser-ocr") ||
      (type !== "application/pdf" && entry.method !== "browser-ocr")
    )
      throw new IntakeError("Invalid evidence page.");
    const text = entry.text.trim();
    const timing = parseBrowserTiming(entry.timing);
    const pdfProbeTiming = type === "application/pdf" && entry.method === "browser-ocr"
      ? parseBrowserTiming(entry.pdfProbeTiming) : undefined;
    return {
      page: index + 1,
      text,
      readable: entry.readable && Boolean(text),
      method: entry.method,
      ...(timing ? { timing } : {}),
      ...(pdfProbeTiming ? { pdfProbeTiming } : {}),
    };
  });
}

export async function finalizeUpload(
  ref: DocumentReference,
  uid: string,
  input: Record<string, unknown>,
) {
  const { ticket } = await ownedTicket(ref, uid, input.id);
  const correctionId = ticket.get("correctionId") as string | undefined;
  if (ticket.get("state") === "ready") return readReview(ref, uid, correctionId);
  const pages = parsePages(input.pages, ticket.get("contentType"));
  const uploadTiming = parseBrowserTiming(input.uploadTiming);
  const { bucket, db } = getFirebaseServices();
  let generation: string;
  const storageAt = Date.now();
  const storageStarted = performance.now();
  let objects = 0;
  try {
    objects++;
    const [metadata] = await bucket.file(ticket.ref.path).getMetadata();
    generation = String(metadata.generation ?? "");
    if (
      !/^\d+$/.test(generation) ||
      Number(metadata.size) !== ticket.get("bytes") ||
      metadata.contentType !== ticket.get("contentType")
    )
      throw new IntakeError(
        "The stored file does not match the upload ticket.",
      );
    objects++;
    const [header] = await bucket
      .file(ticket.ref.path, { generation })
      .download({ start: 0, end: 11, validation: false });
    if (!matchesMime(header, ticket.get("contentType")))
      throw new IntakeError("The stored file type could not be verified.");
  } catch (error) {
    traceIntakePerformance(ref.id, "storage-validation", storageAt, storageStarted, { objects }, undefined, "failed");
    if (isObject(error) && Number(error.code) === 404)
      throw new IntakeError("Upload this file before continuing.", 409);
    throw error;
  }
  traceIntakePerformance(ref.id, "storage-validation", storageAt, storageStarted, { objects });
  await db.runTransaction(async (tx) => {
    const { ticket: fresh, draft } = await requireTicket(tx, ref, uid, ticket.id);
    if (fresh.get("state") === "ready") return;
    if (fresh.get("expires") <= Date.now())
      throw new IntakeError("The upload ticket expired. Retry this file.", 410);
    const retained = draft.correction?.files.filter(({ id }) => id !== fresh.get("replaces"));
    if (retained && retained.length >= maxFiles)
      throw new IntakeError(`A draft can contain up to ${maxFiles} files.`, 409);
    const existingPages = retained ? retained.reduce((total, file) => total + file.pageCount, 0)
      : ((await tx.get(ref)).get("intakePages") ?? 0);
    const totalPages = existingPages + pages.length;
    if (totalPages > maxPages)
      throw new IntakeError(
        `An application can contain up to ${maxPages} evidence pages.`,
        409,
      );
    for (const page of pages)
      tx.create(ticket.ref.collection("pages").doc(String(page.page)), page);
    tx.update(ticket.ref, { generation, state: "ready", ...(uploadTiming ? { uploadTiming } : {}) });
    tx.update(ref, retained ? {
      "correction.files": [...retained, { id: ticket.id, generation, pageCount: pages.length }],
      "correction.version": draft.version + 1,
    } : { intakePages: totalPages, intakeVersion: draft.version + 1 });
  });
  return readReview(ref, uid, correctionId);
}
