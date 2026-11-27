import {
  FieldValue,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import { isRecordId } from "./case-access";
import { rulesVersion, type Decision } from "./decision-model";
import {
  evaluateDecision,
  type DecisionCandidate,
  type DecisionDate,
} from "./decision-rules";
import { classifyEvidence, readEvidenceDates } from "./evidence-fields";
import { CaseUnavailableError, getFirebaseServices } from "./firebase-server";
import type {
  Candidate,
  EvidenceSource,
  IntakeFile,
  PageTranscript,
} from "./intake-model";
import type { IntakeRevision } from "./intake-revision";
import { caseRef, IntakeError, traceIntakePerformance } from "./intake-server";
import { referenceVersion } from "./synthetic-references";

export const decisionPolicy = { rulesVersion, referenceVersion };
type RevisionFile = IntakeRevision["files"][number];

export async function finalizeIntakeDecision(
  uid: string,
  caseId: string,
  runId: string,
) {
  if (!isRecordId(runId)) throw new CaseUnavailableError();
  const record = caseRef(caseId);
  const run = record.collection("runs").doc(runId);
  const commitAt = Date.now();
  const commitStarted = performance.now();
  let documentReads = 0;
  const result = await getFirebaseServices().db.runTransaction(async (tx) => {
    documentReads = 0;
    const [parent, current] = await tx.getAll(record, run);
    const revisionId = current.get("revisionId");
    if (
      parent.get("ownerUid") !== uid ||
      parent.get("status") !== "submitted" ||
      current.get("caseId") !== caseId ||
      !isRecordId(revisionId)
    )
      throw new CaseUnavailableError();

    if (current.get("stage") !== "evidence-ready") return null;
    const snapshot = await tx.get(
      record.collection("revisions").doc(revisionId),
    );
    if (snapshot.get("caseId") !== caseId) throw new CaseUnavailableError();
    const saved = current.get("decision") as Decision | undefined;
    if (saved) return saved;

    const pinned = current.get("decisionPolicy") ?? decisionPolicy;
    if (
      pinned.rulesVersion !== rulesVersion ||
      pinned.referenceVersion !== referenceVersion
    )
      throw new IntakeError("This run’s decision rules are unavailable.", 503);

    const revision = snapshot.data() as IntakeRevision;
    const submittedAt = snapshot.get("submittedAt") ?? current.get("createdAt");
    const referenceDate =
      submittedAt?.toDate().toISOString().slice(0, 10) ?? "";
    const attempts = await tx.get(run.collection("attempts"));
    documentReads = 3 + attempts.size;
    const files = new Map(revision.files.map((file) => [file.id, file]));
    const candidates: DecisionCandidate[] = [];
    const dates: DecisionDate[] = [];
    const legacyFiles = new Map<string, IntakeFile | undefined>();

    async function readLegacyFile(file: RevisionFile) {
      if (legacyFiles.has(file.id)) return legacyFiles.get(file.id);
      const fileRef = record.collection("files").doc(file.id);
      const stored = await tx.get(fileRef);
      documentReads++;
      if (
        stored.get("caseId") !== caseId ||
        stored.get("objectPath") !== fileRef.path ||
        stored.get("generation") !== file.generation ||
        stored.get("state") !== "ready"
      ) {
        legacyFiles.set(file.id, undefined);
        return undefined;
      }
      const pages = (await tx.get(fileRef.collection("pages").orderBy("page")))
        .docs;
      documentReads += pages.length;
      const legacyFile = {
        ...file,
        pages: pages
          .map((entry) => entry.data() as PageTranscript)
          .filter((page) =>
            file.pages.some(
              (pinned) =>
                pinned.page === page.page &&
                pinned.method === page.method &&
                pinned.readable === page.readable,
            ),
          ),
      };
      legacyFiles.set(file.id, legacyFile);
      return legacyFile;
    }

    function boundSource(
      source: Omit<EvidenceSource, "excerpt">,
      attempt?: QueryDocumentSnapshot,
    ) {
      const file = files.get(source.fileId);
      const page = file?.pages.find((page) => page.page === source.page);
      if (
        !file ||
        !page ||
        file.generation !== source.generation ||
        file.name !== source.name
      )
        return;
      if (
        attempt
          ? attempt.get("revisionId") !== revisionId ||
            attempt.get("fileId") !== file.id ||
            attempt.get("generation") !== file.generation ||
            attempt.get("page") !== page.page ||
            attempt.get("provider") !== source.method
          : !page.readable || page.method !== source.method
      )
        return;
      return file;
    }

    async function collect(
      candidate: Candidate,
      attempt?: QueryDocumentSnapshot,
    ) {
      const { source } = candidate;
      const file = boundSource(source, attempt);
      if (!file) return;
      let kind = candidate.documentKind;
      if (!kind) {
        const recovered = attempt?.get("recoveredPage");
        if (recovered?.page === source.page)
          kind = classifyEvidence(recovered.text);
      }
      kind ??= file.documentKind;
      if (!kind) {
        const pages =
          (await readLegacyFile(file))?.pages.filter(
            ({ readable }) => readable,
          ) ?? [];
        const original =
          pages.find((entry) => entry.page === source.page)?.text ?? "";
        kind =
          classifyEvidence(original) ??
          classifyEvidence(pages.map(({ text }) => text).join("\n"));
      }
      if (kind)
        candidates.push({
          ...candidate,
          documentKind: kind,
          ...(attempt ? { attemptId: attempt.id } : {}),
        });
    }

    for (const candidate of revision.candidates) await collect(candidate);
    if (revision.dates) {
      dates.push(...revision.dates.filter((date) => boundSource(date.source)));
    } else {
      for (const file of revision.files) {
        const legacy = await readLegacyFile(file);
        if (legacy) dates.push(...readEvidenceDates(legacy));
      }
    }
    for (const attempt of attempts.docs) {
      const state = attempt.get("state");
      const provider = attempt.get("provider");
      if (
        state === "recovered" &&
        ["document-ai", "gemini"].includes(provider)
      ) {
        for (const candidate of (attempt.get("candidates") ??
          []) as Candidate[])
          await collect(candidate, attempt);
      }
      if (
        provider === "document-ai" &&
        ["unresolved", "recovered"].includes(state)
      ) {
        const file = files.get(attempt.get("fileId"));
        const page = attempt.get("recoveredPage") as PageTranscript | undefined;
        if (!file || !page?.readable || page.method !== "document-ai") continue;
        const source = {
          fileId: file.id,
          name: file.name,
          generation: file.generation,
          page: page.page,
          method: page.method,
        };
        if (!boundSource(source, attempt)) continue;
        dates.push(
          ...readEvidenceDates(
            { ...file, pages: [page] },
            file.documentKind,
          ).map((date) => ({ ...date, attemptId: attempt.id })),
        );
      }
    }

    const validationStarted = performance.now();
    const decision = evaluateDecision(
      revision,
      candidates,
      referenceDate,
      dates,
    );
    const validationDurationMs = Math.round(performance.now() - validationStarted);
    const published =
      parent.get("currentRevisionId") === revisionId &&
      parent.get("currentRunId") === runId;
    const decidedAt = FieldValue.serverTimestamp();
    tx.update(run, { decision, decidedAt, validationDurationMs });
    if (published) {
      tx.update(record, {
        currentDecision: { revisionId, runId, status: decision.status },
      });
      if (decision.status !== "Approved") {
        const finding = decision.findings.find(
          ({ id }) => id === decision.primaryFindingId,
        )!;
        tx.create(record.collection("notices").doc(runId), {
          caseId,
          revisionId,
          runId,
          status: decision.status,
          state: "queued",
          idempotencyKey: `decision/${caseId}/${runId}`,
          reasonCode: finding.code,
          reason: finding.reason,
          action: finding.action,
          createdAt: decidedAt,
        });
      }
    }
    return decision;
  });
  if (documentReads) traceIntakePerformance(
    caseId, "decision-transaction", commitAt, commitStarted, { documents: documentReads }, runId,
  );
  return result;
}
