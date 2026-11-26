import { privateJson, verifyGuest } from "@/lib/firebase-server";
import { intakeError } from "@/lib/intake-server";
import { processIntakeRun } from "@/lib/intake-recovery";
import { finalizeIntakeDecision } from "@/lib/decision-store";
import { dispatchNotice } from "@/lib/notice-store";
import type { DecisionStatus } from "@/lib/decision-model";

export const runtime = "nodejs";

async function sendFollowUp(status: DecisionStatus, uid: string, caseId: string, runId: string) {
  if (status !== "Approved")
    await dispatchNotice(uid, caseId, runId).catch(() => console.error("Notice dispatch could not complete"));
}

export async function POST(
  request: Request,
  context: { params: Promise<{ caseId: string; runId: string }> },
) {
  try {
    const uid = await verifyGuest(request);
    const { caseId, runId } = await context.params;
    // Evidence-ready runs can finish in history without starting more recovery.
    const saved = await finalizeIntakeDecision(uid, caseId, runId);
    if (saved) {
      await sendFollowUp(saved.status, uid, caseId, runId);
      return privateJson({ result: "complete" });
    }
    const result = await processIntakeRun(uid, caseId, runId);
    if (result === "complete") {
      const decision = await finalizeIntakeDecision(uid, caseId, runId);
      if (decision) await sendFollowUp(decision.status, uid, caseId, runId);
    }
    return privateJson({ result }, result === "active" ? 202 : 200);
  } catch (error) {
    return intakeError(error);
  }
}
