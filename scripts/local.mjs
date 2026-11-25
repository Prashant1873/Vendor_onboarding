import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const mode = process.argv[2];
const origin = "http://127.0.0.1:3210";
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
  assert.ok(["dev", "e2e"].includes(mode));
  const children = new Set();
  function run(bin, args) {
    const child = spawn(process.execPath, [require.resolve(bin), ...args], {
      env,
      stdio: "inherit",
      detached: process.platform !== "win32",
    });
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
  const next = run("next/dist/bin/next", [
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3210",
  ]);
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
      process.exitCode = await run("@playwright/test/cli", [
        "test",
        "--workers=1",
      ]).done;
    }
  } finally {
    stop();
  }
}
