import { privateJson, verifyGuest } from "@/lib/firebase-server";
import { intakeError } from "@/lib/intake-server";
import { dispatchNotice } from "@/lib/notice-store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ caseId: string; runId: string }> }) {
  try {
    const uid = await verifyGuest(request);
    const { caseId, runId } = await context.params;
    return privateJson({ state: await dispatchNotice(uid, caseId, runId) });
  } catch (error) {
    return intakeError(error);
  }
}
