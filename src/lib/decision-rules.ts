import { rulesVersion, type Decision, type DecisionFinding, type DecisionSource, type FindingResult } from "./decision-model";
import { fields, normalizeField, sameFieldValue, type Candidate, type DocumentKind, type IntakeField } from "./intake-model";
import type { IntakeRevision } from "./intake-revision";
import { referenceVersion, syntheticReferences } from "./synthetic-references";

export type DecisionCandidate = Candidate & { attemptId?: string };

const ifscPattern = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const panPattern = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const cinPattern = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
const gstAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const gstStates = new Set([
  "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12",
  "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24",
  "26", "27", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38",
]);

function validGstin(value: string) {
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value) ||
      !gstStates.has(value.slice(0, 2))) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = gstAlphabet.indexOf(value[i]) * (i % 2 + 1);
    sum += Math.floor(product / 36) + product % 36;
  }
  return value[14] === gstAlphabet[(36 - sum % 36) % 36];
}

function documentSource({ source, attemptId }: DecisionCandidate): DecisionSource {
  const { fileId, name, generation, page, method } = source;
  return { kind: "document", fileId, name, generation, page, method, ...(attemptId ? { attemptId } : {}) };
}

function uniqueSources(sources: DecisionSource[]) {
  const keyed = new Map(sources.map((source) => [JSON.stringify(source), source]));
  return [...keyed.keys()].sort().map((key) => keyed.get(key)!);
}

function synthetic(id: string, label: string): DecisionSource {
  return { kind: "synthetic", id, label };
}

export function evaluateDecision(
  revision: IntakeRevision,
  candidates: DecisionCandidate[],
  referenceDate: string,
): Decision {
  const findings: DecisionFinding[] = [];

  function record(code: string, result: FindingResult, reason: string, sources: DecisionSource[], action?: string) {
    findings.push({ id: code, code, result, reason, sources: uniqueSources(sources), ...(action ? { action } : {}) });
    return result === "passed";
  }

  function evidence(field: IntakeField, kind: DocumentKind) {
    return candidates.filter((candidate) => candidate.field === field && candidate.documentKind === kind);
  }

  function value(field: IntakeField, kind: DocumentKind) {
    if (Object.hasOwn(revision.values, field))
      return normalizeField(field, revision.values[field] ?? "");
    const options = evidence(field, kind).map((candidate) => normalizeField(field, candidate.value)).sort();
    const first = options[0];
    return first && options.every((option) => sameFieldValue(field, option, first)) ? first : "";
  }

  function sources(field: IntakeField, kind: DocumentKind): DecisionSource[] {
    return [
      ...(revision.values[field] ? [{ kind: "submitted", field } as const] : []),
      ...evidence(field, kind).map(documentSource),
    ];
  }

  function compare(field: IntakeField, kind: DocumentKind, expected: string, action: string, code = `${field}-evidence`) {
    const label = fields[field];
    const options = evidence(field, kind);
    const references = sources(field, kind);
    if (!options.length || !expected)
      return record(code, "missing", `${label} is not established by the application and supporting evidence.`, references, action);
    if (options.every((option) => sameFieldValue(field, option.value, expected)))
      return record(code, "passed", `${label} agrees with the supporting evidence.`, references);
    return record(code, "mismatched", `${label} differs between the application and supporting evidence.`, references, action);
  }

  function format(field: IntakeField, kind: DocumentKind, input: string, valid: boolean, action: string) {
    const label = fields[field];
    return record(`${field}-format`, !input ? "missing" : valid ? "passed" : "malformed",
      !input ? `${label} is missing.` : valid ? `${label} has the expected format.` : `${label} has an invalid format.`,
      sources(field, kind), valid ? undefined : action);
  }

  const entity = revision.values.entityType;
  const company = entity === "company";
  const supported = company || entity === "proprietor";
  const identityAction = "Correct the legal identity or provide matching PAN and entity evidence.";
  record("entity-type", supported ? "passed" : "missing", supported ? "The business type is supported by the demo policy." : "The business type needs confirmation.",
    [{ kind: "submitted", field: "entityType" }], supported ? undefined : "Confirm the business type.");
  const pan = value("pan", "pan");
  const legalName = value("legalName", "pan");
  const panValid = format("pan", "pan", pan, panPattern.test(pan) && (company ? pan[3] === "C" : pan[3] === "P"), identityAction);
  const panMatches = compare("pan", "pan", pan, identityAction);
  const legalMatches = compare("legalName", "pan", legalName, identityAction);

  const cin = value("cin", "company");
  if (company) {
    format("cin", "company", cin, cinPattern.test(cin), identityAction);
    compare("cin", "company", cin, identityAction);
    compare("legalName", "company", legalName, identityAction, "company-name-evidence");
  }

  const identity = panValid ? syntheticReferences.identity(pan) : undefined;
  const tradeName = value("tradeName", "trade");
  const distinctTrade = entity === "proprietor" && tradeName && !sameFieldValue("legalName", tradeName, legalName);
  let tradeSupported = false;
  if (distinctTrade) {
    const tradeMatches = compare("tradeName", "trade", tradeName, "Provide evidence linking the trading name to the proprietor.");
    const ownerMatches = compare("legalName", "trade", legalName, "Provide evidence linking the trading name to the proprietor.", "trade-owner-evidence");
    tradeSupported = tradeMatches && ownerMatches && sameFieldValue("tradeName", identity?.tradeName ?? "", tradeName);
  }
  const identityMatches = !!identity && identity.entityType === entity &&
    sameFieldValue("legalName", legalName, identity.legalName) && (!company || identity.cin === cin);
  if (panValid) {
    record("identity-reference", !identity ? "unavailable" : identityMatches ? "passed" : "mismatched",
      !identity ? "The synthetic identity lookup could not verify the PAN." : identityMatches ? "The synthetic identity record agrees with the application." : "The synthetic identity record differs from the application.",
      [...sources("pan", "pan"), synthetic(identity?.id ?? "identity-lookup", "Simulated identity verification")], identityMatches ? undefined : identityAction);
  }

  const gstAction = "Provide the certificate for the intended invoicing registration or correct the invoicing details.";
  const gstStatus = revision.values.gstRegistered;
  if (gstStatus === "yes") {
    const gstin = value("gstin", "gst");
    const valid = format("gstin", "gst", gstin, validGstin(gstin), gstAction);
    compare("gstin", "gst", gstin, gstAction, "gst-invoicing-registration");
    compare("legalName", "gst", legalName, gstAction, "gst-legal-name");
    if (valid) {
      const entry = syntheticReferences.registration(gstin);
      const references = [...sources("gstin", "gst"), synthetic(entry?.id ?? "gst-lookup", "Simulated GST verification")];
      if (gstin.slice(2, 12) !== pan || (entry && entry.pan !== pan))
        record("gst-reference", "mismatched", "The intended GST registration does not match the supplier PAN.", references, gstAction);
      else if (!entry)
        record("gst-reference", "unavailable", "The intended registration could not be verified in the synthetic GST records.", references, gstAction);
      else if (!referenceDate || referenceDate < entry.effectiveFrom || (entry.effectiveUntil && referenceDate > entry.effectiveUntil))
        record("gst-reference", "mismatched", "The intended registration is outside its verified effective period.", references, gstAction);
      else
        record("gst-reference", "passed", "The intended GST registration is supported for this engagement date.", references);
    }
  } else if (gstStatus === "no") {
    const registrationEvidence = sources("gstin", "gst");
    const eligible = identityMatches && identity.unregisteredEligible === true && !registrationEvidence.length;
    record("gst-applicability", eligible ? "passed" : registrationEvidence.length ? "mismatched" : "unavailable",
      eligible ? "The synthetic engagement supports an unregistered supplier." : "GST non-registration remains unverified for this engagement.",
      [{ kind: "submitted", field: "gstRegistered" }, ...registrationEvidence, synthetic(identity?.id ?? "identity-lookup", "Simulated identity verification")],
      eligible ? undefined : "Confirm GST status and provide the applicable registration evidence.");
  } else {
    record("gst-applicability", "missing", "GST registration status is missing.", [], "Confirm whether the supplier is GST registered.");
  }

  const bankAction = "Provide a bank letter with the account holder, full account number, and IFSC.";
  const account = value("accountNumber", "bank");
  const ifsc = value("ifsc", "bank");
  const accountValid = format("accountNumber", "bank", account, /^\d+$/.test(account), bankAction);
  const ifscValid = format("ifsc", "bank", ifsc, ifscPattern.test(ifsc), bankAction);
  const accountMatches = compare("accountNumber", "bank", account, bankAction);
  const ifscMatches = compare("ifsc", "bank", ifsc, bankAction);
  if (accountValid && ifscValid && accountMatches && ifscMatches) {
    const bank = syntheticReferences.bank(ifsc, account);
    const holder = value("holder", "bank");
    const references = [
      ...sources("holder", "bank"), ...sources("accountNumber", "bank"), ...sources("ifsc", "bank"),
      synthetic(bank?.id ?? "bank-lookup", "Simulated bank verification"),
    ];
    if (!bank || bank.outcome === "unconfirmed") {
      record("bank-beneficiary", "unavailable", "The bank evidence and simulated bank lookup do not confirm the account holder.", references, bankAction);
    } else {
      const related = sameFieldValue("holder", bank.holder, legalName) ||
        (tradeSupported && sameFieldValue("holder", bank.holder, tradeName));
      const agrees = (!holder || sameFieldValue("holder", bank.holder, holder)) &&
        evidence("holder", "bank").every((item) => sameFieldValue("holder", item.value, bank.holder));
      if (bank.outcome === "unrelated" && !bank.permittedBasis && !related && identityMatches && panMatches && legalMatches)
        record("bank-beneficiary", "blocked", "The simulated bank verification confirms an unrelated beneficiary with no permitted basis under the demo buyer policy.", references, "Provide a verified account belonging to the supplier.");
      else if (!related || !agrees)
        record("bank-beneficiary", "mismatched", "The confirmed beneficiary does not agree with the declared payee or supported supplier identity.", references, bankAction);
      else
        record("bank-beneficiary", "passed", "The simulated bank verification confirms the supplier as the beneficiary.", references);
    }
  }

  const blocker = findings.find((item) => item.result === "blocked");
  const unresolved = findings.find((item) => item.result !== "passed");
  const status = blocker ? "Rejected" : unresolved ? "Pending" : "Approved";
  if (status === "Approved")
    record("all-required-checks", "passed", "All applicable supplier, invoicing and bank checks passed.", []);
  return {
    status, rulesVersion, referenceVersion, referenceDate,
    primaryFindingId: (blocker ?? unresolved)?.id ?? "all-required-checks", findings,
  };
}
