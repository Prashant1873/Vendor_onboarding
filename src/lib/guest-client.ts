"use client";
import { deleteApp, getApps, initializeApp, setLogLevel } from "firebase/app";
import {
  browserLocalPersistence,
  connectAuthEmulator,
  initializeAuth,
  signInAnonymously,
  type User,
} from "firebase/auth";

const config = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
};
export const browserRecovery =
  "Use an up-to-date browser with site storage enabled to open this demo";
let bootstrap: Promise<User> | undefined;
function writable() {
  try {
    const key = "ps2-storage-check";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
async function restore(locked: boolean) {
  setLogLevel("silent");
  const app =
    getApps().find((app) => app.name === "ps2-browser") ??
    initializeApp(config, "ps2-browser");
  try {
    const auth = initializeAuth(app, { persistence: browserLocalPersistence });
    const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
    if (emulator) {
      if (
        config.projectId !== "demo-ps2" ||
        emulator !== "http://127.0.0.1:9099"
      )
        throw Error("Invalid local configuration");
      connectAuthEmulator(auth, emulator, { disableWarnings: true });
    }
    await auth.authStateReady();
    if (auth.currentUser?.isAnonymous) return auth.currentUser;
    if (!locked || !writable()) throw Error(browserRecovery);
    return (await signInAnonymously(auth)).user;
  } catch (error) {
    await deleteApp(app);
    throw error;
  }
}
export function getGuestUser(): Promise<User> {
  if (!bootstrap) {
    const open = async () => {
      if (!navigator.locks) return restore(false);
      let acquired = false;
      try {
        return await navigator.locks.request(
          "ps2-firebase-guest:" + config.projectId,
          () => {
            acquired = true;
            return restore(true);
          },
        );
      } catch (error) {
        if (!acquired) return restore(false);
        throw error;
      }
    };
    bootstrap = open().catch((error) => {
      bootstrap = undefined;
      throw error;
    });
  }
  return bootstrap;
}
export class SessionExpiredError extends Error {}
export async function guestFetch(path: string, init: RequestInit = {}) {
  const target = new URL(path, location.origin);
  if (
    !path.startsWith("/api/") ||
    target.origin !== location.origin ||
    !target.pathname.startsWith("/api/")
  )
    throw Error("Invalid API path");
  const user = await getGuestUser();
  for (const refresh of [false, true]) {
    const headers = new Headers(init.headers);
    try {
      headers.set(
        "Authorization",
        "Bearer " + (await user.getIdToken(refresh)),
      );
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (
        [
          "auth/user-disabled",
          "auth/user-not-found",
          "auth/user-token-expired",
          "auth/invalid-user-token",
        ].includes(code ?? "")
      )
        throw new SessionExpiredError();
      throw error;
    }
    const result = await fetch(target, {
      ...init,
      headers,
      cache: "no-store",
      redirect: "error",
    });
    if (result.status !== 401 || refresh) return result;
  }
  throw new SessionExpiredError();
}
