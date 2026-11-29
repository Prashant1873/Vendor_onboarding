import type { BrowserTiming } from "./run-events";

export const maxFileBytes = 10 * 1024 * 1024;
export const maxFiles = 12;
export const maxPages = 20;
export const maxPageText = 12_000;
export const evidenceTypes = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;
export type EvidenceType = (typeof evidenceTypes)[number];
export type PageTranscript = {
  page: number;
  text: string;
  method: "pdf-text" | "browser-ocr" | "document-ai";
  readable: boolean;
  timing?: BrowserTiming;
  pdfProbeTiming?: BrowserTiming;
};
export type IntakeFile = {
  id: string;
  name: string;
  contentType: EvidenceType;
  bytes: number;
  generation: string;
  uploadTiming?: BrowserTiming;
  pages: PageTranscript[];
};

export const fields = {
  entityType: "Business type",
  legalName: "Legal name",
  tradeName: "Trade name",
  pan: "PAN",
  cin: "Company registration number",
  gstRegistered: "GST registration",
  gstin: "GSTIN",
  holder: "Account holder",
  accountNumber: "Account number",
  ifsc: "IFSC",
} as const;
export type IntakeField = keyof typeof fields;
export type IntakeValues = Partial<Record<IntakeField, string>>;
export type DocumentKind = "pan" | "company" | "gst" | "trade" | "bank";
export type EvidenceSource = {
  fileId: string;
  name: string;
  generation: string;
  page: number;
  method: PageTranscript["method"] | "gemini";
  excerpt: string;
};
export type Candidate = {
  field: IntakeField;
  value: string;
  source: EvidenceSource;
  documentKind?: DocumentKind;
};
export type EvidenceDate = {
  field: "incorporation-date" | "gst-effective-date" | "bank-issue-date";
  value: string;
  source: Omit<EvidenceSource, "excerpt">;
};
export type ReviewIssue = {
  kind:
    | "missing-attachment"
    | "missing-field"
    | "conflicting"
    | "unreadable"
    | "unfamiliar";
  message: string;
  field?: IntakeField;
  fileId?: string;
  page?: number;
};
export type RequiredEvidence = {
  kind: string;
  label: string;
  present: boolean;
};
export type IntakeReview = {
  contactEmail?: string;
  version: number;
  files: IntakeFile[];
  edits: IntakeValues;
  values: IntakeValues;
  candidates: Candidate[];
  dates: EvidenceDate[];
  issues: ReviewIssue[];
  required: RequiredEvidence[];
  correctionBase?: { fileIds: string[]; edits: IntakeValues };
};

export function isEvidenceType(value: unknown): value is EvidenceType {
  return (
    typeof value === "string" &&
    (evidenceTypes as readonly string[]).includes(value)
  );
}

export function normalizeField(field: IntakeField, value: string) {
  const cleaned = value.trim().replace(/\s+/g, " ");
  if (field === "accountNumber") return cleaned.replace(/[ -]/g, "");
  if (["pan", "cin", "gstin", "ifsc"].includes(field))
    return cleaned.replace(/\s/g, "").toUpperCase();
  return cleaned;
}

export function sameFieldValue(
  field: IntakeField,
  first: string,
  second: string,
) {
  return (
    normalizeField(field, first).toUpperCase() ===
    normalizeField(field, second).toUpperCase()
  );
}
