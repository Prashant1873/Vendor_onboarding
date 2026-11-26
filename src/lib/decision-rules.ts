import {
  rulesVersion,
  type Decision,
  type DecisionFinding,
  type DecisionSource,
  type FindingResult,
} from "./decision-model";
import {
  fields,
  normalizeField,
  sameFieldValue,
  type Candidate,
  type DocumentKind,
  type EvidenceDate,
  type IntakeField,
} from "./intake-model";
import type { IntakeRevision } from "./intake-revision";
import { referenceVersion, syntheticReferences } from "./synthetic-references";

export type DecisionCandidate = Candidate & { attemptId?: string };
export type DecisionDate = EvidenceDate & { attemptId?: string };

const ifscPattern = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const panPattern = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const cinPattern = /^[LU][0-9]{5}[A-Z]{2}([0-9]{4})[A-Z]{3}[0-9]{6}$/;
const gstAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const gstStates = new Set([
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
  "16",
  "17",
  "18",
  "19",
  "20",
  "21",
  "22",
  "23",
  "24",
  "26",
  "27",
  "29",
  "30",
  "31",
  "32",
  "33",
  "34",
  "35",
  "36",
  "37",
  "38",
]);

function validGstin(value: string) {
  if (
    !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value) ||
    !gstStates.has(value.slice(0, 2))
  )
    return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = gstAlphabet.indexOf(value[i]) * ((i % 2) + 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return value[14] === gstAlphabet[(36 - (sum % 36)) % 36];
}

function documentSource({
  source,
  attemptId,
}: DecisionCandidate | DecisionDate): DecisionSource {
  const { fileId, name, generation, page, method } = source;
  return {
    kind: "document",
    fileId,
    name,
    generation,
    page,
    method,
    ...(attemptId ? { attemptId } : {}),
  };
}

function uniqueSources(sources: DecisionSource[]) {
  const keyed = new Map(
    sources.map((source) => [JSON.stringify(source), source]),
  );
  const ordered = [...keyed.keys()].sort().map((key) => keyed.get(key)!);
  return [
    ...ordered.filter((source) => source.kind !== "document"),
    ...ordered.filter((source) => source.kind === "document").slice(0, 24),
  ];
}

function synthetic(id: string, label: string): DecisionSource {
  return { kind: "synthetic", id, label };
}

function calendarDate(raw: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const dayFirst = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(raw);
  const date = iso
    ? raw
    : dayFirst && Number(dayFirst[1]) > 12
      ? `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}`
      : "";
  if (!date || date.startsWith("0000-")) return "";
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === date
    ? date
    : "";
}

function visibleAccountSuffix(account: string) {
  return /^[X*•]+(\d+)$/i.exec(account)?.[1];
}

export function evaluateDecision(
  revision: IntakeRevision,
  candidates: DecisionCandidate[],
  referenceDate: string,
  dates: DecisionDate[] = revision.dates ?? [],
): Decision {
  const findings: DecisionFinding[] = [];

  function record(
    code: string,
    result: FindingResult,
    reason: string,
    sources: DecisionSource[],
    action?: string,
  ) {
    findings.push({
      id: code,
      code,
      result,
      reason,
      sources: uniqueSources(sources),
      ...(action ? { action } : {}),
    });
    return result === "passed";
  }

  function evidence(field: IntakeField, kind: DocumentKind) {
    return candidates.filter(
      (candidate) =>
        candidate.field === field && candidate.documentKind === kind,
    );
  }

  function unreadable(kind: DocumentKind): DecisionSource[] {
    return revision.files.flatMap((file) => {
      const fileKind =
        file.documentKind ??
        candidates.find((candidate) => candidate.source.fileId === file.id)
          ?.documentKind;
      if (fileKind && fileKind !== kind) return [];
      return file.pages
        .filter((page) => !page.readable)
        .map((page) => ({
          kind: "document",
          fileId: file.id,
          name: file.name,
          generation: file.generation,
          page: page.page,
          method: page.method,
        }));
    });
  }

  function value(field: IntakeField, kind: DocumentKind) {
    if (Object.hasOwn(revision.values, field))
      return normalizeField(field, revision.values[field] ?? "");
    const options = evidence(field, kind)
      .map((candidate) => normalizeField(field, candidate.value))
      .sort();
    const first = options[0];
    return first &&
      options.every((option) => sameFieldValue(field, option, first))
      ? first
      : "";
  }

  function sources(field: IntakeField, kind: DocumentKind): DecisionSource[] {
    return [
      ...(revision.values[field]
        ? [{ kind: "submitted", field } as const]
        : []),
      ...evidence(field, kind).map(documentSource),
    ];
  }

  function compare(
    field: IntakeField,
    kind: DocumentKind,
    expected: string,
    action: string,
    code = `${field}-evidence`,
    aliases: string[] = [],
  ) {
    const label = fields[field];
    const options = evidence(field, kind);
    const references = sources(field, kind);
    if (!options.length || !expected) {
      const pages = unreadable(kind);
      if (!options.length && pages.length)
        return record(
          code,
          "unreadable",
          `${label} could not be verified because supporting evidence contains an unreadable page.`,
          [...references, ...pages],
          action,
        );
      return record(
        code,
        "missing",
        `${label} is not established by the application and supporting evidence.`,
        references,
        action,
      );
    }
    if (
      options.every((option) =>
        [expected, ...aliases].some((accepted) =>
          sameFieldValue(field, option.value, accepted),
        ),
      )
    )
      return record(
        code,
        "passed",
        `${label} agrees with the supporting evidence.`,
        references,
      );
    return record(
      code,
      "mismatched",
      `${label} differs between the application and supporting evidence.`,
      references,
      action,
    );
  }

  function format(
    field: IntakeField,
    kind: DocumentKind,
    input: string,
    valid: boolean,
    action: string,
  ) {
    const label = fields[field];
    const pages =
      !input && !evidence(field, kind).length ? unreadable(kind) : [];
    if (pages.length)
      return record(
        `${field}-format`,
        "unreadable",
        `The submitted evidence could not establish the ${label.toLowerCase()} because a page could not be read.`,
        pages,
        kind === "bank"
          ? "Provide a clearer copy of the unreadable evidence or a readable bank letter."
          : "Provide a clearer copy of the unreadable evidence.",
      );
    return record(
      `${field}-format`,
      !input ? "missing" : valid ? "passed" : "malformed",
      !input
        ? `${label} is missing.`
        : valid
          ? `${label} has the expected format.`
          : `${label} has an invalid format.`,
      sources(field, kind),
      valid ? undefined : action,
    );
  }

  function checkDate(
    field: EvidenceDate["field"],
    label: string,
    action: string,
    agrees: (date: string) => boolean,
  ) {
    const evidence = dates.filter((item) => item.field === field);
    if (!evidence.length) return;
    const values = [
      ...new Set(evidence.map((item) => calendarDate(item.value))),
    ];
    const references = evidence.map(documentSource);
    if (values.includes(""))
      record(
        field,
        "malformed",
        `${label} is invalid or ambiguous.`,
        references,
        action,
      );
    else if (
      values.length > 1 ||
      values[0] > referenceDate ||
      !agrees(values[0])
    )
      record(
        field,
        "mismatched",
        `${label} conflicts with the submission date or the applicable supporting record.`,
        references,
        action,
      );
    else
      record(
        field,
        "passed",
        `${label} is consistent with the applicable evidence.`,
        references,
      );
  }

  const entity = revision.values.entityType;
  const company = entity === "company";
  const supported = company || entity === "proprietor";
  const identityAction =
    "Correct the legal identity or provide matching PAN and entity evidence.";
  if (!calendarDate(referenceDate))
    record(
      "submission-date",
      "unavailable",
      "The submission date could not be established.",
      [],
      "Submit the application again to establish its review date.",
    );
  record(
    "entity-type",
    supported ? "passed" : "missing",
    supported
      ? "The business type is supported by the demo policy."
      : "The business type needs confirmation.",
    [{ kind: "submitted", field: "entityType" }],
    supported ? undefined : "Confirm the business type.",
  );
  const pan = value("pan", "pan");
  const legalName = value("legalName", "pan");
  const panValid = format(
    "pan",
    "pan",
    pan,
    panPattern.test(pan) && (company ? pan[3] === "C" : pan[3] === "P"),
    identityAction,
  );
  const panMatches = compare("pan", "pan", pan, identityAction);
  const identity = panValid ? syntheticReferences.identity(pan) : undefined;
  const knownNames = identity
    ? [identity.legalName, ...(identity.legalAliases ?? [])]
    : [];
  const knownLegalName = knownNames.some((name) =>
    sameFieldValue("legalName", name, legalName),
  );
  const aliases = knownLegalName ? knownNames : [];
  const legalMatches = compare(
    "legalName",
    "pan",
    legalName,
    identityAction,
    "legalName-evidence",
    aliases,
  );

  const cin = value("cin", "company");
  if (company) {
    const match = cinPattern.exec(cin);
    format("cin", "company", cin, !!match, identityAction);
    compare("cin", "company", cin, identityAction);
    compare(
      "legalName",
      "company",
      legalName,
      identityAction,
      "company-name-evidence",
      aliases,
    );
    checkDate(
      "incorporation-date",
      "The incorporation date",
      identityAction,
      (date) => !match || date.slice(0, 4) === match[1],
    );
  }

  const tradeKind = evidence("tradeName", "trade").length ? "trade" : "gst";
  const tradeName = value("tradeName", tradeKind);
  const distinctTrade =
    entity === "proprietor" &&
    tradeName &&
    !sameFieldValue("legalName", tradeName, legalName);
  let tradeSupported = false;
  if (
    entity === "proprietor" &&
    !tradeName &&
    evidence("tradeName", tradeKind).length
  )
    record(
      "tradeName-evidence",
      "mismatched",
      "The evidence contains conflicting trading names.",
      sources("tradeName", tradeKind),
      "Confirm the trading name and provide matching evidence.",
    );
  if (distinctTrade) {
    const tradeAction =
      "Provide evidence linking the trading name to the proprietor.";
    const tradeMatches = compare(
      "tradeName",
      tradeKind,
      tradeName,
      tradeAction,
    );
    const ownerMatches = compare(
      "legalName",
      tradeKind,
      legalName,
      tradeAction,
      "trade-owner-evidence",
      aliases,
    );
    const linked = evidence("tradeName", tradeKind).some(({ source }) =>
      evidence("legalName", tradeKind).some(
        (match) => match.source.fileId === source.fileId,
      ),
    );
    const referenceMatches =
      !!identity &&
      sameFieldValue("tradeName", identity.tradeName ?? "", tradeName);
    tradeSupported = tradeMatches && ownerMatches && linked && referenceMatches;
    record(
      "trade-link",
      !identity ? "unavailable" : tradeSupported ? "passed" : "mismatched",
      tradeSupported
        ? "Supporting evidence and the simulated identity record link the trading name to the proprietor."
        : "The trading name is not linked to the proprietor by the supporting evidence and simulated identity reference.",
      [
        ...sources("tradeName", tradeKind),
        ...sources("legalName", tradeKind),
        synthetic(
          identity?.id ?? "identity-lookup",
          "Simulated identity verification",
        ),
      ],
      tradeSupported ? undefined : tradeAction,
    );
  }
  const identityMatches =
    !!identity &&
    identity.entityType === entity &&
    knownLegalName &&
    (!company || identity.cin === cin);
  if (panValid) {
    record(
      "identity-reference",
      !identity ? "unavailable" : identityMatches ? "passed" : "mismatched",
      !identity
        ? "The synthetic identity lookup could not verify the PAN."
        : identityMatches
          ? "The synthetic identity record agrees with the application."
          : "The synthetic identity record differs from the application.",
      [
        ...sources("pan", "pan"),
        synthetic(
          identity?.id ?? "identity-lookup",
          "Simulated identity verification",
        ),
      ],
      identityMatches ? undefined : identityAction,
    );
  }

  const gstAction =
    "Provide the certificate for the intended invoicing registration or correct the invoicing details.";
  const gstStatus = revision.values.gstRegistered;
  if (gstStatus === "yes") {
    const gstin = value("gstin", "gst");
    const valid = format("gstin", "gst", gstin, validGstin(gstin), gstAction);
    const certMatches = compare(
      "gstin",
      "gst",
      gstin,
      gstAction,
      "gst-invoicing-registration",
    );
    compare(
      "legalName",
      "gst",
      legalName,
      gstAction,
      "gst-legal-name",
      aliases,
    );
    if (valid) {
      const entry = syntheticReferences.registration(gstin);
      const references = [
        ...sources("gstin", "gst"),
        synthetic(entry?.id ?? "gst-lookup", "Simulated GST verification"),
      ];
      if (gstin.slice(2, 12) !== pan || (entry && entry.pan !== pan))
        record(
          "gst-reference",
          "mismatched",
          "The intended GST registration does not match the supplier PAN.",
          references,
          gstAction,
        );
      else if (!entry)
        record(
          "gst-reference",
          "unavailable",
          "The intended registration could not be verified in the synthetic GST records.",
          references,
          gstAction,
        );
      else if (
        !referenceDate ||
        referenceDate < entry.effectiveFrom ||
        (entry.effectiveUntil && referenceDate > entry.effectiveUntil)
      )
        record(
          "gst-reference",
          "mismatched",
          "The intended registration is outside its verified effective period.",
          references,
          gstAction,
        );
      else
        record(
          "gst-reference",
          "passed",
          "The intended GST registration is supported for this engagement date.",
          references,
        );
      checkDate(
        "gst-effective-date",
        "The GST effective date",
        gstAction,
        (date) => !certMatches || !entry || date === entry.effectiveFrom,
      );
    }
  } else if (gstStatus === "no") {
    const registrationEvidence = sources("gstin", "gst");
    const hasRegistration =
      registrationEvidence.length > 0 ||
      revision.required.some(
        ({ kind, present }) => kind === "gst" && present,
      ) ||
      revision.files.some(({ documentKind }) => documentKind === "gst") ||
      candidates.some(({ documentKind }) => documentKind === "gst");
    const eligible =
      identityMatches &&
      identity.unregisteredEligible === true &&
      !hasRegistration;
    record(
      "gst-applicability",
      eligible ? "passed" : hasRegistration ? "mismatched" : "unavailable",
      eligible
        ? "The synthetic engagement supports an unregistered supplier."
        : "GST non-registration remains unverified for this engagement.",
      [
        { kind: "submitted", field: "gstRegistered" },
        ...registrationEvidence,
        synthetic(
          identity?.id ?? "identity-lookup",
          "Simulated identity verification",
        ),
      ],
      eligible
        ? undefined
        : "Confirm GST status and provide the applicable registration evidence.",
    );
  } else {
    record(
      "gst-applicability",
      "missing",
      "GST registration status is missing.",
      [],
      "Confirm whether the supplier is GST registered.",
    );
  }

  const bankAction =
    "Provide a bank letter with the account holder, full account number, and IFSC.";
  const account = value("accountNumber", "bank");
  const ifsc = value("ifsc", "bank");
  const accountSources = sources("accountNumber", "bank");
  const accountProof = evidence("accountNumber", "bank");
  const fullAccountFiles = new Set(
    accountProof
      .filter(
        (item) =>
          /^\d+$/.test(item.value) &&
          sameFieldValue("accountNumber", item.value, account),
      )
      .map(({ source }) => source.fileId),
  );
  const accountValid = visibleAccountSuffix(account)
    ? record(
        "accountNumber-format",
        "missing",
        "Only a masked account number is available.",
        accountSources,
        bankAction,
      )
    : format(
        "accountNumber",
        "bank",
        account,
        /^\d+$/.test(account),
        bankAction,
      );
  const ifscValid = format(
    "ifsc",
    "bank",
    ifsc,
    ifscPattern.test(ifsc),
    bankAction,
  );
  const hasPartialProof = accountProof.some(({ value }) =>
    visibleAccountSuffix(value),
  );
  let accountMatches = false;
  if (accountValid && hasPartialProof) {
    const agrees = accountProof.every(({ value }) => {
      const suffix = visibleAccountSuffix(value);
      return suffix
        ? account.endsWith(suffix)
        : sameFieldValue("accountNumber", value, account);
    });
    accountMatches = record(
      "accountNumber-evidence",
      !agrees ? "mismatched" : fullAccountFiles.size ? "passed" : "missing",
      !agrees
        ? "The account number differs from the bank evidence."
        : fullAccountFiles.size
          ? "The full account number agrees with the supporting evidence."
          : "The visible digits match but the evidence does not confirm the full account number.",
      accountSources,
      agrees && fullAccountFiles.size ? undefined : bankAction,
    );
  } else if (!hasPartialProof) {
    accountMatches = compare("accountNumber", "bank", account, bankAction);
  }
  const ifscMatches = compare("ifsc", "bank", ifsc, bankAction);
  if (accountValid && ifscValid && accountMatches && ifscMatches) {
    const pairedFiles = new Set(
      evidence("ifsc", "bank")
        .map(({ source }) => source.fileId)
        .filter((fileId) => fullAccountFiles.has(fileId)),
    );
    if (!pairedFiles.size)
      record(
        "bank-account-key",
        "mismatched",
        "The account number and IFSC do not appear together in the same bank evidence.",
        [...sources("accountNumber", "bank"), ...sources("ifsc", "bank")],
        bankAction,
      );
    else {
      const bank = syntheticReferences.bank(ifsc, account);
      const holder = value("holder", "bank");
      const references = [
        ...sources("holder", "bank"),
        ...sources("accountNumber", "bank"),
        ...sources("ifsc", "bank"),
        synthetic(bank?.id ?? "bank-lookup", "Simulated bank verification"),
      ];
      const holderEvidence = evidence("holder", "bank");
      if (
        !bank ||
        (bank.outcome === "evidence-required" &&
          !holderEvidence.some(({ source }) => pairedFiles.has(source.fileId)))
      ) {
        record(
          "bank-beneficiary",
          "unavailable",
          "The bank evidence and simulated bank lookup do not confirm the account holder.",
          references,
          bankAction,
        );
      } else {
        const related =
          [legalName, ...aliases].some((name) =>
            sameFieldValue("holder", bank.holder, name),
          ) ||
          (tradeSupported && sameFieldValue("holder", bank.holder, tradeName));
        const agrees =
          (!holder || sameFieldValue("holder", bank.holder, holder)) &&
          holderEvidence.every((item) =>
            sameFieldValue("holder", item.value, bank.holder),
          );
        if (
          bank.outcome === "unrelated" &&
          !bank.permittedBasis &&
          !related &&
          identityMatches &&
          panMatches &&
          legalMatches
        )
          record(
            "bank-beneficiary",
            "blocked",
            "The simulated bank verification confirms an unrelated beneficiary with no permitted basis under the demo buyer policy.",
            references,
            "Provide a verified account belonging to the supplier.",
          );
        else if (!related || !agrees)
          record(
            "bank-beneficiary",
            "mismatched",
            "The confirmed beneficiary does not agree with the declared payee or supported supplier identity.",
            references,
            bankAction,
          );
        else
          record(
            "bank-beneficiary",
            "passed",
            "The simulated bank verification confirms the supplier as the beneficiary.",
            references,
          );
      }
    }
  }
  checkDate(
    "bank-issue-date",
    "The bank evidence issue date",
    bankAction,
    () => true,
  );

  const blocker = findings.find((item) => item.result === "blocked");
  const unresolved = findings.find((item) => item.result !== "passed");
  const status = blocker ? "Rejected" : unresolved ? "Pending" : "Approved";
  if (status === "Approved")
    record(
      "all-required-checks",
      "passed",
      "All applicable supplier, invoicing and bank checks passed.",
      [],
    );
  return {
    status,
    rulesVersion,
    referenceVersion,
    referenceDate,
    primaryFindingId: (blocker ?? unresolved)?.id ?? "all-required-checks",
    findings,
  };
}
