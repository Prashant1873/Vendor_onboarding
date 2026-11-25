import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolveServerFirebaseMode } from "../src/lib/firebase-server.ts";
const cloud = {
  PS2_APP_ENV: "cloud",
  PS2_FIREBASE_PROJECT_ID: "ps2-cloud-test",
  PS2_STORAGE_BUCKET: "ps2-cloud-test.appspot.com",
};
const local = {
  PS2_APP_ENV: "local",
  PS2_FIREBASE_PROJECT_ID: "demo-ps2",
  PS2_STORAGE_BUCKET: "demo-ps2.appspot.com",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: "http://127.0.0.1:9099",
};
test("local requires all loopback endpoints and demo configuration", () => {
  assert.equal(resolveServerFirebaseMode(local, "demo-ps2").mode, "local");
  for (const key of Object.keys(local))
    assert.throws(() =>
      resolveServerFirebaseMode({ ...local, [key]: "elsewhere" }, "demo-ps2"),
    );
  assert.throws(() =>
    resolveServerFirebaseMode({ ...local, K_SERVICE: "service" }, "demo-ps2"),
  );
});
test("cloud requires matching projects and refuses emulator signals", () => {
  assert.equal(
    resolveServerFirebaseMode(cloud, "ps2-cloud-test").mode,
    "cloud",
  );
  for (const key of [
    ...Object.keys(local).filter((k) => k.includes("EMULATOR")),
    "STORAGE_EMULATOR_HOST",
  ])
    assert.throws(() =>
      resolveServerFirebaseMode(
        { ...cloud, [key]: "127.0.0.1" },
        "ps2-cloud-test",
      ),
    );
  for (const key of Object.keys(cloud))
    assert.throws(() =>
      resolveServerFirebaseMode(
        { ...cloud, [key]: undefined },
        "ps2-cloud-test",
      ),
    );
  assert.throws(() => resolveServerFirebaseMode(cloud, "different-project"));
  assert.throws(() =>
    resolveServerFirebaseMode(
      { ...cloud, PS2_FIREBASE_PROJECT_ID: "demo-test" },
      "demo-test",
    ),
  );
});
test("production Admin rejects a real unsigned emulator ID token", async () => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  const result = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );
  assert.equal(result.status, 200);
  const { idToken } = await result.json();
  const env = {
    ...process.env,
    ...cloud,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "ps2-cloud-test",
  };
  for (const key of Object.keys(env))
    if (
      key.includes("EMULATOR") ||
      key === "FIREBASE_CONFIG" ||
      key === "GCLOUD_PROJECT"
    )
      delete env[key];
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from 'node:assert/strict';
    import {readFileSync} from 'node:fs';
    import {getFirebaseServices} from './src/lib/firebase-server.ts';
    const auth=getFirebaseServices().auth;
    await assert.rejects(auth.verifyIdToken(readFileSync(0,'utf8'),true), e=>e.code==='auth/argument-error' && /no "kid" claim|incorrect algorithm/.test(e.message));
  `,
    ],
    { env, input: idToken, encoding: "utf8", timeout: 20000 },
  );
  assert.equal(child.status, 0, child.stderr);
});
