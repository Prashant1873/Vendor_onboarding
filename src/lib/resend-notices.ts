import { validNoticeEmail } from "./notice-email";

export type NoticeEnvelope = { from: string; to: string[]; subject: string; text: string };
export type NoticeDelivery =
  | { kind: "accepted"; providerId: string }
  | { kind: "retryable" | "failed"; code: string };

export type NoticeTransport = {
  from: string;
  recipient: string;
  origin: string;
  send(message: NoticeEnvelope, key: string): Promise<NoticeDelivery>;
};

const api = "https://api.resend.com/emails";
export const noticeTimeoutMs = 4500;

export function permittedNoticeRecipient(recipient: unknown, transport: NoticeTransport | undefined): recipient is string {
  return typeof recipient === "string" && validNoticeEmail(recipient) &&
    recipient.toLowerCase() === transport?.recipient.toLowerCase();
}

export function resendTransport(
  env: Readonly<Record<string, string | undefined>> = process.env,
  sendRequest = fetch,
): NoticeTransport | undefined {
  const { RESEND_API_KEY: key, PS2_NOTICE_FROM: from, PS2_NOTICE_RECIPIENT: recipient, PS2_NOTICE_ORIGIN: originInput } = env;
  if (!key || !from || !recipient || !originInput || !validNoticeEmail(recipient)) return;
  let origin: URL;
  try { origin = new URL(originInput); } catch { return; }
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) return;
  return {
    from, recipient, origin: origin.origin,
    async send(message, idempotencyKey) {
      const signal = AbortSignal.timeout(noticeTimeoutMs);
      try {
        const response = await sendRequest(api, {
          method: "POST", redirect: "error", signal,
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
          body: JSON.stringify(message),
        });
        const body: { id?: unknown; name?: unknown } = await response.json().catch(() => ({}));
        if (response.ok && typeof body.id === "string" && body.id.length > 0 && body.id.length <= 160)
          return { kind: "accepted", providerId: body.id };
        if (response.ok) return { kind: "retryable", code: "invalid-provider-response" };
        if (response.status === 409 && body.name === "concurrent_idempotent_requests")
          return { kind: "retryable", code: "provider-request-in-progress" };
        if (response.status === 409) return { kind: "failed", code: "idempotency-conflict" };
        const code = `provider-http-${response.status}`;
        return response.status === 429 || response.status >= 500 ? { kind: "retryable", code } : { kind: "failed", code };
      } catch {
        return { kind: "retryable", code: signal.aborted ? "provider-timeout" : "provider-unreachable" };
      }
    },
  };
}
