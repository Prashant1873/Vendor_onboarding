import { FieldValue } from "firebase-admin/firestore";
import {
  CaseUnavailableError,
  getFirebaseServices,
  privateJson,
  withGuest,
} from "@/lib/firebase-server";

export const runtime = "nodejs";
function draftRequest(request: Request, create: boolean) {
  return withGuest(request, async (uid) => {
    const { db } = getFirebaseServices();
    const workspace = db.collection("workspaces").doc(uid);
    const draft = await db.runTransaction(async (tx) => {
      const pointer = (await tx.get(workspace)).get("activeDraftId");
      if (pointer) {
        if (typeof pointer !== "string" || !/^[A-Za-z0-9]{20}$/.test(pointer))
          throw new CaseUnavailableError();
        const record = await tx.get(db.collection("cases").doc(pointer));
        if (record.exists && record.get("ownerUid") !== uid)
          throw new CaseUnavailableError();
        if (record.get("status") === "draft")
          return { id: record.id, status: "draft" };
      }
      if (!create) return null;
      const record = db.collection("cases").doc();
      const now = FieldValue.serverTimestamp();
      tx.create(record, {
        ownerUid: uid,
        status: "draft",
        createdAt: now,
        updatedAt: now,
      });
      tx.set(workspace, { activeDraftId: record.id }, { merge: true });
      return { id: record.id, status: "draft" };
    });
    return privateJson({ draft });
  });
}
export function GET(request: Request) {
  return draftRequest(request, false);
}
export function POST(request: Request) {
  return draftRequest(request, true);
}
