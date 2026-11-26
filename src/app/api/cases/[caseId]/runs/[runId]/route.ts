import { loadIntakeRun } from "@/lib/intake-revision";
import {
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
    return privateJson(await loadIntakeRun(uid, params.caseId, params.runId));
  });
}
