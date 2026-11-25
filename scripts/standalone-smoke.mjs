import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const env = {
  ...process.env,
  PS2_APP_ENV: "cloud",
  PS2_FIREBASE_PROJECT_ID: "ps2-cloud-test",
  PS2_STORAGE_BUCKET: "ps2-cloud-test.appspot.com",
  HOSTNAME: "0.0.0.0",
  PORT: "8087",
};
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  env,
  stdio: "inherit",
});
try {
  let status;
  for (let i = 0; i < 100 && server.exitCode === null; i++) {
    try {
      status = (await fetch("http://127.0.0.1:8087/vendor")).status;
      break;
    } catch {
      await delay(100);
    }
  }
  assert.equal(server.exitCode, null);
  assert.equal(status, 200);
  assert.equal(
    (await fetch("http://127.0.0.1:8087/api/vendor/draft")).status,
    401,
  );
  console.log("Standalone /vendor 200 and private draft 401 on port 8087.");
} finally {
  server.kill();
}
