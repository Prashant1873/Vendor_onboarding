"use client";

import { useEffect, useId, useState } from "react";
import type { Decision } from "@/lib/decision-model";
import { guestFetch } from "@/lib/guest-client";
import {
  fields,
  type Candidate,
  type EvidenceType,
  type IntakeField,
  type IntakeValues,
  type ReviewIssue,
} from "@/lib/intake-model";
import { Action, Alert } from "./ui";
import { RunEvidence, type SelectedEvidence } from "./run-evidence";
import type { RunEvent, RunEvidenceTarget } from "@/lib/run-events";
import type { NoticeState } from "@/lib/notice-store";

type Run = {
  run: { id: string; stage: string; revisionId?: string };
  decision?: Decision;
  notice?: { reason: string; action?: string; state: NoticeState; canDispatch: boolean; nextAttemptAt?: number };
  events?: RunEvent[];
  revision?: {
    values: IntakeValues;
    edits: IntakeValues;
    candidates: Candidate[];
    issues: ReviewIssue[];
    files: { id: string; name: string; generation: string; contentType: EvidenceType; pages: { page: number }[] }[];
  };
  attempts?: {
    id: string;
    provider: "document-ai" | "gemini-count" | "gemini";
    fileId: string;
    page: number;
    reason: string;
    state: string;
    startedAt: number;
    durationMs?: number;
    candidates?: Candidate[];
    usage?:
      | { input: number; generated: number; total: number }
      | { unknown: true };
  }[];
};

export function IntakeRun({
  caseId,
  runId,
  vendor,
  historical = false,
}: {
  caseId: string;
  runId: string;
  vendor: boolean;
  historical?: boolean;
}) {
  const [data, setData] = useState<Run>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selection, setSelection] = useState<SelectedEvidence>();
  const [pane, setPane] = useState<"findings" | "evidence">("findings");
  const scope = useId();
  const path = `/api/cases/${caseId}/runs/${runId}`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let processing: Promise<Response> | undefined;
    let nextRequest = 0;

    async function refresh() {
      try {
        const response = await guestFetch(path, { signal });
        if (!response.ok) throw Error("Run unavailable");
        const result: Run = await response.json();
        if (signal.aborted) return;
        setData(result);
        setError(false);
        if (!result.run.revisionId || historical) return;
        if (result.decision) {
          const notice = result.notice;
          if (!vendor || !notice?.canDispatch || !["queued", "retryable", "sending"].includes(notice.state)) return;
          const delay = Math.min(10_000, Math.max(2500, (notice.nextAttemptAt ?? 0) - Date.now()));
          if (!processing && Date.now() >= nextRequest && (notice.nextAttemptAt ?? 0) <= Date.now()) {
            processing = guestFetch(`${path}/notice`, { method: "POST", signal });
            void processing.catch(() => undefined).finally(() => {
              processing = undefined;
              nextRequest = Date.now() + 4000;
            });
          }
          timer = setTimeout(refresh, delay);
          return;
        }
        if (vendor && !processing && Date.now() >= nextRequest) {
          processing = guestFetch(`${path}/recover`, {
            method: "POST",
            signal,
          });
          void processing
            .then(
              (result) => {
                if (!result.ok && !signal.aborted) setError(true);
              },
              () => {
                if (!signal.aborted) setError(true);
              },
            )
            .finally(() => {
              processing = undefined;
              nextRequest = Date.now() + 4000;
            });
        }
        timer = setTimeout(refresh, 2500);
      } catch {
        if (!signal.aborted) {
          setError(true);
          timer = setTimeout(refresh, 2500);
        }
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [historical, path, retry, vendor]);

  const complete = data?.run.stage === "evidence-ready";
  const attempts = data?.attempts ?? [];
  const revision = data?.revision;
  const decision = data?.decision;
  const primary = decision?.findings.find(({ id }) => id === decision.primaryFindingId);
  const recovered = attempts.flatMap((entry) => entry.candidates ?? []);
  const candidates = [...(revision?.candidates ?? []), ...recovered];
  const resolved = new Set(recovered.map((item) => item.field));
  const remaining =
    revision?.issues.filter((issue) => {
      if (issue.field && resolved.has(issue.field)) return false;
      return !attempts.some(
        (entry) =>
          issue.kind === "unreadable" &&
          entry.fileId === issue.fileId &&
          entry.page === issue.page &&
          entry.state === "recovered",
      );
    }) ?? [];
  function selectEvidence(target: RunEvidenceTarget) {
    const file = revision?.files.find(({ id, generation, pages }) => id === target.fileId && generation === target.generation && pages.some(({ page }) => page === target.page));
    if (file) {
      setSelection({ ...target, name: file.name, contentType: file.contentType });
      setPane("evidence");
    }
  }

  const eventRows = data?.events?.map((event) => (
    <li key={event.id} data-event-id={event.id}>
      <strong>{event.label} · {event.outcome.replaceAll("-", " ")}</strong>
      <p className="intake-metadata">
        {event.at === undefined ? "Time unavailable" : (
          <time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleTimeString()}</time>
        )}
        {event.durationMs === undefined ? " · Timing unavailable" : ` · ${event.durationMs} ms`}
        {event.attempt === undefined ? "" : ` · Attempt ${event.attempt}`}
        {event.tokens === undefined ? "" : event.tokens === "unknown" ? " · Token usage unknown" : ` · ${event.tokens} tokens`}
      </p>
      {event.reason && <p>{event.reason}</p>}
      {event.evidence && <button type="button" className="run-source" onClick={() => event.evidence && selectEvidence(event.evidence)}>
        {revision?.files.find(({ id }) => id === event.evidence?.fileId)?.name}, page {event.evidence.page}
      </button>}
    </li>
  ));
  return (
    <section className="intake" aria-labelledby={`${scope}-run`}>
      <h2 id={`${scope}-run`}>Evidence processing</h2>
      <p role="status">
        {data && !revision
          ? "No evidence review is available for this run."
          : complete
          ? "Evidence review is ready."
          : historical
          ? "This revision was superseded before its evidence review finished."
          : "Processing submitted evidence…"}
      </p>
      {error && (
        <>
          <Alert>
            Unable to refresh evidence processing. Your application is saved.
          </Alert>
          <Action
            secondary
            onClick={() => {
              setError(false);
              setRetry((i) => i + 1);
            }}
          >
            Retry processing
          </Action>
        </>
      )}
      {data && revision && (
        <>
          <dl>
            <dt>Revision</dt>
            <dd>{data.run.revisionId}</dd>
            <dt>Run ID</dt>
            <dd>{runId}</dd>
          </dl>
          {decision && (
            <div className="intake-block" aria-labelledby={`${scope}-decision`}>
              <h3 id={`${scope}-decision`}>Decision</h3>
              <p role="status"><strong>{decision.status}</strong></p>
              <p>{data.notice?.reason ?? primary?.reason}</p>
              {data.notice?.action || primary?.action ? <p>{data.notice?.action ?? primary?.action}</p> : null}
              {data.notice?.state === "accepted" && <p>Accepted by email provider</p>}
              {data.notice?.state === "failed" && <p>Email could not be sent. Your next action is shown above.</p>}
            </div>
          )}
          {!!eventRows?.length && <>
            <section className="intake-block" aria-labelledby={`${scope}-timeline`}>
              <h3 id={`${scope}-timeline`}>Live timeline</h3>
              <ol className="intake-list">{eventRows}</ol>
            </section>
            <details className="intake-block" aria-label="Run Log">
              <summary>Run Log</summary>
              <ol className="intake-list">{eventRows}</ol>
            </details>
          </>}
          <div className="run-tabs" role="tablist" aria-label="Evidence and findings">
            {(["findings", "evidence"] as const).map((tab) => (
              <button key={tab} type="button" role="tab" id={`${scope}-${tab}-tab`} aria-controls={`${scope}-${tab}-panel`}
                aria-selected={pane === tab} tabIndex={pane === tab ? 0 : -1} onClick={() => setPane(tab)}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const next = event.key === "Home" ? "findings" : event.key === "End" ? "evidence" : tab === "findings" ? "evidence" : "findings";
                  setPane(next);
                  document.getElementById(`${scope}-${next}-tab`)?.focus();
                }}>
                {tab === "findings" ? "Findings" : "Evidence"}
              </button>
            ))}
          </div>
          <div className="run-comparison">
          <section role="tabpanel" id={`${scope}-findings-panel`} aria-labelledby={`${scope}-findings-tab`} data-active={pane === "findings"}>
          {decision && (
            <div className="intake-block">
              <h3>Findings</h3>
              <ul className="intake-list">
                {decision.findings.map((finding) => (
                  <li key={finding.id}>
                    <p>{finding.id === decision.primaryFindingId ? "Source of the decision" : finding.reason}</p>
                    {finding.sources.length > 0 && (
                      <ul className="intake-metadata">
                        {finding.sources.map((source) => {
                          if (source.kind === "synthetic")
                            return <li key={source.id}>{source.label}</li>;
                          if (source.kind === "submitted")
                            return <li key={source.field}>{fields[source.field]} · Submitted{revision.values[source.field] ? `: ${revision.values[source.field]}` : ""}</li>;
                          const extracted = candidates.filter((candidate) =>
                            candidate.source.fileId === source.fileId && candidate.source.generation === source.generation &&
                            candidate.source.page === source.page && candidate.source.method === source.method &&
                            finding.sources.some((entry) => entry.kind === "submitted" && entry.field === candidate.field));
                          return <li key={JSON.stringify(source)}>
                            <button type="button" className="run-source" onClick={() => selectEvidence(source)}>
                              {source.name}, page {source.page}
                            </button>
                            {extracted.map((item, index) => <p key={`${item.field}-${index}`}>{fields[item.field]} · Extracted: {item.value}</p>)}
                          </li>;
                        })}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!decision && <p>Findings appear when the decision is saved.</p>}
          </section>
          <section role="tabpanel" id={`${scope}-evidence-panel`} aria-labelledby={`${scope}-evidence-tab`} data-active={pane === "evidence"} className="intake-block">
            <h3>Evidence</h3>
            {selection && data.run.revisionId && <RunEvidence
              key={`${selection.fileId}-${selection.generation}-${selection.page}`} caseId={caseId} runId={runId}
              revisionId={data.run.revisionId} source={selection} candidates={candidates}
            />}
            <details className="intake-sources">
            <summary>Application values</summary>
            <dl>
              {(Object.entries(revision.values) as [IntakeField, string][])
                .filter(([, value]) => value)
                .map(([field, value]) => (
                  <div key={field}>
                    <dt>{fields[field]}</dt>
                    <dd>
                      {value}
                      {Object.hasOwn(revision.edits, field) && (
                        <span className="intake-metadata">
                          {" "}
                          · Vendor-entered
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
            </dl>
            </details>
            <h4>Submitted evidence</h4>
            <ul className="intake-list">
              {revision.files.map((file) => (
                <li key={file.id}>
                  <strong>{file.name}</strong>
                  <p>
                    {file.pages.map(({ page }, index) => (
                      <span key={page}>{index ? ", " : ""}<button type="button" className="run-source"
                        onClick={() => selectEvidence({ fileId: file.id, generation: file.generation, page })}>Page {page}</button></span>
                    ))}
                  </p>
                  {candidates
                    .filter((field) => field.source.fileId === file.id)
                    .map((item, index) => (
                      <details key={index}>
                        <summary>
                          {fields[item.field]} · Page {item.source.page} ·{" "}
                          {item.source.method === "gemini"
                            ? "Gemini"
                            : item.source.method === "document-ai"
                              ? "Document AI"
                              : item.source.method === "pdf-text"
                                ? "PDF text"
                                : "Browser OCR"}
                        </summary>
                        <p className="intake-excerpt">{item.source.excerpt}</p>
                      </details>
                    ))}
                </li>
              ))}
            </ul>
          </section>
          </div>
          {remaining.length > 0 && (
            <div className="intake-block">
              <h3>Items to review</h3>
              <ul className="intake-list intake-issues">
                {remaining.map((issue, index) => (
                  <li key={index}>{issue.message}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
