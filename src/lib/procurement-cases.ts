import type { Firestore } from "firebase-admin/firestore";
import { isRecordId } from "./case-access";
import type { Decision, DecisionStatus } from "./decision-model";
import type { IntakeRevision } from "./intake-revision";
import { eventTime } from "./run-events";
import { activeDraftEvent, draftActivity, type DraftEvent } from "./draft-intake";

export type ProcurementCase = {
  id: string;
  supplier?: string;
  decision?: DecisionStatus;
  reason?: string;
  revisionId?: string;
  stage?: string;
  lastRunAt?: number;
  draft?: { activity: string; active: boolean };
};

export function listProcurementCases(db: Firestore, uid: string) {
  const query = db.collection("cases").where("ownerUid", "==", uid);
  return db.runTransaction(async (tx) => {
    const records = await tx.get(query);
    const visible = records.docs.filter((record) => ["draft", "submitted"].includes(record.get("status")));
    const cases = await Promise.all(visible.map(async (record): Promise<ProcurementCase> => {
      if (record.get("status") === "draft") {
        const events: DraftEvent[] = record.get("intakeEvents") ?? [];
        const active = activeDraftEvent(events);
        return { id: record.id, draft: { activity: draftActivity(events, active), active: Boolean(active) },
          lastRunAt: events.at(-1)?.at ?? eventTime(record.get("createdAt")) };
      }
      const runId = record.get("currentRunId");
      const revisionId = record.get("currentRevisionId");
      if (!isRecordId(runId) || !isRecordId(revisionId)) return { id: record.id };
      const runRef = record.ref.collection("runs");
      const revisionRef = record.ref.collection("revisions");
      const publishedId = record.get("currentDecision.runId");
      const publishedRevisionId = record.get("currentDecision.revisionId");
      const current = runRef.doc(runId);
      const currentRevision = revisionRef.doc(revisionId);
      const distinctDecision = isRecordId(publishedId) && publishedId !== runId && isRecordId(publishedRevisionId);
      const [run, revision, priorRun, priorRevision] = await tx.getAll(current, currentRevision,
        ...(distinctDecision ? [runRef.doc(publishedId), revisionRef.doc(publishedRevisionId)] : []));
      if (run.get("caseId") !== record.id || run.get("revisionId") !== revisionId || revision.get("caseId") !== record.id)
        return { id: record.id };
      const published = priorRun ?? run;
      const decision = published.id === publishedId && published.get("caseId") === record.id &&
        published.get("revisionId") === publishedRevisionId ? published.get("decision") as Decision | undefined : undefined;
      const evidenceRevision = decision && priorRevision?.get("caseId") === record.id ? priorRevision : revision;
      const { values } = evidenceRevision.data() as IntakeRevision;
      return {
        id: record.id, supplier: values?.legalName ?? values?.tradeName, decision: decision?.status,
        reason: decision?.findings.find(({ id }) => id === decision.primaryFindingId)?.reason,
        revisionId: decision ? publishedRevisionId : revisionId,
        stage: run.get("decision") ? undefined : run.get("stage"),
        lastRunAt: eventTime(run.get("createdAt")),
      };
    }));
    return cases.sort((first, second) => (second.lastRunAt ?? 0) - (first.lastRunAt ?? 0) || first.id.localeCompare(second.id));
  }, { readOnly: true });
}
