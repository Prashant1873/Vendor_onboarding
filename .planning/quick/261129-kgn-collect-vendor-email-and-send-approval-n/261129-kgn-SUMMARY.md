---
status: verified
completed: 2026-11-29
source: 605dbba8084f43c338b6208a30e431fc65729ffb
revision: ps2-vendor-00010-4tx
---

# Vendor decision email

The optional **Decision email** field appears on vendor review. The saved address belongs to the draft and submitted revision. The decision route queues email for an Approved submission with an address and supports the existing follow-up outcomes. The owning browser can request email for a current decision through **Email my decision**. The send uses the authorized demo inbox and an idempotency key bound to the case and run.

Six notice tests and five decision and correction regressions passed locally. Cloud Build `7e04e580-e0a7-4500-a7b9-4816d11ed0bd` built and checked the source. The image digest `sha256:dbc2d6d778097c6a15a53be70cb37722e77936ad42a247452c6e4fa5cc5dc3ff` serves 100% of evaluator traffic on `ps2-vendor-00010-4tx`. The release configured the sending-only key using the authorized Secret Manager version.

A fresh hosted submission requested an approval email. The vendor view reported Resend acceptance and the Procurement view showed the Approved result. Gmail independently received one matching message with the correct decision reason and case URL. Replaying dispatch returned the previous acceptance. The run API kept the address out of the decision response. [Live vendor portal](https://ps2-vendor-k6ya6apydq-uc.a.run.app/vendor)
