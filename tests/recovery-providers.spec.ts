import { expect, test } from "@playwright/test";
import { logRecoveryProviderError } from "../src/lib/intake-recovery";
import {
  cloudRecoveryProviders,
  RecoveryTimeout,
} from "../src/lib/recovery-providers";

const PROJECT_ID = "demo-ps2";
const PROCESSOR_VERSION =
  "projects/demo-ps2/locations/us/processors/abc123/processorVersions/pretrained-ocr-v2.0-2023-06-02";
const GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_LOCATION = "us-central1";

async function withProviderEnv<T>(run: () => Promise<T>): Promise<T> {
  const prevProcessor = process.env.PS2_DOCUMENT_AI_PROCESSOR_VERSION;
  const prevModel = process.env.PS2_GEMINI_MODEL;
  const prevLocation = process.env.PS2_GEMINI_LOCATION;
  const prevFetch = globalThis.fetch;
  const prevConsoleError = console.error;

  process.env.PS2_DOCUMENT_AI_PROCESSOR_VERSION = PROCESSOR_VERSION;
  process.env.PS2_GEMINI_MODEL = GEMINI_MODEL;
  process.env.PS2_GEMINI_LOCATION = GEMINI_LOCATION;

  try {
    return await run();
  } finally {
    if (prevProcessor === undefined) {
      delete process.env.PS2_DOCUMENT_AI_PROCESSOR_VERSION;
    } else {
      process.env.PS2_DOCUMENT_AI_PROCESSOR_VERSION = prevProcessor;
    }
    if (prevModel === undefined) {
      delete process.env.PS2_GEMINI_MODEL;
    } else {
      process.env.PS2_GEMINI_MODEL = prevModel;
    }
    if (prevLocation === undefined) {
      delete process.env.PS2_GEMINI_LOCATION;
    } else {
      process.env.PS2_GEMINI_LOCATION = prevLocation;
    }
    globalThis.fetch = prevFetch;
    console.error = prevConsoleError;
  }
}

function ocrSuccessResponse(text = "PAN: ABCDE1234F") {
  return new Response(
    JSON.stringify({
      document: {
        text,
        pages: [
          {
            pageNumber: 1,
            layout: {
              textAnchor: {
                textSegments: [{ startIndex: "0", endIndex: String(text.length) }],
              },
            },
          },
        ],
      },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

test("result.ocr retries once after ~350ms on transient 429, 503, and socket errors", async () => {
  await withProviderEnv(async () => {
    const transientFailures: Array<() => never | Response> = [
      () => new Response("rate limited", { status: 429 }),
      () => new Response("unavailable", { status: 503 }),
      () => {
        throw new TypeError("fetch failed", {
          cause: Object.assign(new Error("socket hang up"), {
            code: "ECONNRESET",
          }),
        });
      },
      () => {
        throw new TypeError("fetch failed", {
          cause: Object.assign(new Error("connect ETIMEDOUT"), {
            code: "ETIMEDOUT",
          }),
        });
      },
    ];

    for (const failFirst of transientFailures) {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        if (calls === 1) return failFirst();
        return ocrSuccessResponse();
      }) as typeof fetch;

      const providers = cloudRecoveryProviders(
        PROJECT_ID,
        async () => "secret-token-123",
      );
      expect(providers.ocr).toBeDefined();

      const started = Date.now();
      const extracted = await providers.ocr!({
        bytes: Buffer.from("scan-bytes"),
        contentType: "application/pdf",
        page: 1,
      });
      const elapsed = Date.now() - started;

      expect(calls).toBe(2);
      expect(elapsed).toBeGreaterThanOrEqual(300);
      expect(extracted).toBe("PAN: ABCDE1234F");
    }
  });
});

test("result.ocr caps at 1 retry on repeated 503 and strips credentials and bodies from errors", async () => {
  await withProviderEnv(async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          error: "upstream failure",
          token: "secret-token-123",
          bodyLeak: "PAN: ABCDE1234F",
        }),
        { status: 503 },
      );
    }) as typeof fetch;

    const providers = cloudRecoveryProviders(
      PROJECT_ID,
      async () => "secret-token-123",
    );

    let caught: unknown;
    try {
      await providers.ocr!({
        bytes: Buffer.from("scan-bytes"),
        contentType: "application/pdf",
        page: 1,
      });
    } catch (error) {
      caught = error;
    }

    expect(calls).toBe(2);
    expect(caught).toBeInstanceOf(Error);
    const err = caught as Error;
    expect(err.message).toBe("Provider returned HTTP 503");
    expect(err.message).not.toContain("secret-token-123");
    expect(err.message).not.toContain("upstream failure");
    expect(err.message).not.toContain("ABCDE1234F");

    const sanitizedProviders = cloudRecoveryProviders(PROJECT_ID, async () => {
      throw Object.assign(new Error("Token refresh failed"), {
        cause: { code: "ECONNREFUSED" },
        config: { headers: { Authorization: "Bearer secret-token-123" } },
        response: { data: "sensitive-response-body" },
      });
    });

    let tokenError: unknown;
    try {
      await sanitizedProviders.ocr!({
        bytes: Buffer.from("scan-bytes"),
        contentType: "application/pdf",
        page: 1,
      });
    } catch (error) {
      tokenError = error;
    }

    expect(tokenError).toBeInstanceOf(Error);
    const clean = tokenError as Error & { config?: unknown; response?: unknown };
    expect(clean.message).toBe("Token refresh failed (ECONNREFUSED)");
    expect(clean.cause).toEqual({ code: "ECONNREFUSED" });
    expect(clean.config).toBeUndefined();
    expect(clean.response).toBeUndefined();
    expect(JSON.stringify(clean)).not.toContain("secret-token-123");
    expect(JSON.stringify(clean)).not.toContain("sensitive-response-body");
  });
});

test("result.ocr does not retry 4xx client errors or RecoveryTimeout", async () => {
  await withProviderEnv(async () => {
    for (const status of [400, 401, 403, 404]) {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        return new Response("client-error-body", { status });
      }) as typeof fetch;

      const providers = cloudRecoveryProviders(
        PROJECT_ID,
        async () => "secret-token-123",
      );

      await expect(
        providers.ocr!({
          bytes: Buffer.from("scan-bytes"),
          contentType: "application/pdf",
          page: 1,
        }),
      ).rejects.toThrow(`Provider returned HTTP ${status}`);
      expect(calls).toBe(1);
    }

    let timeoutCalls = 0;
    globalThis.fetch = (async () => {
      timeoutCalls += 1;
      throw new DOMException("Timed out", "TimeoutError");
    }) as typeof fetch;

    const providers = cloudRecoveryProviders(
      PROJECT_ID,
      async () => "secret-token-123",
    );

    let caughtTimeout: unknown;
    try {
      await providers.ocr!({
        bytes: Buffer.from("scan-bytes"),
        contentType: "application/pdf",
        page: 1,
      });
    } catch (error) {
      caughtTimeout = error;
    }

    expect(timeoutCalls).toBe(1);
    expect(caughtTimeout).toBeInstanceOf(RecoveryTimeout);
  });
});

test("result.model.count and result.model.generate never retry on 429 or 503", async () => {
  await withProviderEnv(async () => {
    const input = {
      text: "Vendor Document",
      fields: ["pan" as const],
      eligibleOcr: [],
    };

    for (const status of [429, 503]) {
      let countCalls = 0;
      globalThis.fetch = (async () => {
        countCalls += 1;
        return new Response("busy", { status });
      }) as typeof fetch;

      const countProviders = cloudRecoveryProviders(
        PROJECT_ID,
        async () => "secret-token-123",
      );
      expect(countProviders.model).toBeDefined();

      await expect(countProviders.model!.count(input)).rejects.toThrow(
        `Provider returned HTTP ${status}`,
      );
      expect(countCalls).toBe(1);

      let generateCalls = 0;
      globalThis.fetch = (async () => {
        generateCalls += 1;
        return new Response("busy", { status });
      }) as typeof fetch;

      const generateProviders = cloudRecoveryProviders(
        PROJECT_ID,
        async () => "secret-token-123",
      );

      await expect(generateProviders.model!.generate(input)).rejects.toThrow(
        `Provider returned HTTP ${status}`,
      );
      expect(generateCalls).toBe(1);
    }
  });
});

test("logRecoveryProviderError emits redacted JSON lines without payload, PII, or tokens", async () => {
  await withProviderEnv(async () => {
    const lines: string[] = [];
    console.error = (...args: unknown[]) => {
      lines.push(args.map((arg) => String(arg)).join(" "));
    };

    logRecoveryProviderError("document-ai", "timeout", new RecoveryTimeout());
    logRecoveryProviderError(
      "gemini-count",
      "failed",
      new Error("fetch failed (ECONNRESET)", {
        cause: {
          code: "ECONNRESET",
          headers: { Authorization: "Bearer secret-token-123" },
        },
      }),
    );
    logRecoveryProviderError(
      "gemini",
      "failed",
      new Error("Provider returned HTTP 503", {
        cause: { code: 503 },
      }),
    );
    logRecoveryProviderError("document-ai", "failed", {
      bytes: "JVBERi0xLjQK",
      text: "Sensitive PDF text",
      excerpt: "PAN: ABCDE1234F",
      email: "vendor@example.com",
      token: "secret-token-123",
    });

    expect(lines).toHaveLength(4);

    const parsed = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(parsed[0]).toEqual({
      provider: "document-ai",
      state: "timeout",
      message: "",
    });
    expect(Object.keys(parsed[0])).toEqual(["provider", "state", "message"]);

    expect(parsed[1]).toEqual({
      provider: "gemini-count",
      state: "failed",
      message: "fetch failed (ECONNRESET)",
      code: "ECONNRESET",
    });
    expect(Object.keys(parsed[1])).toEqual([
      "provider",
      "state",
      "message",
      "code",
    ]);
    expect(lines[1]).not.toContain("secret-token-123");

    expect(parsed[2]).toEqual({
      provider: "gemini",
      state: "failed",
      message: "Provider returned HTTP 503",
    });
    expect(Object.keys(parsed[2])).toEqual(["provider", "state", "message"]);

    expect(parsed[3]).toEqual({
      provider: "document-ai",
      state: "failed",
      message: "unknown",
    });
    expect(Object.keys(parsed[3])).toEqual(["provider", "state", "message"]);
    expect(lines[3]).not.toContain("JVBERi0xLjQK");
    expect(lines[3]).not.toContain("Sensitive PDF text");
    expect(lines[3]).not.toContain("ABCDE1234F");
    expect(lines[3]).not.toContain("vendor@example.com");
    expect(lines[3]).not.toContain("secret-token-123");
  });
});
