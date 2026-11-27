import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const mode = process.argv[2];
const perf = mode === "perf";
const port = perf ? Number(process.env.PS2_PERF_PORT ?? 3210) : 3210;
assert.ok(Number.isSafeInteger(port) && port > 1023 && port < 65536);
const origin = `http://127.0.0.1:${port}`;
const project = "demo-ps2";
const endpoints = {
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
};
for (const [key, expected] of Object.entries(endpoints))
  assert.equal(process.env[key], expected, key);
assert.equal(process.env.GCLOUD_PROJECT, project);
const env = {
  ...process.env,
  PS2_APP_ENV: "local",
  PS2_FIREBASE_PROJECT_ID: project,
  PS2_STORAGE_BUCKET: project + ".appspot.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
  NEXT_PUBLIC_FIREBASE_API_KEY: "fake-api-key",
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: "http://127.0.0.1:9099",
  PS2_TEST_ORIGIN: origin,
  NEXT_TELEMETRY_DISABLED: "1",
};
delete env.PS2_PERF_TRACE;
delete env.PS2_PERF_RECOVERY;

if (mode === "smoke") {
  for (const host of Object.values(endpoints))
    await fetch("http://" + host, { signal: AbortSignal.timeout(5000) });
  const response = await fetch(
    "http://" +
      endpoints.FIRESTORE_EMULATOR_HOST +
      "/v1/projects/demo-ps2/databases/(default)/documents/cases/probe",
  );
  assert.equal(response.status, 403);
  console.log(
    "Auth, Firestore and Storage reachable. Firestore denied the unauthenticated read.",
  );
} else {
  assert.ok(["dev", "e2e", "perf"].includes(mode));
  const traceDir = perf ? mkdtempSync(join(tmpdir(), "ps2-perf-")) : undefined;
  const traceFile = traceDir && join(traceDir, "spans.jsonl");
  if (traceFile) env.PS2_PERF_TRACE = "1";
  const children = new Set();
  function run(bin, args, collectTrace = false, childEnv = env) {
    const child = spawn(process.execPath, [require.resolve(bin), ...args], {
      env: childEnv,
      stdio: collectTrace ? ["inherit", "pipe", "inherit"] : "inherit",
      detached: process.platform !== "win32",
    });
    if (collectTrace && child.stdout) {
      createInterface({ input: child.stdout }).on("line", (line) => {
        const prefix = "PS2_PERF_SPAN ";
        if (line.startsWith(prefix)) appendFileSync(traceFile, line.slice(prefix.length) + "\n");
        else console.log(line);
      });
    }
    children.add(child);
    const done = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code) => {
        children.delete(child);
        resolve(code ?? 1);
      });
    });
    return { child, done };
  }
  function stop() {
    for (const child of children) {
      if (process.platform === "win32")
        spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
          stdio: "ignore",
        });
      else {
        try {
          process.kill(-child.pid, "SIGTERM");
        } catch {}
      }
    }
  }
  process.on("SIGINT", () => {
    stop();
    process.exit(130);
  });
  process.on("SIGTERM", () => {
    stop();
    process.exit(143);
  });
  const serverEnv = perf ? { ...env, PS2_PERF_RECOVERY: "1" } : env;
  const started = performance.now();
  const next = run("next/dist/bin/next", [
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ], perf, serverEnv);
  try {
    if (mode === "dev") process.exitCode = await next.done;
    else {
      const deadline = Date.now() + 120000;
      while (true) {
        if (next.child.exitCode !== null || Date.now() >= deadline)
          throw Error("Vendor page failed to start");
        const response = await fetch(origin + "/vendor", {
          signal: AbortSignal.timeout(5000),
        }).catch(() => null);
        if (response?.ok) break;
        await delay(300);
      }
      const testEnv = traceFile ? {
        ...env,
        PS2_PERF_TRACE: traceFile,
        PS2_PERF_READY_MS: String(Math.round(performance.now() - started)),
      } : env;
      process.exitCode = await run("@playwright/test/cli", [
        "test",
        "--workers=1",
        ...(perf ? ["tests/performance.spec.ts"] : ["--grep-invert", "@performance"]),
      ], false, testEnv).done;
    }
  } finally {
    stop();
    if (traceFile) rmSync(traceFile, { force: true });
    if (traceDir) rmdirSync(traceDir);
  }
}
