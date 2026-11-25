import {
  getFirebaseServices,
  privateJson,
  withGuest,
} from "@/lib/firebase-server";
export const runtime = "nodejs";
export function GET(request: Request) {
  return withGuest(request, async (uid) => {
    const query = getFirebaseServices()
      .db.collection("cases")
      .where("ownerUid", "==", uid)
      .where("status", "==", "submitted")
      .limit(1);
    const [record] = (await query.get()).docs;
    return privateJson({
      case: record ? { id: record.id, status: "submitted" } : null,
    });
  });
}
