// These documents contain fictional data and are never used as registry results.
export type SampleEvidence = { name: string; lines: string[] };

const company = [
  {
    name: "PAN card.pdf",
    lines: [
      "PAN Card",
      "Name: Marigold Components Private Limited",
      "PAN: AABCM1234F",
    ],
  },
  {
    name: "Certificate of incorporation.pdf",
    lines: [
      "Certificate of Incorporation",
      "Name of Company: Marigold Components Private Limited",
      "CIN: U12345MH2024PTC123456",
      "Date of Incorporation: 2024-03-14",
    ],
  },
  {
    name: "GST REG-06.pdf",
    lines: [
      "GST REG-06",
      "Legal Name: Marigold Components Private Limited",
      "GSTIN: 27AABCM1234F1ZX",
      "Effective Date: 2024-06-01",
    ],
  },
];
const proprietor = [
  {
    name: "PAN allotment.pdf",
    lines: [
      "PAN Allotment",
      "Status: Individual",
      "Name: Mira Kaul",
      "PAN: ABAPK1234Q",
    ],
  },
  {
    name: "Udyam registration.pdf",
    lines: [
      "Udyam Registration",
      "Name of Enterprise: Pebble Workshop",
      "Proprietor Name: Mira Kaul",
    ],
  },
  {
    name: "Bank letter.pdf",
    lines: [
      "Bank Letter",
      "Account Holder: Mira Kaul",
      "Account Number: 120100000222",
      "IFSC: TEST0000002",
      "Issue Date: 2026-10-20",
    ],
  },
];

export const sampleFolders = [
  [
    ...company,
    {
      name: "Bank letter.pdf",
      lines: [
        "Bank Letter",
        "Account Holder: Marigold Components Private Limited",
        "Account Number: 120100000111",
        "IFSC: TEST0000001",
        "Issue Date: 2026-10-20",
      ],
    },
  ],
  proprietor,
  [
    ...company,
    {
      name: "Cancelled cheque.pdf",
      lines: [
        "Cancelled Cheque",
        "Account Number: 120100000333",
        "IFSC: TEST0000003",
      ],
    },
  ],
];

export const sampleReplacement: SampleEvidence = {
  name: "Bank letter for Vendor 3.pdf",
  lines: [
    "Bank Letter",
    "Account Holder: Marigold Components Private Limited",
    "Account Number: 120100000333",
    "IFSC: TEST0000003",
    "Issue Date: 2026-10-20",
  ],
};

export function samplePdf(lines: string[]) {
  const escape = (line: string) => line.replace(/[\\()]/g, "\\$&");
  const commands = [
    "BT /F1 21 Tf 64 730 Td 35 TL",
    ...[...lines, "Fictional evidence for the Talos demo"].map(
      (line) => `(${escape(line)}) Tj T*`,
    ),
    "ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`,
  ];
  const offsets = ["0000000000 65535 f \n"];
  let pdf = "%PDF-1.4\n";
  objects.forEach((object, index) => {
    offsets.push(`${String(pdf.length).padStart(10, "0")} 00000 n \n`);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  return `${pdf}xref\n0 ${offsets.length}\n${offsets.join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
}
