import { FieldValue, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { isRecordId } from "./case-access";
import { rulesVersion, type Decision } from "./decision-model";
import { evaluateDecision, type DecisionCandidate } from "./decision-rules";
import { classifyEvidence } from "./evidence-fields";
import { CaseUnavailableError, getFirebaseServices } from "./firebase-server";
import type { Candidate } from "./intake-model";
import type { IntakeRevision } from "./intake-revision";
import { caseRef, IntakeError } from "./intake-server";
import { referenceVersion } from "./synthetic-references";

export const decisionPolicy = { rulesVersion, referenceVersion };

export async function finalizeIntakeDecision(uid: string, caseId: string, runId: string) {
  if (!isRecordId(runId)) throw new CaseUnavailableError();
  const record = caseRef(caseId);
  const run = record.collection("runs").doc(runId);
  return getFirebaseServices().db.runTransaction(async (tx) => {
    const [parent, current] = await tx.getAll(record, run);
    const revisionId = current.get("revisionId");
    if (parent.get("ownerUid") !== uid || parent.get("status") !== "submitted" ||
        current.get("caseId") !== caseId || !isRecordId(revisionId))
      throw new CaseUnavailableError();

    const snapshot = await tx.get(record.collection("revisions").doc(revisionId));
    if (snapshot.get("caseId") !== caseId) throw new CaseUnavailableError();
    const saved = current.get("decision") as Decision | undefined;
    if (saved) return saved;
    if (current.get("stage") !== "evidence-ready") return null;

    const pinned = current.get("decisionPolicy") ?? decisionPolicy;
    if (pinned.rulesVersion !== rulesVersion || pinned.referenceVersion !== referenceVersion)
      throw new IntakeError("This run’s decision rules are unavailable.", 503);

    const revision = snapshot.data() as IntakeRevision;
    const submittedAt = snapshot.get("submittedAt");
    const referenceDate = submittedAt?.toDate().toISOString().slice(0, 10) ?? "";
    const attempts = await tx.get(run.collection("attempts"));
    const files = new Map(revision.files.map((file) => [file.id, file]));
    const candidates: DecisionCandidate[] = [];
    const legacyPages = new Map<string, QueryDocumentSnapshot[]>();

    async function collect(candidate: Candidate, attempt?: QueryDocumentSnapshot) {
      const source = candidate.source;
      const file = files.get(source.fileId);
      const page = file?.pages.find((page) => page.page === source.page);
      if (!file || !page || file.generation !== source.generation || file.name !== source.name) return;
      if (attempt ? (
        attempt.get("revisionId") !== revisionId || attempt.get("fileId") !== file.id ||
        attempt.get("generation") !== file.generation || attempt.get("page") !== page.page ||
        attempt.get("provider") !== source.method
      ) : (!page.readable || page.method !== source.method)) return;

      let kind = candidate.documentKind;
      if (!kind) {
        const recovered = attempt?.get("recoveredPage");
        if (recovered?.page === page.page) kind = classifyEvidence(recovered.text);
      }
      if (!kind) {
        if (!legacyPages.has(file.id)) {
          const fileRef = record.collection("files").doc(file.id);
          const stored = await tx.get(fileRef);
          if (stored.get("caseId") !== caseId || stored.get("objectPath") !== fileRef.path ||
              stored.get("generation") !== file.generation || stored.get("state") !== "ready") return;
          legacyPages.set(file.id, (await tx.get(fileRef.collection("pages").orderBy("page"))).docs);
        }
        const pages = legacyPages.get(file.id)!.filter((entry) => file.pages.some((item) => item.page === entry.get("page")));
        const original = pages.find((entry) => entry.get("page") === page.page)?.get("text") ?? "";
        kind = classifyEvidence(original) ?? classifyEvidence(pages.map((entry) => entry.get("text")).join("\n"));
      }
      if (kind) candidates.push({ ...candidate, documentKind: kind, ...(attempt ? { attemptId: attempt.id } : {}) });
    }

    for (const candidate of revision.candidates) await collect(candidate);
    for (const attempt of attempts.docs) {
      if (attempt.get("state") !== "recovered" || !["document-ai", "gemini"].includes(attempt.get("provider"))) continue;
      for (const candidate of (attempt.get("candidates") ?? []) as Candidate[]) await collect(candidate, attempt);
    }

    const decision = evaluateDecision(revision, candidates, referenceDate);
    const published = parent.get("currentRevisionId") === revisionId && parent.get("currentRunId") === runId;
    const decidedAt = FieldValue.serverTimestamp();
    tx.update(run, { decision, decidedAt });
    if (published) {
      tx.update(record, { currentDecision: { revisionId, runId, status: decision.status } });
      if (decision.status !== "Approved") {
        const finding = decision.findings.find(({ id }) => id === decision.primaryFindingId)!;
        tx.create(record.collection("notices").doc(runId), {
          caseId, revisionId, runId, status: decision.status, state: "queued",
          idempotencyKey: `decision/${caseId}/${runId}`,
          reasonCode: finding.code, reason: finding.reason, action: finding.action,
          createdAt: decidedAt,
        });
      }
    }
    return decision;
  });
}
