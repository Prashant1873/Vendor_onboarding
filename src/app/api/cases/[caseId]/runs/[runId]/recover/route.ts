import { privateJson, verifyGuest } from "@/lib/firebase-server";
import { intakeError } from "@/lib/intake-server";
import { processIntakeRun } from "@/lib/intake-recovery";
import { finalizeIntakeDecision } from "@/lib/decision-store";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ caseId: string; runId: string }> },
) {
  try {
    const uid = await verifyGuest(request);
    const { caseId, runId } = await context.params;
    // Evidence-ready runs can finish in history without starting more recovery.
    if (await finalizeIntakeDecision(uid, caseId, runId))
      return privateJson({ result: "complete" });
    const result = await processIntakeRun(uid, caseId, runId);
    if (result === "complete") await finalizeIntakeDecision(uid, caseId, runId);
    return privateJson({ result }, result === "active" ? 202 : 200);
  } catch (error) {
    return intakeError(error);
  }
}
