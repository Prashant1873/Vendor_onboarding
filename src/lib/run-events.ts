export type RunEvidenceTarget = { fileId: string; generation: string; page: number };

export type RunEvent = {
  id: string;
  label: string;
  outcome: string;
  at?: number;
  durationMs?: number;
  reason?: string;
  attempt?: number;
  tokens?: number | "unknown";
  evidence?: RunEvidenceTarget;
};

export const recoveryToolLabels = {
  "document-ai": "Document AI",
  "gemini-count": "Gemini token count",
  gemini: "Gemini",
} as const;

export function eventTime(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function")
    return value.toMillis();
}

export type BrowserTiming = { startedAt: number; durationMs: number };

export function browserTiming(startedAt: number, started: number): BrowserTiming {
  return { startedAt, durationMs: Math.round(performance.now() - started) };
}

export function parseBrowserTiming(value: unknown): BrowserTiming | undefined {
  if (!value || typeof value !== "object" || !("startedAt" in value) || !("durationMs" in value)) return;
  const { startedAt, durationMs } = value;
  if (typeof startedAt === "number" && Number.isSafeInteger(startedAt) && startedAt > 0 &&
      Math.abs(startedAt - Date.now()) < 86_400_000 &&
      typeof durationMs === "number" && Number.isSafeInteger(durationMs) && durationMs >= 0 && durationMs <= 120_000)
    return { startedAt, durationMs };
}
