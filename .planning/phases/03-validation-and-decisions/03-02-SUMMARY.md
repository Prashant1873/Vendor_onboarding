---
phase: 03-validation-and-decisions
plan: "02"
provides: [synthetic-verification, deterministic-decision-rules, independent-fixture-expectations]
requirements-completed: [CHECK-01, CHECK-02, DECISION-01, DECISION-02]
---

# 03-02 execution summary

The rules evaluate company and proprietor evidence, linked trading names, PAN, CIN, GST applicability and checksum, evidence dates, and bank routing and ownership. Findings distinguish missing, unreadable, malformed, mismatched, unavailable, and explicitly blocking evidence. The saved result carries its rules and reference versions and the UTC calendar date of submission. Evidence pointers preserve document identity and completed recovery attempt provenance.

The nine deterministic tests passed, including equivalent inputs in reversed order. The emulator runs verified the complete submission, the cheque without a named holder, the wrong GST registration, the unrelated beneficiary, and recovered and unreadable scans. The unreadable scan stayed Pending through the ordinary run endpoint and displayed a single primary next action after a presentation correction. Scan tests injected Document AI responses through the existing emulator seam. The required decision cases made zero Gemini calls.

The same-account cheque fixture uses a synthetic bank record that requires named proof. A readable bank letter for the same account and IFSC can establish the beneficiary. Irreversible rejection uses the explicit unrelated-payee rule on a confirmed, exact match. Implementation `a4475f6`.
