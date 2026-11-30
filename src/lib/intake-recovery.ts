import { deriveReview } from "./evidence-fields";
import { getFirebaseServices } from "./firebase-server";
import {
  fields,
  maxFileBytes,
  maxPageText,
  normalizeField,
  sameFieldValue,
  type Candidate,
  type IntakeField,
  type PageTranscript,
} from "./intake-model";
import { isObject, traceIntakePerformance } from "./intake-server";
import {
  cloudRecoveryProviders,
  RecoveryTimeout,
  type ModelInput,
  type ModelReply,
  type RecoveryProviders,
} from "./recovery-providers";
import {
  attemptId,
  beginRecovery,
  claimAttempt,
  finishAttempt,
  recordRecoverySkips,
  releaseRecovery,
  scopedPage,
  toPageFile,
  type ActiveRecovery,
  type Attempt,
  type Target,
} from "./recovery-store";
import { recoveryToolLabels, type RunEvent } from "./run-events";
import { sampleFolders } from "./sample-evidence";

const ocrReason = "Browser text reading could not resolve this evidence page.";
const modelReason =
  "An applicable field remains unresolved on this unfamiliar readable layout.";
const maxWorkTime = 80_000;

const perfScanSignature = Buffer.from("\n% ps2-perf-recovery-v1\n");
const localPerformanceProviders: RecoveryProviders = {
  async ocr({ bytes, contentType, page }) {
    if (contentType === "application/pdf" && page === 1 &&
      bytes.subarray(-perfScanSignature.length).equals(perfScanSignature)) {
      return sampleFolders[0][3].lines.join("\n");
    }
    return "";
  },
};

export function logRecoveryProviderError(
  provider: "document-ai" | "gemini-count" | "gemini",
  state: "timeout" | "failed",
  error: unknown,
) {
  const message = error instanceof Error ? error.message : "unknown";
  const rawCode = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  const code = typeof rawCode === "string" ? rawCode : undefined;
  console.error(
    JSON.stringify({
      provider,
      state,
      message,
      ...(code ? { code } : {}),
    }),
  );
}

async function measureProvider<T>(
  active: ActiveRecovery,
  attempt: Attempt,
  stage: "document-ai-call" | "gemini-count-call" | "gemini-call",
  operation: () => Promise<T>,
) {
  const at = Date.now();
  const started = performance.now();
  let result: "ok" | "failed" | "timeout" = "ok";
  try {
    return await operation();
  } catch (error) {
    result = error instanceof RecoveryTimeout ? "timeout" : "failed";
    throw error;
  } finally {
    attempt.providerDurationMs = Math.round(performance.now() - started);
    traceIntakePerformance(active.record.id, stage, at, started, { active: 1 }, active.run.id, result);
  }
}

function skip(provider: "document-ai" | "gemini-count" | "gemini", reason: string, target?: Target): Omit<RunEvent, "at"> {
  return {
    id: `skip-${target ? attemptId(provider, target) : provider}`,
    label: recoveryToolLabels[provider], outcome: "skipped", reason,
    ...(target ? { evidence: { fileId: target.file.id, generation: target.file.generation, page: target.page } } : {}),
  };
}

const allowedLabels: Record<IntakeField, RegExp> = {
  entityType: /^(entity|business|organisation|organization) type$/i,
  legalName:
    /^(legal name|company name|name of company|proprietor name|name of applicant)$/i,
  tradeName: /^(trade name|name of enterprise|establishment name)$/i,
  pan: /^(pan|permanent account number)$/i,
  cin: /^(cin|company registration number|corporate identity number)$/i,
  gstRegistered: /^gst registration status$/i,
  gstin: /^(gstin|gst registration number)$/i,
  holder:
    /^(account title|holder name|account holder(?: name)?|name on account|beneficiary name)$/i,
  accountNumber: /^(account (number|no\.?)|a\/c (number|no\.?))$/i,
  ifsc: /^ifsc( code)?$/i,
};

export function groundedCandidate(
  output: unknown,
  target: Target,
  input: ModelInput,
): Candidate | undefined {
  if (
    !isObject(output) ||
    output.action !== "candidate" ||
    typeof output.field !== "string" ||
    !input.fields.includes(output.field as IntakeField) ||
    typeof output.value !== "string" ||
    !output.value.trim() ||
    output.value.length > 160 ||
    typeof output.excerpt !== "string" ||
    output.excerpt.length > 260
  )
    return undefined;
  const field = output.field as IntakeField;
  const excerpt = output.excerpt;
  if (!input.text.split(/\r?\n/).some((line) => line.trim() === excerpt))
    return undefined;
  const match = /^([^:–]+)\s*[:–]\s*(.*)$/.exec(excerpt);
  if (
    !match ||
    !allowedLabels[field].test(match[1].trim()) ||
    !sameFieldValue(field, match[2], output.value)
  )
    return undefined;
  return {
    field,
    value: normalizeField(field, output.value),
    source: {
      fileId: target.file.id,
      name: target.file.name,
      generation: target.file.generation,
      page: target.page,
      method: "gemini",
      excerpt,
    },
  };
}

function usableUsage(reply: ModelReply, count: number) {
  const input = reply.inputTokens;
  const generated = reply.generatedTokens;
  const total = reply.totalTokens;
  if (
    input === undefined ||
    generated === undefined ||
    total === undefined ||
    ![input, generated, total].every(
      (value) => Number.isSafeInteger(value) && value >= 0,
    )
  )
    return undefined;
  return {
    input,
    generated,
    total,
    valid:
      input > 0 &&
      input <= count &&
      generated <= 500 &&
      total === input + generated &&
      total <= 3000,
  };
}

async function runOcr(
  active: ActiveRecovery,
  target: Target,
  providers: RecoveryProviders,
) {
  const claim = await claimAttempt(active, "document-ai", target, ocrReason);
  if (!claim) return;
  if (!providers.ocr) {
    await finishAttempt(active, claim, { state: "unavailable" });
    return;
  }
  try {
    const evidenceAt = Date.now();
    const evidenceStarted = performance.now();
    const { path, transcript } = await scopedPage(active, target);
    if (
      transcript.readable ||
      target.file.bytes < 1 ||
      target.file.bytes > maxFileBytes
    )
      throw Error("Evidence is ineligible for OCR");
    const storageFile = getFirebaseServices().bucket.file(path, {
      generation: target.file.generation,
    });
    const [bytes] = await storageFile.download();
    if (bytes.length !== target.file.bytes)
      throw Error("The stored evidence size changed");
    await scopedPage(active, target);
    traceIntakePerformance(active.record.id, "recovery-evidence", evidenceAt, evidenceStarted,
      { documents: 8, objects: 1, pages: 1 }, active.run.id);
    const text = (
      await measureProvider(active, claim, "document-ai-call", () => providers.ocr!({
        bytes, contentType: target.file.contentType, page: target.page,
      }))
    )
      .trim()
      .slice(0, maxPageText);
    const page: PageTranscript = {
      page: target.page,
      text,
      method: "document-ai",
      readable: (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 12,
    };
    const candidates = deriveReview(
      [toPageFile(target.file, page)],
      {},
      0,
    ).candidates;
    await finishAttempt(active, claim, {
      state: candidates.length ? "recovered" : "unresolved",
      recoveredPage: page,
      candidates,
    });
  } catch (error) {
    const state = error instanceof RecoveryTimeout ? "timeout" : "failed";
    logRecoveryProviderError("document-ai", state, error);
    await finishAttempt(active, claim, {
      state,
    });
  }
}

async function runModel(
  active: ActiveRecovery,
  target: Target,
  eligibleOcr: Target[],
  allowedFields: IntakeField[],
  providers: RecoveryProviders,
) {
  const model = providers.model;
  if (active.completed.has(attemptId("gemini", target))) return;
  if (!model) {
    await recordRecoverySkips(active, [skip("gemini", "Model recovery is unavailable in this runtime.", target)]);
    return;
  }
  const { transcript } = await scopedPage(active, target);
  if (!transcript.readable) return;
  const input: ModelInput = {
    text: transcript.text.slice(0, 4800),
    fields: allowedFields,
    eligibleOcr: eligibleOcr
      .filter((page) => !active.completed.has(attemptId("document-ai", page)))
      .map((page) => ({ fileId: page.file.id, page: page.page })),
  };
  const countAttempt = await claimAttempt(
    active,
    "gemini-count",
    target,
    modelReason,
  );
  if (!countAttempt) {
    if (!active.completed.has(attemptId("gemini-count", target)))
      await recordRecoverySkips(active, [skip("gemini-count", "The model budget has no remaining token count attempts.", target)]);
    return;
  }
  let count: number;
  try {
    count = await measureProvider(active, countAttempt, "gemini-count-call", () => model.count(input));
    const countValid =
      Number.isSafeInteger(count) && count > 0 && count <= 2500;
    await finishAttempt(active, countAttempt, {
      state: countValid ? "recovered" : "budget-stopped",
      usage: countValid
        ? { input: count, generated: 0, total: count }
        : { unknown: true },
    });
    if (!countValid) return;
  } catch (error) {
    const state = error instanceof RecoveryTimeout ? "timeout" : "failed";
    logRecoveryProviderError("gemini-count", state, error);
    await finishAttempt(active, countAttempt, {
      state,
      usage: { unknown: true },
    });
    return;
  }
  const generation = await claimAttempt(
    active,
    "gemini",
    target,
    modelReason,
    count,
  );
  if (!generation) {
    await recordRecoverySkips(active, [skip("gemini", "Generating a candidate would exceed the model budget.", target)]);
    return;
  }
  let suggested: Target | undefined;
  try {
    const reply = await measureProvider(active, generation, "gemini-call", () => model.generate(input));
    const usage = usableUsage(reply, count);
    if (!usage?.valid) {
      await finishAttempt(active, generation, {
        state: "budget-stopped",
        usage: usage
          ? {
              input: usage.input,
              generated: usage.generated,
              total: usage.total,
            }
          : { unknown: true },
      });
      return;
    }
    const candidate = groundedCandidate(reply.output, target, input);
    const output = reply.output;
    if (
      isObject(output) &&
      output.action === "ocr" &&
      input.eligibleOcr.some(
        (page) => page.fileId === output.fileId && page.page === output.page,
      )
    ) {
      suggested = eligibleOcr.find(
        (page) => page.file.id === output.fileId && page.page === output.page,
      );
    }
    await finishAttempt(active, generation, {
      state: candidate ? "recovered" : "unresolved",
      candidates: candidate ? [candidate] : [],
      usage: {
        input: usage.input,
        generated: usage.generated,
        total: usage.total,
      },
    });
  } catch (error) {
    const state = error instanceof RecoveryTimeout ? "timeout" : "failed";
    logRecoveryProviderError("gemini", state, error);
    await finishAttempt(active, generation, {
      state,
      usage: { unknown: true },
    });
  }
  if (suggested) await runOcr(active, suggested, providers);
}

export async function processIntakeRun(
  uid: string,
  caseId: string,
  runId: string,
  injected?: RecoveryProviders,
) {
  const claimAt = Date.now();
  const claimStarted = performance.now();
  const active = await beginRecovery(uid, caseId, runId);
  if (active.kind !== "claimed") return active.kind;
  traceIntakePerformance(caseId, "recovery-claim", claimAt, claimStarted,
    { documents: 3 + active.completed.size }, runId);
  const { mode, projectId } = getFirebaseServices();
  const providers = mode === "local"
    ? injected ?? (process.env.PS2_PERF_RECOVERY === "1" ? localPerformanceProviders : {})
    : cloudRecoveryProviders(projectId);
  const eligibilityAt = Date.now();
  const eligibilityStarted = performance.now();
  const { revision } = active;
  const fieldsToResolve = new Set<IntakeField>(
    revision.issues.flatMap((issue) => (issue.field ? [issue.field] : [])),
  );
  const hasGap =
    fieldsToResolve.size > 0 ||
    revision.issues.some((issue) => issue.kind === "missing-attachment");
  const pages = revision.files.flatMap((file) =>
    file.pages.map((page) => ({ file, ...page })),
  );
  const unreadable = hasGap ? pages.filter((page) => !page.readable) : [];
  const unfamiliar = hasGap
    ? pages.filter(
        (page) =>
          page.readable &&
          revision.issues.some(
            (issue) =>
              issue.kind === "unfamiliar" &&
              issue.fileId === page.file.id &&
              issue.page === page.page,
          ),
      )
    : [];
  traceIntakePerformance(caseId, "recovery-eligibility", eligibilityAt, eligibilityStarted,
    { pages: pages.length, queued: unfamiliar.length + unreadable.length }, runId);
  const resolved = new Set<IntakeField>();
  const updateResolved = () => {
    for (const attempt of active.completed.values()) {
      for (const candidate of (attempt.candidates ?? []) as Candidate[])
        resolved.add(candidate.field);
    }
  };
  let complete = true;
  try {
    await recordRecoverySkips(active, [
      ...(!unreadable.length ? [skip("document-ai", hasGap ? "No unreadable page was eligible for recovery." : "The required fields already had readable evidence.")] : []),
      ...(!unfamiliar.length ? [skip("gemini", hasGap ? "No unfamiliar readable layout was eligible for model recovery." : "The known evidence layout resolved the required fields.")] : []),
    ]);
    // Try one page from an unfamiliar layout first so a bounded OCR suggestion
    // can use the same gate as deterministic recovery.
    updateResolved();
    for (const page of unfamiliar) {
      if (Date.now() - active.began >= maxWorkTime) {
        complete = false;
        break;
      }
      const specific = revision.issues.find(
        (issue) =>
          issue.kind === "unfamiliar" &&
          issue.fileId === page.file.id &&
          issue.page === page.page,
      )?.field;
      const allowed = (Object.keys(fields) as IntakeField[]).filter(
        (field) =>
          (!specific || field === specific) &&
          fieldsToResolve.has(field) &&
          !resolved.has(field),
      );
      if (allowed.length)
        await runModel(active, page, unreadable, allowed, providers);
      updateResolved();
    }
    for (const page of unreadable) {
      if (active.completed.has(attemptId("document-ai", page))) continue;
      if (Date.now() - active.began >= maxWorkTime) {
        complete = false;
        break;
      }
      await runOcr(active, page, providers);
    }
  } catch (error) {
    complete = false;
    throw error;
  } finally {
    await releaseRecovery(active, complete);
  }
  return complete ? "complete" : "active";
}
