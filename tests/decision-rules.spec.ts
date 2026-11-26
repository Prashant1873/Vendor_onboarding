import { expect, test } from "@playwright/test";
import { evaluateDecision } from "../src/lib/decision-rules";
import { deriveReview } from "../src/lib/evidence-fields";
import {
  bankLetter,
  decisionFixtures,
  decisionRevision,
  legalName,
  referenceDate,
} from "./decision-fixtures";

for (const [name, fixture] of Object.entries(decisionFixtures)) {
  test(`deterministic decision for ${name}`, () => {
    const { expected, documents } = fixture;
    const revision = decisionRevision(
      documents,
      "edits" in fixture ? fixture.edits : {},
    );
    const candidates = [...revision.candidates];
    if (name === "recoveredScan") {
      const file = revision.files.at(-1)!;
      const page = {
        page: 1,
        text: bankLetter.join("\n"),
        method: "document-ai" as const,
        readable: true,
      };
      candidates.push(
        ...deriveReview([{ ...file, pages: [page] }], {}, 0).candidates.map(
          (candidate) => ({
            ...candidate,
            attemptId: "document-ai-attempt-fixture",
          }),
        ),
      );
    }
    const decision = evaluateDecision(revision, candidates, referenceDate);
    expect(decision.status).toBe(expected.status);
    const finding = decision.findings.find(
      ({ id }) => id === decision.primaryFindingId,
    );
    expect(finding).toMatchObject({
      code: expected.code,
      result: expected.result,
      reason: expected.reason,
    });
    expect(finding?.action).toBe(
      "action" in expected ? expected.action : undefined,
    );
    if ("sourceId" in expected)
      expect(finding?.sources).toContainEqual(
        expect.objectContaining({ kind: "synthetic", id: expected.sourceId }),
      );
    if (name === "wrongRegistration")
      expect(decision.findings).toContainEqual(
        expect.objectContaining({ code: "gstin-format", result: "passed" }),
      );
    if (name === "recoveredScan")
      expect(
        decision.findings.find(({ code }) => code === "bank-beneficiary")
          ?.sources,
      ).toContainEqual(
        expect.objectContaining({
          kind: "document",
          page: 1,
          method: "document-ai",
          attemptId: "document-ai-attempt-fixture",
        }),
      );
    expect(
      evaluateDecision(
        { ...revision, files: [...revision.files].reverse() },
        [...candidates].reverse(),
        referenceDate,
        [...(revision.dates ?? [])].reverse(),
      ),
    ).toEqual(decision);
  });
}

const base = decisionFixtures.complete.documents;

test("valid unavailable references, malformed identifiers and date problems stay distinguishable", () => {
  const scenarios = [
    {
      docs: base,
      edits: { gstin: "27AABCM1234F1Z5" },
      code: "gstin-format",
      result: "malformed",
    },
    {
      docs: base,
      edits: { pan: "AABPM1234F" },
      code: "pan-format",
      result: "malformed",
    },
    {
      docs: [
        ...base.slice(0, 3),
        bankLetter.map((line) => line.replace("TEST0000001", "TEST0000009")),
      ],
      edits: {},
      code: "bank-beneficiary",
      result: "unavailable",
    },
    {
      docs: [
        ...base.slice(0, 3),
        bankLetter.map((line) => line.replace("2026-10-20", "02/03/2026")),
      ],
      edits: {},
      code: "bank-issue-date",
      result: "malformed",
    },
    {
      docs: [
        ...base.slice(0, 3),
        bankLetter.map((line) => line.replace("2026-10-20", "2026-02-30")),
      ],
      edits: {},
      code: "bank-issue-date",
      result: "malformed",
    },
    {
      docs: [
        ...base.slice(0, 3),
        bankLetter.map((line) => line.replace("2026-10-20", "2027-01-01")),
      ],
      edits: {},
      code: "bank-issue-date",
      result: "mismatched",
    },
    {
      docs: base,
      edits: {},
      date: "2024-05-31",
      code: "gst-reference",
      result: "mismatched",
    },
    {
      docs: [
        ...base.slice(0, 3),
        bankLetter.map((line) => line.replace("120100000111", "XXXX0111")),
      ],
      edits: {},
      code: "accountNumber-format",
      result: "missing",
    },
    {
      docs: [
        ...base.slice(0, 3),
        bankLetter.slice(0, 3),
        ["Bank Letter", "IFSC: TEST0000001"],
      ],
      edits: {},
      code: "bank-account-key",
      result: "mismatched",
    },
  ];
  for (const { docs, edits, code, result, date = referenceDate } of scenarios) {
    const revision = decisionRevision(docs, edits);
    const decision = evaluateDecision(revision, revision.candidates, date);
    expect(decision.status, code).toBe("Pending");
    expect(decision.findings, code).toContainEqual(
      expect.objectContaining({ code, result }),
    );
  }
});

test("a masked account suffix is partial evidence and a readable letter can resolve the cheque", () => {
  const masked = bankLetter.map((line) =>
    line.replace("120100000111", "XXXX0111"),
  );
  const partial = decisionRevision([...base.slice(0, 3), masked], {
    accountNumber: "120100000111",
  });
  const pending = evaluateDecision(partial, partial.candidates, referenceDate);
  expect(pending.status).toBe("Pending");
  expect(pending.findings).toContainEqual(
    expect.objectContaining({
      code: "accountNumber-evidence",
      result: "missing",
      reason:
        "The visible digits match but the evidence does not confirm the full account number.",
    }),
  );

  const correction = bankLetter.map((line) =>
    line
      .replace("120100000111", "120100000333")
      .replace("TEST0000001", "TEST0000003"),
  );
  const revision = decisionRevision([...base.slice(0, 3), correction]);
  const approved = evaluateDecision(
    revision,
    revision.candidates,
    referenceDate,
  );
  expect(approved.status).toBe("Approved");
  expect(
    approved.findings.find(({ code }) => code === "bank-beneficiary")?.sources,
  ).toContainEqual(
    expect.objectContaining({
      kind: "synthetic",
      id: "bank-cheque-unconfirmed",
    }),
  );
});

test("the documented proprietor trade name and unregistered engagement can pass", () => {
  const documents = [
    [
      "PAN Allotment",
      "Status: Individual",
      "Name: Mira Kaul",
      "PAN: ABAPK1234Q",
    ],
    [
      "Udyam Registration",
      "Name of Enterprise: Pebble Workshop",
      "Proprietor Name: Mira Kaul",
    ],
    [
      "Bank Letter",
      "Account Holder: Mira Kaul",
      "Account Number: 120100000222",
      "IFSC: TEST0000002",
    ],
  ];
  const revision = decisionRevision(documents, { gstRegistered: "no" });
  const decision = evaluateDecision(
    revision,
    revision.candidates,
    referenceDate,
  );
  expect(decision.status).toBe("Approved");
  for (const code of ["trade-link", "gst-applicability"])
    expect(decision.findings).toContainEqual(
      expect.objectContaining({ code, result: "passed" }),
    );

  const unsupported = decisionRevision(documents, {
    gstRegistered: "no",
    tradeName: "Unrelated trade",
  });
  expect(
    evaluateDecision(unsupported, unsupported.candidates, referenceDate).status,
  ).toBe("Pending");
  const company = decisionRevision(base, {
    legalName: "Marigold Components Pvt Ltd",
  });
  expect(
    evaluateDecision(company, company.candidates, referenceDate).status,
    legalName,
  ).toBe("Approved");
});
