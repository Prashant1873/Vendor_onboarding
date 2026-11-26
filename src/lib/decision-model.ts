import type { EvidenceSource, IntakeField } from "./intake-model";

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
