"use client";

import { useEffect, useId, useState } from "react";
import type { Decision } from "@/lib/decision-model";
import { guestFetch } from "@/lib/guest-client";
import {
  fields,
  type Candidate,
  type IntakeField,
  type IntakeValues,
  type ReviewIssue,
} from "@/lib/intake-model";
import { Action, Alert } from "./ui";

type Run = {
  run: { id: string; stage: string; revisionId?: string };
  decision?: Decision;
  notice?: { reason: string; action?: string };
  revision?: {
    values: IntakeValues;
    edits: IntakeValues;
    candidates: Candidate[];
    issues: ReviewIssue[];
    files: { id: string; name: string; pages: { page: number }[] }[];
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

const providerNames = {
  "document-ai": "Document AI",
  "gemini-count": "Gemini token count",
  gemini: "Gemini",
};

export function IntakeRun({
  caseId,
  runId,
  vendor,
}: {
  caseId: string;
  runId: string;
  vendor: boolean;
}) {
  const [data, setData] = useState<Run>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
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
        if (result.decision || !result.run.revisionId) return;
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
        if (!signal.aborted) setError(true);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, retry, vendor]);

  const complete = data?.run.stage === "evidence-ready";
  const attempts = data?.attempts ?? [];
  const revision = data?.revision;
  const decision = data?.decision;
  const primary = decision?.findings.find(({ id }) => id === decision.primaryFindingId);
  const recovered = attempts.flatMap((entry) => entry.candidates ?? []);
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
  return (
    <section className="intake" aria-labelledby={`${scope}-run`}>
      <h2 id={`${scope}-run`}>Evidence processing</h2>
      <p role="status">
        {data && !revision
          ? "No evidence review is available for this run."
          : complete
          ? "Evidence review is ready."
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
              {data.notice?.action || primary?.action ? <p>{data.notice?.action ?? primary?.action}</p> : null}
              <ul className="intake-list">
                {decision.findings.map((finding) => (
                  <li key={finding.id}>
                    <p>{finding.id === decision.primaryFindingId ? data.notice?.reason ?? finding.reason : finding.reason}</p>
                    {finding.sources.length > 0 && (
                      <ul className="intake-metadata">
                        {finding.sources.map((source) => (
                          <li key={JSON.stringify(source)}>
                            {source.kind === "document" ? (
                              <a href={`#${scope}-evidence-${source.fileId}-${source.page}`}>
                                {source.name}, page {source.page}
                              </a>
                            ) : source.kind === "synthetic" ? source.label : fields[source.field]}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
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
          <div className="intake-block">
            <h3>Submitted evidence</h3>
            <ul className="intake-list">
              {revision.files.map((file) => (
                <li key={file.id}>
                  <strong>{file.name}</strong>
                  <p>
                    {file.pages.map(({ page }, index) => (
                      <span key={page} id={`${scope}-evidence-${file.id}-${page}`}>
                        {index ? ", " : ""}Page {page}
                      </span>
                    ))}
                  </p>
                  {[...revision.candidates, ...recovered]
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
          </div>
          {attempts.length > 0 && (
            <div className="intake-block">
              <h3>Recovery history</h3>
              <ol className="intake-list">
                {attempts.map((item) => (
                  <li key={item.id}>
                    <strong>
                      {providerNames[item.provider]} ·{" "}
                      {item.state.replaceAll("-", " ")}
                    </strong>
                    <p>
                      {
                        revision.files.find(
                          (file) => file.id === item.fileId,
                        )?.name
                      }
                      , page {item.page}
                    </p>
                    <p>{item.reason}</p>
                    <p className="intake-metadata">
                      <time dateTime={new Date(item.startedAt).toISOString()}>
                        {new Date(item.startedAt).toLocaleTimeString()}
                      </time>
                      {item.durationMs === undefined
                        ? ""
                        : ` · ${item.durationMs} ms`}
                    </p>
                    {item.usage && (
                      <p className="intake-metadata">
                        {"unknown" in item.usage
                          ? "Token usage unknown"
                          : `${item.usage.total} tokens`}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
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
