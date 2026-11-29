"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { findCorrectionTarget, type CorrectionTarget, type Decision } from "@/lib/decision-model";
import { guestFetch } from "@/lib/guest-client";
import {
  fields,
  type Candidate,
  type EvidenceType,
  type IntakeField,
  type IntakeValues,
  type ReviewIssue,
} from "@/lib/intake-model";
import { Action, Alert, StatusBadge } from "./ui";
import { AnimatedRunEvents } from "./animated-run-events";
import { RunEvidence, type SelectedEvidence } from "./run-evidence";
import type { RunEvent, RunEvidenceTarget } from "@/lib/run-events";
import type { NoticeState } from "@/lib/notice-store";

type Run = {
  run: { id: string; stage: string; revisionId?: string };
  decision?: Decision;
  notice?: { reason: string; action?: string; state: NoticeState; canDispatch: boolean; emailRequested?: boolean; nextAttemptAt?: number };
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
  focusOnMount = false,
  autoRecover = false,
  onDecision,
  correctionAction,
  previousDecision,
}: {
  caseId: string;
  runId: string;
  vendor: boolean;
  historical?: boolean;
  focusOnMount?: boolean;
  autoRecover?: boolean;
  onDecision?: () => void;
  correctionAction?: (target?: CorrectionTarget) => ReactNode;
  previousDecision?: ReactNode;
}) {
  const [data, setData] = useState<Run>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [decisionEmail, setDecisionEmail] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState("");
  const [selection, setSelection] = useState<SelectedEvidence>();
  const [pane, setPane] = useState<"findings" | "evidence">("findings");
  const heading = useRef<HTMLHeadingElement>(null);
  const drilldown = useRef<HTMLDetailsElement>(null);
  const sourceTrigger = useRef<{ element: HTMLButtonElement; pane: typeof pane }>(null);
  const restoreSourceFocus = useRef(false);
  const onDecisionRef = useRef(onDecision);
  useEffect(() => {
    onDecisionRef.current = onDecision;
  }, [onDecision]);
  const scope = useId();
  const path = `/api/cases/${caseId}/runs/${runId}`;

  async function sendDecisionEmail() {
    setEmailBusy(true);
    setEmailFeedback("");
    try {
      const response = await guestFetch(`${path}/notice`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactEmail: decisionEmail.trim() }) });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Unable to request the decision email.");
      setDecisionEmail("");
      setRetry((value) => value + 1);
    } catch (failure) {
      setEmailFeedback(failure instanceof Error ? failure.message : "Unable to request the decision email.");
    } finally {
      setEmailBusy(false);
    }
  }

  useEffect(() => {
    if (focusOnMount) heading.current?.focus();
  }, [focusOnMount]);

  useEffect(() => {
    if (!selection && restoreSourceFocus.current) {
      restoreSourceFocus.current = false;
      sourceTrigger.current?.element.focus();
    }
  }, [selection]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let processing: Promise<Response> | undefined;
    let nextRequest = 0;
    let refreshing = false;
    let refreshAgain = false;
    let notifiedDecision = false;

    function triggerRefreshNow() {
      clearTimeout(timer);
      timer = undefined;
      if (refreshing) refreshAgain = true;
      else void refresh();
    }

    function startRecover() {
      if (processing || Date.now() < nextRequest) return;
      processing = guestFetch(`${path}/recover`, {
        method: "POST",
        signal,
      });
      void processing
        .then(
          async (result) => {
            if (!result.ok) {
              if (!signal.aborted) setError(true);
              return;
            }
            const body = (await result.json().catch(() => null)) as { result?: string } | null;
            if (!signal.aborted && body?.result === "complete") triggerRefreshNow();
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

    async function refresh() {
      if (refreshing) {
        refreshAgain = true;
        return;
      }
      refreshing = true;
      try {
        const response = await guestFetch(path, { signal });
        if (!response.ok) throw Error("Run unavailable");
        const result: Run = await response.json();
        if (signal.aborted) return;
        setData(result);
        setError(false);
        if (result.decision && !notifiedDecision) {
          notifiedDecision = true;
          onDecisionRef.current?.();
        }
        if (refreshAgain) return;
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
        if (vendor) startRecover();
        timer = setTimeout(refresh, 2500);
      } catch {
        if (!signal.aborted) {
          setError(true);
          timer = setTimeout(refresh, 2500);
        }
      } finally {
        refreshing = false;
        if (refreshAgain && !signal.aborted) {
          refreshAgain = false;
          void refresh();
        }
      }
    }
    if (vendor && !historical && autoRecover) {
      startRecover();
      timer = setTimeout(() => {
        if (!signal.aborted) void refresh();
      }, 250);
    } else {
      void refresh();
    }
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [autoRecover, historical, path, retry, vendor]);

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
  function selectEvidence(target: RunEvidenceTarget, trigger: HTMLButtonElement) {
    const file = revision?.files.find(({ id, generation, pages }) => id === target.fileId && generation === target.generation && pages.some(({ page }) => page === target.page));
    if (file) {
      sourceTrigger.current = { element: trigger, pane };
      if (drilldown.current) drilldown.current.open = true;
      setSelection({ ...target, name: file.name, contentType: file.contentType });
      setPane("evidence");
    }
  }

  function closeEvidence() {
    restoreSourceFocus.current = true;
    setPane(sourceTrigger.current?.pane ?? "findings");
    setSelection(undefined);
  }

  const events = data?.events;
  const milestone = !data || data.run.stage === "received" ? "Processing submitted evidence…"
    : complete ? "Saving the decision…" : "Checking submitted evidence…";
  const eventRows = events?.map((event) => (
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
      {event.evidence && <button type="button" className="run-source" onClick={(click) => event.evidence && selectEvidence(event.evidence, click.currentTarget)}>
        {revision?.files.find(({ id }) => id === event.evidence?.fileId)?.name}, page {event.evidence.page}
      </button>}
    </li>
  ));
  return (
    <section className="intake run-panel" aria-labelledby={`${scope}-run`}>
      <div role="status">
        <h2 id={`${scope}-run`} ref={heading} tabIndex={-1} className="run-heading">
          {decision ? (
            <StatusBadge tone={decision.status === "Approved" ? "approved" : decision.status === "Pending" ? "pending" : "rejected"}>
              {decision.status}
            </StatusBadge>
          ) : "Evidence processing"}
        </h2>
      </div>
      {decision ? (
        <div className="decision-summary">
          <p className="decision-reason">{data.notice?.reason ?? primary?.reason}</p>
          {(data.notice?.action || primary?.action) && <p>{data.notice?.action ?? primary?.action}</p>}
          {data.notice?.action && correctionAction?.(findCorrectionTarget(primary, revision?.files ?? []))}
          {vendor && data.notice?.state === "accepted" && <p className="intake-metadata">Decision email accepted by the provider.</p>}
          {vendor && data.notice?.state === "failed" && <p className="intake-metadata">Email could not be sent. Your decision is available here.</p>}
          {vendor && data.notice?.emailRequested && data.notice.state === "queued" && !data.notice.canDispatch && (
            <p className="intake-metadata">Email delivery is unavailable for this address. Your decision is available here.</p>
          )}
          {vendor && !historical && (!data.notice || (data.notice.state === "queued" && !data.notice.canDispatch)) && (
            <details className="run-disclosure">
              <summary>Email my decision</summary>
              <form className="intake-field" onSubmit={(event) => { event.preventDefault(); if (!emailBusy) void sendDecisionEmail(); }}>
                <label htmlFor={`${scope}-email`}>Decision email</label>
                <input id={`${scope}-email`} type="email" required autoComplete="email" maxLength={254} disabled={emailBusy}
                  value={decisionEmail} onChange={(event) => setDecisionEmail(event.target.value)} />
                <Action type="submit" disabled={emailBusy}>{emailBusy ? "Requesting email…" : "Email decision"}</Action>
                {emailFeedback && <Alert>{emailFeedback}</Alert>}
              </form>
            </details>
          )}
        </div>
      ) : (
        <>
          <p role="status">
            {data && !revision ? "No evidence review is available for this run."
              : historical ? "This revision was superseded before its evidence review finished." : milestone}
          </p>
          {previousDecision}
          {!historical && events?.length ? (
            <section aria-label="Live timeline" className="intake-block">
              <h3>Recent events</h3>
              <AnimatedRunEvents events={events} />
            </section>
          ) : null}
        </>
      )}
      {error && (
        <>
          <Alert>Unable to refresh evidence processing. Your application is saved.</Alert>
          <Action secondary onClick={() => { setError(false); setRetry((index) => index + 1); }}>
            Retry processing
          </Action>
        </>
      )}
      {data && revision && (
        <>
          {!!eventRows?.length && (
            <details className="run-disclosure" aria-label="Run Log">
              <summary>Run Log</summary>
              <dl className="run-identifiers">
                <dt>Case ID</dt><dd>{caseId}</dd>
                <dt>Revision</dt><dd>{data.run.revisionId}</dd>
                <dt>Run ID</dt><dd>{runId}</dd>
              </dl>
              <ol className="intake-list">{eventRows}</ol>
            </details>
          )}
          <details ref={drilldown} className="run-disclosure">
            <summary>Findings and evidence</summary>
            <Tabs.Root value={pane} onValueChange={(value) => setPane(value === "evidence" ? "evidence" : "findings")}>
              <Tabs.List className="run-tabs" aria-label="Evidence and findings">
                <Tabs.Trigger value="findings" data-slot="tabs-trigger">Findings</Tabs.Trigger>
                <Tabs.Trigger value="evidence" data-slot="tabs-trigger">Evidence</Tabs.Trigger>
              </Tabs.List>
              <div className="run-comparison">
                <Tabs.Content forceMount value="findings" className="findings-pane intake-block" data-slot="tabs-content">
                  <h3>Findings</h3>
                  {decision ? (
                    <ul className="intake-list">
                      {decision.findings
                        .filter((finding) => !(finding.id === decision.primaryFindingId && finding.sources.length === 0))
                        .map((finding) => (
                        <li key={finding.id}>
                          <p>{finding.id === decision.primaryFindingId ? "Source of the decision" : finding.reason}</p>
                          {finding.sources.length > 0 && (
                            <ul className="intake-metadata">
                              {finding.sources.map((source) => {
                                if (source.kind === "synthetic") return <li key={source.id}>{source.label}</li>;
                                if (source.kind === "submitted")
                                  return <li key={source.field}>{fields[source.field]} · Submitted{revision.values[source.field] ? `: ${revision.values[source.field]}` : ""}</li>;
                                const extracted = candidates.filter((candidate) =>
                                  candidate.source.fileId === source.fileId && candidate.source.generation === source.generation &&
                                  candidate.source.page === source.page && candidate.source.method === source.method &&
                                  finding.sources.some((entry) => entry.kind === "submitted" && entry.field === candidate.field));
                                return (
                                  <li key={JSON.stringify(source)}>
                                    <button type="button" className="run-source" onClick={(event) => selectEvidence(source, event.currentTarget)}>
                                      {source.name}, page {source.page}
                                    </button>
                                    {extracted.map((item, index) => <p key={`${item.field}-${index}`}>{fields[item.field]} · Extracted: {item.value}</p>)}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : <p>Findings appear when the decision is saved.</p>}
                  {remaining.length > 0 && (
                    <div className="intake-block">
                      <h4>Items to review</h4>
                      <ul className="intake-list intake-issues">
                        {remaining.map((issue, index) => <li key={index}>{issue.message}</li>)}
                      </ul>
                    </div>
                  )}
                </Tabs.Content>
                <Tabs.Content forceMount value="evidence" className="evidence-pane intake-block" data-slot="tabs-content">
                  <h3>Evidence</h3>
                  {selection && data.run.revisionId && <RunEvidence
                    key={`${selection.fileId}-${selection.generation}-${selection.page}`} caseId={caseId} runId={runId}
                    revisionId={data.run.revisionId} source={selection} candidates={candidates} onClose={closeEvidence}
                  />}
                  <details className="intake-sources">
                    <summary>Application values</summary>
                    <dl>
                      {(Object.entries(revision.values) as [IntakeField, string][])
                        .filter(([, value]) => value)
                        .map(([field, value]) => (
                          <div key={field}>
                            <dt>{fields[field]}</dt>
                            <dd>{value}{Object.hasOwn(revision.edits, field) && <span className="intake-metadata"> · Vendor-entered</span>}</dd>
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
                          {file.pages.map(({ page }) => (
                            <button type="button" key={page} className="run-source"
                              onClick={(event) => selectEvidence({ fileId: file.id, generation: file.generation, page }, event.currentTarget)}>
                              Page {page}
                            </button>
                          ))}
                        </p>
                        {candidates.filter((field) => field.source.fileId === file.id).map((item, index) => (
                          <details key={index}>
                            <summary>
                              {fields[item.field]} · Page {item.source.page} · {
                                item.source.method === "gemini" ? "Gemini" :
                                item.source.method === "document-ai" ? "Document AI" :
                                item.source.method === "pdf-text" ? "PDF text" : "Browser OCR"
                              }
                            </summary>
                            <p className="intake-excerpt">{item.source.excerpt}</p>
                          </details>
                        ))}
                      </li>
                    ))}
                  </ul>
                </Tabs.Content>
              </div>
            </Tabs.Root>
          </details>
        </>
      )}
    </section>
  );
}
