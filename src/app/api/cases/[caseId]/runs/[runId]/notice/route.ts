import { privateJson, verifyGuest } from "@/lib/firebase-server";
import { intakeError, IntakeError, parseContactEmail, readObject } from "@/lib/intake-server";
import { dispatchNotice, requestDecisionEmail } from "@/lib/notice-store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ caseId: string; runId: string }> }) {
  try {
    const uid = await verifyGuest(request);
    const { caseId, runId } = await context.params;
    if (request.body) {
      const { contactEmail } = await readObject(request);
      const email = parseContactEmail(contactEmail);
      if (!email) throw new IntakeError("Enter an email address for this decision.");
      await requestDecisionEmail(uid, caseId, runId, email);
    }
    return privateJson({ state: await dispatchNotice(uid, caseId, runId) });
  } catch (error) {
    return intakeError(error);
  }
}
