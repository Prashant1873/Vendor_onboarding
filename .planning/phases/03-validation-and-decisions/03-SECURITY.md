---
phase: "03"
slug: validation-and-decisions
status: verified
threats_open: 0
register_authored_at_plan_time: true
asvs_level: 1
created: "2026-11-26"
---

# Phase 3 security review

| Planned threat | Control and verification |
| --- | --- |
| T-03-01 | The recovery API validates the Firebase guest, then the case owner, run and revision binding. The existing private read uses the same ownership boundary. Emulator requests from a foreign guest or a wrong parent case return 404. |
| T-03-02 | Findings store compact source references under the owned run. The notice copies the rule’s reason and action with case, revision and run IDs. Its payload contains no raw account number, PAN, document text or credential. |
| T-03-03 | The run decision, current case decision, and eligible notice commit together. A forced notice collision leaves the decision and current pointer absent. The same request succeeds after the collision is removed. |
| T-03-04 | The evaluator compares distinct submitted, document and simulated sources. The finalizer binds candidates to file, generation, page, method and the completed attempt for the run revision. The scan checks trace the accepted source or the unresolved page. |
| T-03-05 | Registry and bank responses come from versioned fictional server records. The explicit unrelated-beneficiary rule requires supported identity and the exact account and IFSC. The run labels its simulated sources. |
| T-03-06 | Both current IDs must match within the publishing transaction. A late owned Pending revision stays in history after the newer Approved result and creates no notice. An unfinished superseded run cannot start recovery. |
| T-03-07 | Replays return the saved decision and the notice ID is stable per run. Five concurrent requests produce one record. The tests check unchanged update time on repeat. |
| T-03-08 | Historical run reads stay private to the owner. The follow-up record is scoped to the case, revision and run. Phase 4 dispatch must recheck those current pointers before using a record. |
