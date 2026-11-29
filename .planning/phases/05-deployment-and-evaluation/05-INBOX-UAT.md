# Controlled inbox verification

On 29 November 2026, the same demo image ran with Resend enabled for the controlled mailbox on the temporary `ps2-vendor-notice-uat` revision. The main evaluator route kept outbound email disabled. The test used the Resend onboarding sender and the account owner’s connected Gmail inbox. The runtime loaded a pinned Secret Manager version.

| Case | Saved status | Resend reference hash | Provider response | Gmail arrival relative to decision | Result |
| --- | --- | --- | --- | --- | --- |
| Cancelled cheque lacks holder | Pending | `1065d9f71d0b` | 176 ms | About 0.3 s | Pass |
| GST certificate differs from invoicing declaration | Pending | `f169b48a399a` | 126 ms | Same second | Pass |
| Simulated bank confirms unrelated beneficiary | Rejected | `c803d7012f3e` | 275 ms | About 0.6 s | Pass |

The Firestore decision preceded provider acceptance by 286 ms, 198 ms and 354 ms respectively. Gmail independently showed all three messages in the controlled inbox. Gmail’s arrival timestamps have one-second precision, so the same-second result is reported without subsecond accuracy. Provider p95 was 275 ms across three attempts, within the 5-second target. All receipts were within 60 seconds. The verification excluded mailbox details, complete case links, and provider identifiers from retained public evidence.

Each message matched the origin, intended recipient, subject, saved status, reason, and next action. The plain-text messages carried no attachments or unmasked PAN, GSTIN, or bank account numbers. Each matching link opened its own case in the original browser and showed the unavailable state in a fresh browser. Two replays per notice returned the same acceptance, with one provider attempt and one Gmail receipt per case. Correcting the cheque produced a new Approved revision and no new notice. A separate fresh Approved case also produced no notice. The emulator suite covers retry, timeout, claim exclusivity and stale-notice suppression.

The temporary notice and model-disabled routes were removed, and the bucket CORS was returned to the stable evaluator origin. The test Resend secret version was disabled after the controlled sends. The public evaluator route uses in-app correction notices.
