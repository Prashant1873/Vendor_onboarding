# API Coverage — Firebase Auth, Firestore and private Cloud Storage

| capability | decision | reason |
| --- | --- | --- |
| Firebase Auth anonymous sign-in, browser-local persistence and ID token refresh | INTEGRATE | D-01 and D-02. Browser SDK only, with a common bootstrap for both workspaces. |
| Firebase Admin ID token verification and revocation checks | INTEGRATE | Verified UID is the sole guest ownership authority on each protected request. |
| Auth emulator and Cloud Run configuration isolation | INTEGRATE | Emulator tokens stay in local development and verification. Cloud uses the configured Firebase project. |
| Other Firebase Auth providers and account management | OPT-OUT | D-01 and D-02 establish a shared guest session without email/password, OAuth, phone, linking, sign-out, session cookies, or custom claims. The controlled email workflow uses Resend in Phase 4. |
| Firestore owner checks, draft transaction and submitted case query | INTEGRATE | This delivers session-private draft persistence and the read-only entry. |
| Firestore backend reads of case-scoped run and file records | INTEGRATE | Both nested lookups check the owning case. |
| Firestore browser reads/writes, real-time subscriptions and browser offline data | OPT-OUT | Case data is reached through protected first-party routes. Live run data belongs to later phases. |
| Private Storage emulator reads and cloud V4 read signing | INTEGRATE | Phase 1 verifies the real owner boundary locally and exercises the authorization-first signing contract. Phase 5 proves cloud IAM against the live bucket. |
| Storage browser read/upload access through Firebase rules or public URLs | OPT-OUT | Phase 1 exposes file access through a protected server route. Phase 2 adds case-authorised upload and source-document handling. |
| Revision, run, and file mutation and evidence upload | OPT-OUT | Phase 1 creates a draft. Evidence upload and immutable revisions start in Phase 2. Replacement and cleanup follow the relevant evidence lifecycle. |

## Planning source audit

| Source | Item | Coverage |
| --- | --- | --- |
| GOAL | Single TypeScript app shell and role-scoped demo workspace | 01-01 and 01-02 establish and prove the app, 01-03 delivers owned workspace paths, 01-04 delivers the shared shell, and 01-05 connects both views from welcome. |
| REQ | BASE-01 | 01-01 local setup, 01-02 browser-to-Firestore tracer and Cloud Run image contract. |
| REQ | AUTH-01 | 01-02 guest Firebase identity, 01-03 simultaneous cross-role entry with a single verified UID, and 01-05 the exact welcome actions per D-01. |
| REQ | AUTH-02 | 01-02 immutable owner and idempotent draft, 01-03 case, run and file guards, two isolated contexts, unavailable links and read-only procurement. |
| REQ | UI-01 | 01-04 typography, palette, Watermelon UI controls and shared responsive shell. 01-05 welcome and Canvas UI illustration. |
| RESEARCH | Phase research | Disabled. Targeted verification uses official Firebase, Next.js and component documentation. Package verification uses the GSD checkpoint in 01-01. |
| CONTEXT | D-01 | 01-02 and 01-03 direct guest entry, 01-05 guest welcome controls. |
| CONTEXT | D-02 | 01-02 and 01-03 shared Firebase identity, persistent ownership and backend guards. |
| CONTEXT | D-03 | 01-03 generic case-link handling and 01-04 shared visual treatment. |
| CONTEXT | D-04 | 01-05 welcome composition, guest-access note and static illustration fallback. |
| CONTEXT | D-05 | 01-02 draft start and continuation, 01-03 procurement entry, 01-04 shared role layouts. |
| CONTEXT | D-06 | 01-03 and 01-04 reach the saved draft and preserve the document-first handoff and exact Phase 2 labels. Detailed intake and the synthetic chooser are scoped in the Phase 2 Handoff. |

The spec-less edge probe flagged BASE-01 and AUTH-01 as unclassified, AUTH-02 for concurrency, and UI-01 for idempotency and concurrency. Plans surface all four pending classifications as assumptions and attach executable predicates for the planned interpretation. Prohibition recall routed ordinary security requirements to the STRIDE registers. One demo transparency concern remains flagged in 01-04.
