import { deriveReview } from "../src/lib/evidence-fields";
import type { IntakeFile, IntakeValues } from "../src/lib/intake-model";
import type { IntakeRevision } from "../src/lib/intake-revision";

export const legalName = "Marigold Components Private Limited";
export const pan = "AABCM1234F";
export const gstin = "27AABCM1234F1ZX";
export const otherGstin = "29AABCM1234F1ZT";
export const referenceDate = "2026-11-26";

const identityDocuments = [
  ["PAN Card", `Name: ${legalName}`, `PAN: ${pan}`],
  [
    "Certificate of Incorporation",
    `Name of Company: ${legalName}`,
    "CIN: U12345MH2024PTC123456",
    "Date of Incorporation: 2024-03-14",
  ],
  [
    "GST REG-06",
    `Legal Name: ${legalName}`,
    `GSTIN: ${gstin}`,
    "Effective Date: 2024-06-01",
  ],
];

export const bankLetter = [
  "Bank Letter",
  `Account Holder: ${legalName}`,
  "Account Number: 120100000111",
  "IFSC: TEST0000001",
  "Issue Date: 2026-10-20",
];
const cheque = [
  "Cancelled Cheque",
  "Account Number: 120100000333",
  "IFSC: TEST0000003",
];
const unrelatedLetter = [
  "Bank Letter",
  "Account Holder: Blue Iris Trading",
  "Account Number: 120100000444",
  "IFSC: TEST0000004",
];

type Fixture = {
  documents: string[][];
  edits?: IntakeValues;
  expected: {
    status: "Approved" | "Pending" | "Rejected";
    code: string;
    result: string;
    reason: string;
    action?: string;
    sourceId?: string;
    attempts: string[];
  };
};

export const decisionFixtures = {
  complete: {
    documents: [...identityDocuments, bankLetter],
    expected: {
      status: "Approved",
      code: "all-required-checks",
      result: "passed",
      reason: "All applicable supplier, invoicing and bank checks passed.",
      attempts: [],
    },
  },
  recoveredScan: {
    documents: [...identityDocuments, []],
    expected: {
      status: "Approved",
      code: "all-required-checks",
      result: "passed",
      reason: "All applicable supplier, invoicing and bank checks passed.",
      attempts: ["document-ai"],
    },
  },
  unreadableScan: {
    documents: [...identityDocuments, []],
    expected: {
      status: "Pending",
      code: "accountNumber-format",
      result: "unreadable",
      reason:
        "The submitted evidence could not establish the account number because a page could not be read.",
      action:
        "Provide a clearer copy of the unreadable evidence or a readable bank letter.",
      attempts: ["document-ai"],
    },
  },
  missingBeneficiary: {
    documents: [...identityDocuments, cheque],
    expected: {
      status: "Pending",
      code: "bank-beneficiary",
      result: "unavailable",
      reason:
        "The bank evidence and simulated bank lookup do not confirm the account holder.",
      action:
        "Provide a bank letter with the account holder, full account number, and IFSC.",
      sourceId: "bank-cheque-unconfirmed",
      attempts: [],
    },
  },
  wrongRegistration: {
    documents: [...identityDocuments, bankLetter],
    edits: { gstin: otherGstin },
    expected: {
      status: "Pending",
      code: "gst-invoicing-registration",
      result: "mismatched",
      reason: "GSTIN differs between the application and supporting evidence.",
      action:
        "Provide the certificate for the intended invoicing registration or correct the invoicing details.",
      attempts: [],
    },
  },
  unrelatedBeneficiary: {
    documents: [...identityDocuments, unrelatedLetter],
    expected: {
      status: "Rejected",
      code: "bank-beneficiary",
      result: "blocked",
      reason:
        "The simulated bank verification confirms an unrelated beneficiary with no permitted basis under the demo buyer policy.",
      action: "Provide a verified account belonging to the supplier.",
      sourceId: "bank-unrelated",
      attempts: [],
    },
  },
} satisfies Record<string, Fixture>;

export function evidenceFiles(documents: string[][]): IntakeFile[] {
  return documents.map((lines, index) => ({
    id: `fixture${String(index).padStart(13, "0")}`,
    name: `${lines[0] ?? "Unreadable bank scan"}.pdf`,
    contentType: "application/pdf",
    generation: "1",
    bytes: 100,
    pages: [
      {
        page: 1,
        text: lines.join("\n"),
        method: lines.length ? "pdf-text" : "browser-ocr",
        readable: !!lines.length,
      },
    ],
  }));
}

export function decisionRevision(
  documents: string[][],
  edits: IntakeValues = {},
): IntakeRevision {
  const { values, candidates, issues, required, files, dates } = deriveReview(
    evidenceFiles(documents),
    edits,
    0,
  );
  return {
    caseId: "fixture0000000000000",
    values,
    edits,
    candidates,
    issues,
    required,
    dates,
    files: files.map((file) => ({
      ...file,
      pages: file.pages.map(({ page, method, readable }) => ({
        page,
        method,
        readable,
      })),
    })),
  };
}
