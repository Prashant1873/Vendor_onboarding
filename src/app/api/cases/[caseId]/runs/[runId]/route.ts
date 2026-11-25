import { requireOwnedRun } from "@/lib/case-access";
import {
  getFirebaseServices,
  privateJson,
  withGuest,
} from "@/lib/firebase-server";
export const runtime = "nodejs";
export function GET(
  request: Request,
  context: { params: Promise<{ caseId: string; runId: string }> },
) {
  return withGuest(request, async (uid) => {
    const params = await context.params;
    const record = await requireOwnedRun(
      getFirebaseServices().db,
      uid,
      params.caseId,
      params.runId,
    );
    return privateJson({ run: record });
  });
}
