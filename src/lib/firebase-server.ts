import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

const localHosts = {
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: "http://127.0.0.1:9099",
};
export function resolveServerFirebaseMode(
  env = process.env,
  browserProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
) {
  const projectId = env.PS2_FIREBASE_PROJECT_ID;
  const storageBucket = env.PS2_STORAGE_BUCKET;
  if (!projectId || projectId !== browserProject || !storageBucket)
    throw Error("Firebase configuration unavailable");
  if (
    env.PS2_APP_ENV === "local" &&
    !env.K_SERVICE &&
    projectId === "demo-ps2" &&
    storageBucket === "demo-ps2.appspot.com" &&
    Object.entries(localHosts).every(([key, value]) => env[key] === value) &&
    (!env.STORAGE_EMULATOR_HOST ||
      env.STORAGE_EMULATOR_HOST === "http://127.0.0.1:9199")
  ) {
    return { mode: "local" as const, projectId, storageBucket };
  }
  if (
    env.PS2_APP_ENV !== "cloud" ||
    projectId.startsWith("demo-") ||
    [...Object.keys(localHosts), "STORAGE_EMULATOR_HOST"].some(
      (key) => env[key] !== undefined,
    ) ||
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL
  )
    throw Error("Firebase configuration unavailable");
  return { mode: "cloud" as const, projectId, storageBucket };
}
export function getFirebaseServices() {
  const config = resolveServerFirebaseMode();
  const app =
    getApps().find((app) => app.name === "ps2-server") ??
    initializeApp(
      {
        projectId: config.projectId,
        storageBucket: config.storageBucket,
        ...(config.mode === "cloud"
          ? { credential: applicationDefault() }
          : {}),
      },
      "ps2-server",
    );
  return {
    ...config,
    auth: getAuth(app),
    db: getFirestore(app),
    bucket: getStorage(app).bucket(),
  };
}
export class UnauthorizedError extends Error {}
export class CaseUnavailableError extends Error {}
const invalidAuth = new Set([
  "auth/argument-error",
  "auth/invalid-id-token",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/user-disabled",
  "auth/user-not-found",
]);
export async function verifyGuest(request: Request) {
  const token = /^Bearer ([^\s]+)$/i.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (!token) throw new UnauthorizedError();
  try {
    const claims = await getFirebaseServices().auth.verifyIdToken(token, true);
    if (claims.firebase.sign_in_provider !== "anonymous")
      throw new UnauthorizedError();
    return claims.uid;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      invalidAuth.has(String(error.code))
    )
      throw new UnauthorizedError();
    throw error;
  }
}
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Authorization",
};
export function privateJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: privateHeaders });
}
export function privateError(error: unknown) {
  if (error instanceof UnauthorizedError)
    return privateJson({ error: "unauthorized" }, 401);
  if (error instanceof CaseUnavailableError)
    return privateJson({ error: "not_found" }, 404);
  return privateJson({ error: "unavailable" }, 503);
}
export async function withGuest(
  request: Request,
  action: (uid: string) => Promise<Response>,
) {
  try {
    return await action(await verifyGuest(request));
  } catch (error) {
    return privateError(error);
  }
}
