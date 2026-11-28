import type { Page } from "@playwright/test";
import { sampleFolders, samplePdf, sampleReplacement } from "../src/lib/sample-evidence";
import { bankLetter, decisionFixtures, legalName, otherGstin } from "./decision-fixtures";
import { scannedPdf } from "./intake-fixture";
import type { Upload } from "./release-browser";

export const fixtureVersion = "ps2-release-v1";
export const nativeFiles = sampleFolders[0].map(({ name, lines }) => pdf(name, lines));
export const correctedFile = pdf(sampleReplacement.name, sampleReplacement.lines);

export const releaseCases = {
  "happy path": { expected: decisionFixtures.complete.expected, file: "PAN card.pdf" },
  "browser OCR": { expected: decisionFixtures.complete.expected, file: "Bank scan.pdf" },
  "recoverable scan": { expected: decisionFixtures.recoveredScan.expected, file: "Bank scan.pdf" },
  "unreadable scan": { expected: decisionFixtures.unreadableScan.expected, file: "Bank scan.pdf" },
  "missing holder correction": { expected: decisionFixtures.missingBeneficiary.expected, file: "Cancelled cheque.pdf" },
  "wrong GST registration": { expected: decisionFixtures.wrongRegistration.expected, file: "GST REG-06.pdf", gstin: otherGstin },
  "unrelated beneficiary": { expected: decisionFixtures.unrelatedBeneficiary.expected, file: "Unrelated bank letter.pdf" },
  "Gemini grounding": { expected: decisionFixtures.complete.expected, file: "Account title letter.pdf" },
} as const;
export type ReleaseCase = keyof typeof releaseCases;

function pdf(name: string, lines: string[]): Upload {
  return { name, mimeType: "application/pdf", buffer: Buffer.from(samplePdf(lines)) };
}

async function rasterBank(page: Page, variant: "browser OCR" | "recoverable scan" | "unreadable scan") {
  const large = variant === "recoverable scan";
  // The original crosses the PDF.js image pixel limit while retaining legible print on a letter-size page.
  const width = large ? 4200 : 1280;
  const height = large ? 4200 : 560;
  const lines = variant === "unreadable scan" ? [] : bankLetter;
  const jpeg = await page.evaluate(({ width, height, large, lines }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "black";
    ctx.font = `${large ? 130 : 36}px Arial`;
    lines.forEach((line, index) => ctx.fillText(line, large ? 320 : 48, large ? 520 + index * 280 : 84 + index * 78));
    return canvas.toDataURL("image/jpeg", 0.93).split(",")[1];
  }, { width, height, large, lines });
  const buffer = scannedPdf(Buffer.from(jpeg, "base64"), width, height, 1, large ? { width: 612, height: 792 } : undefined);
  return { name: "Bank scan.pdf", mimeType: "application/pdf", buffer };
}

export async function releaseFiles(page: Page, scenario: ReleaseCase): Promise<Upload[]> {
  const company = nativeFiles.slice(0, 3);
  switch (scenario) {
    case "browser OCR":
    case "recoverable scan":
    case "unreadable scan":
      return [...company, await rasterBank(page, scenario)];
    case "missing holder correction":
      return [...company, pdf(releaseCases[scenario].file, decisionFixtures.missingBeneficiary.documents[3])];
    case "unrelated beneficiary":
      return [...company, pdf(releaseCases[scenario].file, decisionFixtures.unrelatedBeneficiary.documents[3])];
    case "Gemini grounding":
      return [...company, pdf(releaseCases[scenario].file, sampleReplacement.lines.map((line) =>
        line === `Account Holder: ${legalName}` ? `Account Title: ${legalName}` : line))];
    default:
      return nativeFiles;
  }
}
