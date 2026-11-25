import { expect, type Page } from "@playwright/test";
import { getFirebaseServices } from "../src/lib/firebase-server";
export function services() {
  const s = getFirebaseServices();
  if (s.mode !== "local") throw Error("Fixtures require the local emulators");
  return s;
}
export async function enter(
  page: Page,
  workspace: "vendor" | "procurement" = "vendor",
) {
  const path =
    workspace === "vendor" ? "/api/vendor/draft" : "/api/procurement/case";
  const [request] = await Promise.all([
    page.waitForRequest((req) => new URL(req.url()).pathname === path),
    page.goto("/" + workspace),
  ]);
  const authorization = await request.headerValue("authorization");
  if (!authorization) throw Error("Guest request missing credentials");
  const { uid } = await services().auth.verifyIdToken(
    authorization.slice(7),
    true,
  );
  return { headers: { authorization }, uid };
}
export async function seedOwnedRecords(uid: string) {
  const { db, bucket } = services();
  const record = db.collection("cases").doc();
  const run = record.collection("runs").doc(),
    file = record.collection("files").doc();
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5WgocAAAAASUVORK5CYII=",
    "base64",
  );
  await Promise.all([
    record.set({ ownerUid: uid, status: "submitted" }),
    run.set({ caseId: record.id, stage: "received" }),
    file.set({
      caseId: record.id,
      objectPath: file.path,
      contentType: "image/png",
    }),
    bucket.file(file.path).save(bytes, { contentType: "image/png" }),
  ]);
  return {
    caseId: record.id,
    runId: run.id,
    fileId: file.id,
    objectPath: file.path,
    bytes,
  };
}
export function privateCache(headers: Record<string, string>) {
  expect(headers["cache-control"]).toContain("private");
  expect(headers["cache-control"]).toContain("no-store");
  expect(headers.vary.toLowerCase()).toContain("authorization");
}
