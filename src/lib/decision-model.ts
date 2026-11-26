import { fields, type EvidenceSource, type IntakeField, type IntakeFile } from "./intake-model";

export const rulesVersion = "ps2-demo-v1";

export type DecisionStatus = "Approved" | "Pending" | "Rejected";
export type FindingResult =
  | "passed"
  | "missing"
  | "unreadable"
  | "malformed"
  | "mismatched"
  | "unavailable"
  | "blocked";

export type DecisionSource =
  | { kind: "submitted"; field: IntakeField }
  | ({ kind: "document"; attemptId?: string } & Omit<EvidenceSource, "excerpt">)
  | { kind: "synthetic"; id: string; label: string };

export type DecisionFinding = {
  id: string;
  code: string;
  result: FindingResult;
  reason: string;
  action?: string;
  sources: DecisionSource[];
};

export type Decision = {
  status: DecisionStatus;
  rulesVersion: string;
  referenceVersion: string;
  referenceDate: string;
  primaryFindingId: string;
  findings: DecisionFinding[];
};

export type CorrectionTarget = { fileId: string } | { field: IntakeField };

export function findCorrectionTarget(
  finding: DecisionFinding | undefined,
  files: Pick<IntakeFile, "id" | "generation">[],
): CorrectionTarget | undefined {
  if (!finding) return;
  const submitted = finding.sources.find((source) => source.kind === "submitted");
  const codeField = finding.code.split("-")[0];
  const field = submitted?.field ?? (Object.hasOwn(fields, codeField) ? codeField as IntakeField : undefined);
  if (finding.result === "unreadable" || finding.code.startsWith("bank-") || !field) {
    const document = finding.sources.find((source) => source.kind === "document" &&
      files.some(({ id, generation }) => id === source.fileId && generation === source.generation));
    if (document?.kind === "document") return { fileId: document.fileId };
  }
  return field ? { field } : undefined;
}
