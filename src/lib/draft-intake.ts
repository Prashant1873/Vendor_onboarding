import type { RunEvent } from "./run-events";

export const draftEventLimit = 48;
export const draftProgressInterval = 750;
const activeWindow = 60_000;

export const draftStages = ["reading", "pdf", "ocr", "text", "unreadable", "uploading", "ready", "failed"] as const;
export type DraftStage = typeof draftStages[number];
export type DraftUpdate = { id: string; job: string; stage: DraftStage; page?: number; fields?: number };
export type DraftEvent = DraftUpdate & { at: number };

export function activeDraftEvent(events: DraftEvent[], now = Date.now()) {
  const seen = new Set<string>();
  return events.toReversed().find(({ job, at, stage }) => {
    if (seen.has(job)) return false;
    seen.add(job);
    return now - at < activeWindow && stage !== "ready" && stage !== "failed";
  });
}

export function draftActivity(events: DraftEvent[], active = activeDraftEvent(events)) {
  if (active) {
    const { label, outcome } = draftRunEvent(active);
    return `${label} · ${outcome}`;
  }
  const latest = events.at(-1);
  if (latest?.stage === "failed") return "Vendor can retry the evidence";
  if (latest?.stage === "ready") return "Waiting for vendor review";
  return latest ? "Waiting for the vendor to continue" : "Waiting for evidence";
}

export function draftRunEvent(event: DraftEvent): RunEvent {
  const { id, stage, page, at, fields } = event;
  const label = ({
    reading: "Opening evidence",
    pdf: `PDF.js · Page ${page}`,
    ocr: `Browser OCR · Page ${page}`,
    text: `Page ${page}`,
    unreadable: `Page ${page}`,
    uploading: "Uploading evidence",
    ready: "Saved for review",
    failed: "Evidence needs attention",
  })[stage];
  const outcome = ({
    reading: "Started",
    pdf: "Reading embedded text",
    ocr: "Recognising text",
    text: "Text extracted",
    unreadable: "Text unreadable",
    uploading: "In progress",
    ready: `${fields ?? 0} ${(fields ?? 0) === 1 ? "field" : "fields"} identified`,
    failed: "Vendor can retry",
  })[stage];
  return { id, at, label, outcome };
}
