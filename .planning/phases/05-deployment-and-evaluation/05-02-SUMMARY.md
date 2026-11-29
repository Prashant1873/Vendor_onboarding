---
phase: 05-deployment-and-evaluation
plan: "02"
status: complete
requirements-completed: [EVAL-01, EVAL-02, EVAL-03]
completed: 2026-11-29
---

# Hosted correctness and performance

Eight live cases passed, including the recoverable and unresolved scans, same-case resubmission, wrong GST registration, unrelated beneficiary, and grounded Gemini. Two tests passed on the isolated model-disabled configuration. Algorithmic paths used zero Gemini requests. The promoted revision reproduced the happy path, Document AI, and Gemini checks. Its model run used one generation and 197 total generation tokens.

The three hosted timing workloads passed with 21 measured decisions. Hosted warm p95 decision times were 13.33 seconds for native PDF, 14.06 seconds for browser OCR, and 16.88 seconds for fallback. Six warm samples per workload and the approximate dashboard clock limit generalization. Startup, provider spans, cold browser measurements, finalization, and controlled notice latency are documented separately. [Evaluation and evidence](05-EVALUATION.md)
