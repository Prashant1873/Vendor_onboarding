import {
  fields,
  normalizeField,
  sameFieldValue,
  type Candidate,
  type DocumentKind,
  type EvidenceDate,
  type IntakeField,
  type IntakeFile,
  type IntakeReview,
  type IntakeValues,
  type PageTranscript,
} from "./intake-model";
import { referenceVersion } from "./synthetic-references";

function hashText(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export const parserVersion = "ps2-parser-v1";
const parseCacheMaxEntries = 128;
const parseCacheTtlMs = 10 * 60 * 1000;

export type ParseCacheScope = {
  uid: string;
  caseId: string;
  parserVersion?: string;
  referenceVersion?: string;
  ttlMs?: number;
  now?: number;
};

export type ParseCacheStats = {
  hits: number;
  misses: number;
  evictions: number;
  size: number;
};

type ParsedPage = {
  kind?: DocumentKind;
  unreadable: boolean;
  unfamiliar: boolean;
  unfamiliarBankHolder: boolean;
  individual: boolean;
  candidates: Candidate[];
  dates: EvidenceDate[];
};

type CacheEntry = {
  value: ParsedPage;
  expiresAt: number;
};

const pageParseCache = new Map<string, CacheEntry>();
const cacheCounters = { hits: 0, misses: 0, evictions: 0 };

export function getParseCacheStats(): ParseCacheStats {
  return { ...cacheCounters, size: pageParseCache.size };
}

export function resetParseCache() {
  pageParseCache.clear();
  cacheCounters.hits = 0;
  cacheCounters.misses = 0;
  cacheCounters.evictions = 0;
}

const documentLabels = {
  pan: /(?:^\s*permanent account number\s*$|\bpan (?:card|allotment)\b)/im,
  company: /\b(?:certificate of incorporation|corporate identity number)\b/i,
  gst: /\b(?:gst reg[- ]?06|goods and services tax registration|gst registration certificate)\b/i,
  trade:
    /\b(?:udyam registration|shop and establishment|trade licen[cs]e|proprietorship declaration)\b/i,
  bank: /\b(?:bank (?:letter|certificate|account confirmation)|cancelled cheque|canceled cheque)\b/i,
};

const fieldLabels: Record<
  DocumentKind,
  Partial<Record<IntakeField, string>>
> = {
  pan: {
    pan: "PAN|Permanent Account Number",
    legalName: "Name|Legal Name|Name of Applicant",
  },
  company: {
    legalName: "Name of Company|Company Name|Legal Name",
    cin: "CIN|Corporate Identity Number",
  },
  gst: {
    gstin: "GSTIN|Registration Number",
    legalName: "Legal Name",
    tradeName: "Trade Name",
  },
  trade: {
    tradeName: "Trade Name|Name of Enterprise|Establishment Name",
    legalName: "Proprietor Name|Legal Name",
  },
  bank: {
    holder: "Account Holder(?: Name)?|Beneficiary Name",
    accountNumber: "Account (?:Number|No\\.?)|A/C (?:Number|No\\.?)",
    ifsc: "IFSC(?: Code)?",
  },
};

export function classifyEvidence(text: string) {
  return (Object.keys(documentLabels) as DocumentKind[]).find((kind) =>
    documentLabels[kind].test(text),
  );
}

const dateLabels = {
  company: { field: "incorporation-date", label: /^[ \t]*(?:date of incorporation|incorporation date)[ \t]*:[ \t]*(.*)$/gim },
  gst: { field: "gst-effective-date", label: /^[ \t]*(?:effective date|date of liability|valid from)[ \t]*:[ \t]*(.*)$/gim },
  bank: { field: "bank-issue-date", label: /^[ \t]*(?:issue date|date of issue|letter date)[ \t]*:[ \t]*(.*)$/gim },
} as const;

export function readEvidenceDates(file: IntakeFile, knownKind?: DocumentKind): EvidenceDate[] {
  const fileKind = knownKind ?? classifyEvidence(file.pages.map(({ text }) => text).join("\n"));
  return file.pages.flatMap(({ page, text, method, readable }) => {
    const kind = classifyEvidence(text) ?? fileKind;
    if (!readable || !kind || kind === "pan" || kind === "trade") return [];
    const { field, label } = dateLabels[kind];
    return Array.from(text.matchAll(label)).slice(0, 4).map(([, value]) => ({
      field, value: value.trim().slice(0, 40),
      source: { fileId: file.id, name: file.name, generation: file.generation, page, method },
    }));
  });
}

function parsePage(
  file: IntakeFile,
  page: PageTranscript,
  documentKind?: DocumentKind,
): ParsedPage {
  if (!page.readable) {
    return {
      unreadable: true,
      unfamiliar: false,
      unfamiliarBankHolder: false,
      individual: false,
      candidates: [],
      dates: [],
    };
  }
  const kind = classifyEvidence(page.text) ?? documentKind;
  if (!kind) {
    return {
      unreadable: false,
      unfamiliar: true,
      unfamiliarBankHolder: false,
      individual: false,
      candidates: [],
      dates: [],
    };
  }
  const unfamiliarBankHolder =
    kind === "bank" &&
    /^\s*(?:Account Title|Name on Account)\s*:/im.test(page.text);
  const individual =
    kind === "trade" ||
    (kind === "pan" &&
      /^\s*(?:Entity Type|Status)\s*:\s*(?:Individual|Sole Proprietor)\s*$/im.test(
        page.text,
      ));
  const candidates: Candidate[] = [];
  for (const [key, labels] of Object.entries(fieldLabels[kind])) {
    const field = key as IntakeField;
    const pattern = new RegExp(
      `^\\s*(?:${labels})[ \\t]*[:–-][ \\t]*([^\\r\\n]{1,160})`,
      "gim",
    );
    for (const match of Array.from(page.text.matchAll(pattern)).slice(0, 4)) {
      const value = normalizeField(field, match[1]);
      if (!value) continue;
      candidates.push({
        field,
        value,
        documentKind: kind,
        source: {
          fileId: file.id,
          name: file.name,
          generation: file.generation,
          page: page.page,
          method: page.method,
          excerpt: match[0].trim(),
        },
      });
    }
  }
  const dates = readEvidenceDates(
    { ...file, pages: [page] },
    kind,
  );
  return {
    kind,
    unreadable: false,
    unfamiliar: false,
    unfamiliarBankHolder,
    individual,
    candidates,
    dates,
  };
}

function parsePageScoped(
  file: IntakeFile,
  page: PageTranscript,
  documentKind: DocumentKind | undefined,
  scope?: ParseCacheScope,
  stats?: { hits: number; misses: number },
): ParsedPage {
  if (!scope?.uid || !scope.caseId || !/^\d+$/.test(file.generation)) {
    cacheCounters.misses++;
    if (stats) stats.misses++;
    return parsePage(file, page, documentKind);
  }
  const now = scope.now ?? Date.now();
  const ttlMs = scope.ttlMs ?? parseCacheTtlMs;
  const activeParser = scope.parserVersion ?? parserVersion;
  const activeReference = scope.referenceVersion ?? referenceVersion;
  const contentHash = hashText(`${file.name}\0${documentKind ?? ""}\0${page.text}`);
  const key = [
    scope.uid,
    scope.caseId,
    file.id,
    file.generation,
    page.page,
    page.method,
    page.readable ? "1" : "0",
    activeParser,
    activeReference,
    contentHash,
  ].join("|");
  const existing = pageParseCache.get(key);
  if (existing && existing.expiresAt > now) {
    pageParseCache.delete(key);
    pageParseCache.set(key, existing);
    cacheCounters.hits++;
    if (stats) stats.hits++;
    return existing.value;
  }
  if (existing) pageParseCache.delete(key);
  cacheCounters.misses++;
  if (stats) stats.misses++;
  const parsed = parsePage(file, page, documentKind);
  if (ttlMs > 0) {
    if (pageParseCache.size >= parseCacheMaxEntries) {
      const oldest = pageParseCache.keys().next().value;
      if (oldest !== undefined) {
        pageParseCache.delete(oldest);
        cacheCounters.evictions++;
      }
    }
    pageParseCache.set(key, { value: parsed, expiresAt: now + ttlMs });
  }
  return parsed;
}

export function deriveReview(
  files: IntakeFile[],
  edits: IntakeValues,
  version: number,
  scope?: ParseCacheScope,
  cacheStats?: { hits: number; misses: number },
): IntakeReview {
  const candidates: Candidate[] = [];
  const dates: EvidenceDate[] = [];
  const issues: IntakeReview["issues"] = [];
  const kinds = new Set<DocumentKind>();
  let individual = false;
  for (const file of files) {
    const documentKind = classifyEvidence(
      file.pages.map((page) => page.text).join("\n"),
    );
    for (const page of file.pages) {
      const parsed = parsePageScoped(file, page, documentKind, scope, cacheStats);
      if (parsed.unreadable) {
        issues.push({
          kind: "unreadable",
          fileId: file.id,
          page: page.page,
          message: `${file.name}, page ${page.page}, could not be read. Provide a clearer copy if needed.`,
        });
        continue;
      }
      if (parsed.unfamiliar || !parsed.kind) {
        issues.push({
          kind: "unfamiliar",
          fileId: file.id,
          page: page.page,
          message: `The layout of ${file.name}, page ${page.page}, is unfamiliar.`,
        });
        continue;
      }
      kinds.add(parsed.kind);
      if (parsed.unfamiliarBankHolder) {
        issues.push({
          kind: "unfamiliar",
          field: "holder",
          fileId: file.id,
          page: page.page,
          message: `${file.name}, page ${page.page}, uses an unfamiliar bank field label.`,
        });
      }
      individual ||= parsed.individual;
      candidates.push(...parsed.candidates);
      dates.push(...parsed.dates);
    }
  }

  const values: IntakeValues = {};
  if (kinds.has("company") && !individual) values.entityType = "company";
  if (!kinds.has("company") && individual) values.entityType = "proprietor";
  if (kinds.has("gst")) values.gstRegistered = "yes";
  for (const field of Object.keys(fields) as IntakeField[]) {
    const options = candidates.filter((candidate) => candidate.field === field);
    if (!options.length) continue;
    if (
      options.every((option) =>
        sameFieldValue(field, option.value, options[0].value),
      )
    )
      values[field] = options[0].value;
    else if (!edits[field])
      issues.push({
        kind: "conflicting",
        field,
        message: `Confirm ${fields[field].toLowerCase()}. The documents show different values.`,
      });
  }
  Object.assign(values, edits);

  const required = [
    {
      kind: "pan",
      label: "PAN card or allotment letter",
      present: kinds.has("pan"),
    },
    {
      kind: "bank",
      label: "Cancelled cheque or bank letter",
      present: kinds.has("bank"),
    },
  ];
  if (values.entityType === "company")
    required.push({
      kind: "company",
      label: "Certificate of incorporation",
      present: kinds.has("company"),
    });
  if (values.gstRegistered === "yes")
    required.push({
      kind: "gst",
      label: "GST REG-06 certificate",
      present: kinds.has("gst"),
    });
  if (
    values.entityType === "proprietor" &&
    values.tradeName &&
    !sameFieldValue("legalName", values.tradeName, values.legalName ?? "")
  ) {
    required.push({
      kind: "trade",
      label: "Supporting trade-name evidence",
      present: kinds.has("trade") || kinds.has("gst"),
    });
  }
  for (const evidence of required.filter((item) => !item.present)) {
    issues.push({
      kind: "missing-attachment",
      message: `Provide ${evidence.label.toLowerCase()}.`,
    });
  }
  const needed: IntakeField[] = [
    "legalName",
    "pan",
    "holder",
    "accountNumber",
    "ifsc",
    "entityType",
    "gstRegistered",
  ];
  if (values.entityType === "company") needed.push("cin");
  if (values.gstRegistered === "yes") needed.push("gstin");
  for (const field of needed) {
    if (!values[field] && !issues.some((issue) => issue.field === field)) {
      issues.push({
        kind: "missing-field",
        field,
        message:
          field === "holder" && kinds.has("bank")
            ? "The bank evidence does not show the account holder. Provide a bank letter that names the holder."
            : `Confirm ${fields[field].toLowerCase()} or provide supporting evidence.`,
      });
    }
  }
  return { version, files, edits, values, candidates, dates, issues, required };
}
