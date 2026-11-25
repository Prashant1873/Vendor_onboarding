# PS-2 Vendor Onboarding

Phase 1 gives each browser a private Firebase guest identity. Open the Vendor Portal to start or continue a draft. Procurement can inspect that browser’s case through its case link. Its landing page lists a submitted case once one exists. Phase 2 adds document intake.

## Local development

Use Node 22, npm, Java 21 and a modern browser on HTTPS or loopback with Web Locks and writable first-party storage. A restored guest can continue when coordination is unavailable. A fresh browser without coordination gets a recovery message.

```sh
npm ci
npx --no-install playwright install chromium
npm run dev:local
```

Open http://127.0.0.1:3210. This command starts Next.js plus the Auth (9099), Firestore (8080) and Storage (9199) emulators on loopback for project `demo-ps2`. Both portals share the browser’s identity. Use an isolated browser context for a separate guest. Restarting the local emulators clears fixture data.

Run these commands separately so each emulator suite can claim its ports.

```sh
npm run check:local
npm run test:runtime
npm run test:foundation
npm run lint
npm run typecheck
npm run build
```

`npm run dev` runs Next.js alone with supplied configuration. The local runner sets the public web API key and project, Auth emulator URL, server project and bucket. npm reports Node engine warnings for transitive Firebase modules in the approved dependency set. The browser suite uses Chromium.

## Cloud Run image smoke test

The public web project and API key are build settings. Match the runtime project to the build. The server reads `PS2_FIREBASE_PROJECT_ID` and `PS2_STORAGE_BUCKET` and uses Application Default Credentials. The image sets `PS2_APP_ENV=cloud`, binds to all interfaces and accepts the assigned `PORT`. Cloud Run rejects emulator settings. Production provisioning in Phase 5 enables Firebase anonymous sign-in, deploys the checked-in deny-all client rules, and grants the runtime service account private bucket read access and signing permissions.

```sh
docker build --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=ps2-cloud-test --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=cloud-smoke-web-key -t ps2-foundation .
docker run --rm -p 127.0.0.1:8087:8087 -e PORT=8087 -e PS2_FIREBASE_PROJECT_ID=ps2-cloud-test -e PS2_STORAGE_BUCKET=ps2-cloud-test.appspot.com ps2-foundation
```

With the image running, request `http://127.0.0.1:8087/vendor` and `/api/vendor/draft`. Expected statuses are 200 and 401 respectively. To exercise a local production build with the same non-secret build settings, run `node scripts/standalone-smoke.mjs`.

