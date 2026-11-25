import { requireOwnedCase } from "@/lib/case-access";
import {
  getFirebaseServices,
  privateJson,
  withGuest,
} from "@/lib/firebase-server";
export const runtime = "nodejs";
export function GET(
  request: Request,
  context: { params: Promise<{ caseId: string }> },
) {
  return withGuest(request, async (uid) => {
    const params = await context.params;
    const record = await requireOwnedCase(
      getFirebaseServices().db,
      uid,
      params.caseId,
    );
    return privateJson({ case: record });
  });
}
