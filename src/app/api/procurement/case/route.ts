import {
  getFirebaseServices,
  privateJson,
  withGuest,
} from "@/lib/firebase-server";
import { listProcurementCases } from "@/lib/procurement-cases";
export const runtime = "nodejs";
export function GET(request: Request) {
  return withGuest(request, async (uid) => {
    const cases = await listProcurementCases(getFirebaseServices().db, uid);
    const record = cases.find((entry) => !entry.draft);
    return privateJson({
      case: record ? { id: record.id, status: "submitted" } : null,
      cases,
    });
  });
}
