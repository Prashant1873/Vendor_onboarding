export const referenceVersion = "ps2-fictional-v1";

type Identity = {
  id: string;
  entityType: "company" | "proprietor";
  legalName: string;
  legalAliases?: string[];
  cin?: string;
  tradeName?: string;
  unregisteredEligible?: boolean;
};

type Registration = {
  id: string;
  pan: string;
  effectiveFrom: string;
  effectiveUntil?: string;
};

type Bank = { id: string } & (
  | { outcome: "verified"; holder: string }
  | { outcome: "evidence-required"; holder: string }
  | { outcome: "unrelated"; holder: string; permittedBasis: boolean }
);

// The records represent fictional verification responses for the case study.
const identities = new Map<string, Identity>([
  [
    "AABCM1234F",
    {
      id: "identity-marigold",
      entityType: "company",
      legalName: "Marigold Components Private Limited",
      legalAliases: ["Marigold Components Pvt Ltd"],
      cin: "U12345MH2024PTC123456",
    },
  ],
  [
    "ABAPK1234Q",
    {
      id: "identity-pebble",
      entityType: "proprietor",
      legalName: "Mira Kaul",
      tradeName: "Pebble Workshop",
      unregisteredEligible: true,
    },
  ],
]);

const registrations = new Map<string, Registration>([
  [
    "27AABCM1234F1ZX",
    { id: "gst-marigold-mh", pan: "AABCM1234F", effectiveFrom: "2024-06-01" },
  ],
  [
    "29AABCM1234F1ZT",
    { id: "gst-marigold-ka", pan: "AABCM1234F", effectiveFrom: "2024-07-01" },
  ],
]);

const accounts = new Map<string, Bank>([
  [
    "TEST0000001/120100000111",
    {
      id: "bank-marigold",
      outcome: "verified",
      holder: "Marigold Components Private Limited",
    },
  ],
  [
    "TEST0000002/120100000222",
    { id: "bank-pebble", outcome: "verified", holder: "Mira Kaul" },
  ],
  [
    "TEST0000003/120100000333",
    {
      id: "bank-cheque-unconfirmed",
      outcome: "evidence-required",
      holder: "Marigold Components Private Limited",
    },
  ],
  [
    "TEST0000004/120100000444",
    {
      id: "bank-unrelated",
      outcome: "unrelated",
      holder: "Blue Iris Trading",
      permittedBasis: false,
    },
  ],
]);

export const syntheticReferences = {
  identity: (pan: string) => identities.get(pan),
  registration: (gstin: string) => registrations.get(gstin),
  bank: (ifsc: string, accountNumber: string) =>
    accounts.get(`${ifsc}/${accountNumber}`),
};
