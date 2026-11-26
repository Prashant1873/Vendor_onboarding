import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import { isRecordId } from "./case-access";
import { deriveReview } from "./evidence-fields";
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

export function caseRef(caseId: string) {
  if (!isRecordId(caseId)) throw new CaseUnavailableError();
  return getFirebaseServices().db.collection("cases").doc(caseId);
}

export async function ownDraft(
  tx: Transaction,
  ref: DocumentReference,
  uid: string,
) {
  const snapshot = await tx.get(ref);
  if (snapshot.get("ownerUid") !== uid) throw new CaseUnavailableError();
  if (snapshot.get("status") !== "draft")
    throw new IntakeError("This application is already submitted.", 409);
  return snapshot;
}

export async function readyFiles(tx: Transaction, ref: DocumentReference) {
  const records = await tx.get(
    ref.collection("files").where("state", "==", "ready"),
  );
  return Promise.all(
    records.docs.map(async (record): Promise<IntakeFile> => {
      const pages = await tx.get(
        record.ref.collection("pages").orderBy("page"),
      );
      return {
        id: record.id,
        name: record.get("name"),
        contentType: record.get("contentType"),
        bytes: record.get("bytes"),
        generation: record.get("generation"),
        pages: pages.docs.map((page) => page.data() as PageTranscript),
      };
    }),
  );
}

export function readReview(ref: DocumentReference, uid: string) {
  return getFirebaseServices().db.runTransaction(
    async (tx) => {
      const draft = await ownDraft(tx, ref, uid);
      return deriveReview(
        await readyFiles(tx, ref),
        draft.get("intakeEdits") ?? {},
        draft.get("intakeVersion") ?? 0,
      );
    },
    { readOnly: true },
  );
}

export async function saveReview(
  ref: DocumentReference,
  uid: string,
  input: Record<string, unknown>,
) {
  const edits = parseValues(input.edits);
  await getFirebaseServices().db.runTransaction(async (tx) => {
    const draft = await ownDraft(tx, ref, uid);
    const version = draft.get("intakeVersion") ?? 0;
    if (input.version !== version)
      throw new IntakeError(
        "The draft changed in another tab. Reload the latest version and review your edits.",
        409,
      );
    tx.update(ref, { intakeEdits: edits, intakeVersion: version + 1 });
  });
  return readReview(ref, uid);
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
) {
  const { name, contentType, bytes } = input;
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
    await ownDraft(tx, ref, uid);
    const records = await tx.get(ref.collection("files"));
    const pending = records.docs.filter(
      (record) => record.get("state") === "pending",
    );
    const expired = pending.filter(
      (record) => record.get("expires") <= Date.now(),
    );
    if (records.size - expired.length >= maxFiles)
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
  await ownDraft(tx, ref, uid);
  const ticket = await tx.get(file);
  if (
    !ticket.exists ||
    ticket.get("caseId") !== ref.id ||
    ticket.get("objectPath") !== file.path ||
    !["pending", "ready"].includes(ticket.get("state"))
  ) {
    throw new CaseUnavailableError();
  }
  if (
    ticket.get("state") === "pending" &&
    ticket.get("expires") <= Date.now()
  ) {
    throw new IntakeError("The upload ticket expired. Retry this file.", 410);
  }
  return ticket;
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
  const ticket = await ownedTicket(ref, uid, id);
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
    const current = await requireTicket(tx, ref, uid, id);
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
    return {
      page: index + 1,
      text,
      readable: entry.readable && Boolean(text),
      method: entry.method,
    };
  });
}

export async function finalizeUpload(
  ref: DocumentReference,
  uid: string,
  input: Record<string, unknown>,
) {
  const ticket = await ownedTicket(ref, uid, input.id);
  if (ticket.get("state") === "ready") return readReview(ref, uid);
  const pages = parsePages(input.pages, ticket.get("contentType"));
  const { bucket, db } = getFirebaseServices();
  let generation: string;
  try {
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
    const [header] = await bucket
      .file(ticket.ref.path, { generation })
      .download({ start: 0, end: 11, validation: false });
    if (!matchesMime(header, ticket.get("contentType")))
      throw new IntakeError("The stored file type could not be verified.");
  } catch (error) {
    if (isObject(error) && Number(error.code) === 404)
      throw new IntakeError("Upload this file before continuing.", 409);
    throw error;
  }
  await db.runTransaction(async (tx) => {
    const draft = await ownDraft(tx, ref, uid);
    const fresh = await tx.get(ticket.ref);
    if (!fresh.exists) throw new CaseUnavailableError();
    if (fresh.get("state") === "ready") return;
    if (fresh.get("expires") <= Date.now())
      throw new IntakeError("The upload ticket expired. Retry this file.", 410);
    const totalPages = (draft.get("intakePages") ?? 0) + pages.length;
    if (totalPages > maxPages)
      throw new IntakeError(
        `An application can contain up to ${maxPages} evidence pages.`,
        409,
      );
    for (const page of pages)
      tx.create(ticket.ref.collection("pages").doc(String(page.page)), page);
    tx.update(ticket.ref, { generation, state: "ready" });
    tx.update(ref, {
      intakePages: totalPages,
      intakeVersion: (draft.get("intakeVersion") ?? 0) + 1,
    });
  });
  return readReview(ref, uid);
}
