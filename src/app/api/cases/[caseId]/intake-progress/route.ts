import { verifyGuest, privateJson, getFirebaseServices, CaseUnavailableError } from "@/lib/firebase-server";
import { caseRef, intakeError, IntakeError, isObject, readObject } from "@/lib/intake-server";
import { draftEventLimit, draftStages, type DraftEvent, type DraftStage, type DraftUpdate } from "@/lib/draft-intake";
import { fields, maxPages } from "@/lib/intake-model";

export const runtime = "nodejs";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const pageStages = new Set(["pdf", "ocr", "text", "unreadable"]);
const fieldCount = Object.keys(fields).length;

function parseUpdate(entry: unknown): DraftUpdate {
  if (!isObject(entry)) throw new IntakeError("Invalid intake progress.");
  const { id, job, stage, page, fields: count } = entry;
  if (typeof id !== "string" || !uuid.test(id) || typeof job !== "string" || !uuid.test(job) ||
      !draftStages.includes(stage as DraftStage) ||
      (pageStages.has(stage as string) && (typeof page !== "number" || !Number.isInteger(page) || page < 1 || page > maxPages)) ||
      (stage === "ready" && (typeof count !== "number" || !Number.isInteger(count) || count < 0 || count > fieldCount)))
    throw new IntakeError("Invalid intake progress.");
  return { id, job, stage: stage as DraftStage,
    ...(pageStages.has(stage as string) ? { page: page as number } : {}),
    ...(stage === "ready" ? { fields: count as number } : {}),
  };
}

export async function POST(request: Request, context: { params: Promise<{ caseId: string }> }) {
  try {
    const uid = await verifyGuest(request);
    const ref = caseRef((await context.params).caseId);
    const { events } = await readObject(request);
    if (!Array.isArray(events) || events.length < 1 || events.length > draftEventLimit)
      throw new IntakeError("Invalid intake progress.");
    const updates = events.map(parseUpdate);
    const { db } = getFirebaseServices();
    const recorded = await db.runTransaction(async (tx) => {
      const record = await tx.get(ref);
      if (record.get("ownerUid") !== uid) throw new CaseUnavailableError();
      if (record.get("status") !== "draft") return false;
      const previous: DraftEvent[] = record.get("intakeEvents") ?? [];
      const seen = new Set(previous.map(({ id }) => id));
      const at = Date.now();
      const next: DraftEvent[] = [];
      for (const event of updates) {
        if (seen.has(event.id)) continue;
        seen.add(event.id);
        next.push({ ...event, at });
      }
      if (next.length) tx.update(ref, { intakeEvents: [...previous, ...next].slice(-draftEventLimit) });
      return true;
    });
    return privateJson({ recorded });
  } catch (error) {
    return intakeError(error);
  }
}
