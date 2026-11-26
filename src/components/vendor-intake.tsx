"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createEvidenceReader } from "@/lib/browser-evidence";
import { guestFetch } from "@/lib/guest-client";
import { deriveReview } from "@/lib/evidence-fields";
import { browserTiming } from "@/lib/run-events";
import {
  fields,
  isEvidenceType,
  maxFileBytes,
  maxFiles,
  type IntakeField,
  type IntakeReview,
  type IntakeValues,
} from "@/lib/intake-model";
import { Action, Alert } from "./ui";
import { VendorDesktop } from "./vendor-desktop";

type Ticket = {
  id: string;
  url: string;
  mode: "local" | "cloud";
  headers: Record<string, string>;
};
type Job = { id: string; file: File; ticket?: Ticket; replaces?: string };
type Progress = { id: string; name: string; status: string; error?: boolean };

async function responseData<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Error(
      typeof data.error === "string"
        ? data.error
        : "The evidence service could not finish this request.",
    );
  return data;
}

const json = (
  method: string,
  data: unknown,
  signal?: AbortSignal,
): RequestInit => ({
  method,
  body: JSON.stringify(data),
  headers: { "Content-Type": "application/json" },
  signal,
});

export function VendorIntake({
  caseId,
  correctionId,
  submitted,
}: {
  caseId: string;
  correctionId?: string;
  submitted: () => void;
}) {
  const path = `/api/cases/${caseId}/intake${correctionId ? `?correction=${encodeURIComponent(correctionId)}` : ""}`;
  const controller = useRef<AbortController | null>(null);
  const jobs = useRef(new Map<string, Job>());
  const submissionKey = useRef<{ id: string; payload: string } | undefined>(
    undefined,
  );
  const [review, setReview] = useState<IntakeReview>();
  const [pendingEdits, setPendingEdits] = useState<IntakeValues>({});
  const [progress, setProgress] = useState<Progress[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, retryLoad] = useState(0);
  const edits = useMemo(
    () => ({ ...review?.edits, ...pendingEdits }),
    [review, pendingEdits],
  );

  useEffect(() => {
    const load = new AbortController();
    void (async () => {
      try {
        const data = await responseData<IntakeReview>(
          await guestFetch(path, { signal: load.signal }),
        );
        if (!load.signal.aborted) {
          setReview(data);
        }
      } catch (failure) {
        if (!load.signal.aborted) setError(message(failure));
      }
    })();
    return () => load.abort();
  }, [path, attempt]);

  useEffect(() => {
    const upload = jobs.current;
    return () => {
      controller.current?.abort();
      upload.clear();
    };
  }, []);

  function update(job: Job, status: string, failed = false) {
    setProgress((previous) =>
      previous.map((item) =>
        item.id === job.id ? { ...item, status, error: failed } : item,
      ),
    );
    setAnnouncement(`${job.file.name}. ${status}`);
  }

  async function processFiles(list: Job[]) {
    if (controller.current) return;
    const batch = new AbortController();
    controller.current = batch;
    setBusy(true);
    const reader = createEvidenceReader();
    try {
      for (const job of list) {
        batch.signal.throwIfAborted();
        try {
          const { file } = job;
          if (
            !isEvidenceType(file.type) ||
            !file.size ||
            file.size > maxFileBytes
          )
            throw Error("Choose a PDF, PNG, JPEG or WebP file up to 10 MiB.");
          update(job, "Reading evidence");
          const pages = await reader.read(file, batch.signal, (page, stage) =>
            update(
              job,
              `${stage === "ocr" ? "Recognising text on" : "Reading"} page ${page}`,
            ),
          );
          update(job, "Uploading evidence");
          job.ticket ??= await responseData<Ticket>(
            await guestFetch(
              path,
              json(
                "POST",
                { name: file.name, bytes: file.size, contentType: file.type, replaces: job.replaces },
                batch.signal,
              ),
            ),
          );
          const { url, headers, mode, id } = job.ticket;
          const uploadStartedAt = Date.now();
          const uploadStarted = performance.now();
          const init: RequestInit = {
            method: "PUT",
            body: file,
            headers,
            signal: batch.signal,
          };
          const uploaded =
            mode === "local"
              ? await guestFetch(url, init)
              : await fetch(url, {
                  ...init,
                  credentials: "omit",
                  redirect: "error",
                });
          if (!uploaded.ok && uploaded.status !== 412) {
            if ([403, 410].includes(uploaded.status)) job.ticket = undefined;
            await responseData(uploaded);
          }
          const result = await guestFetch(
            path,
            json("POST", { action: "finalize", id, pages,
              uploadTiming: uploaded.ok ? browserTiming(uploadStartedAt, uploadStarted) : undefined,
            }, batch.signal),
          );
          if (result.status === 410) job.ticket = undefined;
          setReview(await responseData<IntakeReview>(result));
          jobs.current.delete(job.id);
          update(job, "Ready to review");
        } catch (failure) {
          if (batch.signal.aborted) break;
          update(job, `Upload failed. ${message(failure)}`, true);
        }
      }
    } finally {
      void reader.close();
      if (controller.current === batch) controller.current = null;
      if (!batch.signal.aborted) setBusy(false);
    }
  }

  function addFiles(files: File[], replaces?: string) {
    if (controller.current) return;
    if (
      files.length + (review?.files.length ?? 0) - (replaces ? 1 : 0) > maxFiles ||
      files.length + jobs.current.size > maxFiles
    ) {
      setError(`An application can contain up to ${maxFiles} files.`);
      return;
    }
    setError("");
    const list = files.map((file) => ({ id: crypto.randomUUID(), file, replaces }));
    for (const job of list) jobs.current.set(job.id, job);
    setProgress((previous) => [
      ...previous.filter((item) => item.error),
      ...list.map((job) => ({
        id: job.id,
        name: job.file.name,
        status: "Queued",
      })),
    ]);
    void processFiles(list);
  }

  async function save(submit: boolean) {
    if (!review || controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    try {
      if (submit) {
        const payload = {
          version: review.version,
          correctionId,
          edits,
          files: review.files.map(({ id, generation }) => ({ id, generation })),
        };
        const encoded = JSON.stringify(payload);
        if (submissionKey.current?.payload !== encoded)
          submissionKey.current = { payload: encoded, id: crypto.randomUUID() };
        await responseData(
          await guestFetch(
            `/api/cases/${caseId}/submit`,
            json(
              "POST",
              { ...payload, key: submissionKey.current.id },
              request.signal,
            ),
          ),
        );
        submitted();
      } else {
        const saved = await responseData<IntakeReview>(
          await guestFetch(
            path,
            json("PATCH", { version: review.version, edits }, request.signal),
          ),
        );
        setReview(saved);
        setPendingEdits({});
        setAnnouncement("Review saved.");
      }
    } catch (failure) {
      if (!request.signal.aborted) setError(message(failure));
    } finally {
      if (controller.current === request) controller.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  const preview = useMemo(
    () =>
      review ? deriveReview(review.files, edits, review.version) : undefined,
    [review, edits],
  );
  const values = preview?.values ?? edits;
  const visibleFields = (Object.keys(fields) as IntakeField[]).filter(
    (field) =>
      (field !== "cin" || values.entityType === "company") &&
      (field !== "gstin" || values.gstRegistered === "yes"),
  );
  return (
    <section className="intake" aria-labelledby="evidence-heading">
      <h2 id="evidence-heading">{correctionId ? "Correct application" : "Application evidence"}</h2>
      <p>
        Add fictional PDF or image evidence. Review the extracted details before
        submitting.
      </p>
      <VendorDesktop addFiles={addFiles} disabled={busy || !review} />
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {error && (
        <>
          <Alert>{error}</Alert>
          <Action
            secondary
            disabled={busy}
            onClick={() => {
              setError("");
              retryLoad((current) => current + 1);
            }}
          >
            {review ? "Reload latest review" : "Reload evidence"}
          </Action>
        </>
      )}
      {!review && !error && <p role="status">Loading evidence…</p>}
      {progress.length > 0 && (
        <ul className="intake-list" aria-label="Upload progress">
          {progress.map((item) => (
            <li key={item.id} className="intake-row">
              <div>
                <strong>{item.name}</strong>
                <p>{item.status}</p>
              </div>
              {item.error && (
                <Action
                  secondary
                  disabled={busy}
                  onClick={() => {
                    const job = jobs.current.get(item.id);
                    if (job) void processFiles([job]);
                  }}
                >
                  Retry {item.name}
                </Action>
              )}
            </li>
          ))}
        </ul>
      )}
      {!!review?.files.length && (
        <>
          <div className="intake-block">
            <h3>Uploaded evidence</h3>
            <ul className="intake-list">
              {review.files.map((file) => (
                <li key={file.id}>
                  <details>
                    <summary>
                      {file.name} · {file.pages.length}{" "}
                      {file.pages.length === 1 ? "page" : "pages"}
                    </summary>
                    {file.pages.map((page) => (
                      <section key={page.page}>
                        <h4>
                          Page {page.page} ·{" "}
                          {page.method === "pdf-text"
                            ? "PDF text"
                            : "Browser OCR"}
                        </h4>
                        <p className="intake-excerpt">
                          {page.readable
                            ? page.text
                            : "Text could not be read. Recovery may be possible after submission."}
                        </p>
                      </section>
                    ))}
                  </details>
                  {correctionId && <VendorDesktop
                    addFiles={(files) => addFiles(files, file.id)}
                    disabled={busy}
                    replacement={file.name}
                  />}
                </li>
              ))}
            </ul>
          </div>
          <form
            className="intake-block"
            onSubmit={(event) => {
              event.preventDefault();
              void save(true);
            }}
          >
            <h3>Review application details</h3>
            <p>
              Confirm missing or conflicting values. Extracted evidence stays
              attached to the review.
            </p>
            <div className="intake-grid">
              {visibleFields.map((field) => {
                const sources = review.candidates.filter(
                  (candidate) => candidate.field === field,
                );
                const value = values[field] ?? "";
                const change = (input: string) =>
                  setPendingEdits((previous) => ({
                    ...previous,
                    [field]: input,
                  }));
                return (
                  <div className="intake-field" key={field}>
                    <label htmlFor={`intake-${field}`}>{fields[field]}</label>
                    {field === "entityType" || field === "gstRegistered" ? (
                      <select
                        id={`intake-${field}`}
                        value={value}
                        onChange={(event) => change(event.target.value)}
                        disabled={busy}
                      >
                        <option value="">Choose an option</option>
                        {field === "entityType" ? (
                          <>
                            <option value="company">Company</option>
                            <option value="proprietor">Sole proprietor</option>
                          </>
                        ) : (
                          <>
                            <option value="yes">Registered</option>
                            <option value="no">Unregistered</option>
                          </>
                        )}
                      </select>
                    ) : (
                      <input
                        id={`intake-${field}`}
                        value={value}
                        onChange={(event) => change(event.target.value)}
                        maxLength={160}
                        disabled={busy}
                      />
                    )}
                    {!!sources.length && (
                      <details className="intake-sources">
                        <summary>Source evidence</summary>
                        <ul>
                          {sources.map((candidate, index) => (
                            <li
                              key={`${candidate.source.fileId}-${candidate.source.page}-${index}`}
                            >
                              <span>
                                {candidate.source.name}, page{" "}
                                {candidate.source.page}
                              </span>
                              <p>{candidate.source.excerpt}</p>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {Object.hasOwn(edits, field) && (
                      <p className="intake-metadata">Vendor-entered value</p>
                    )}
                  </div>
                );
              })}
            </div>
            <section
              className="intake-block"
              aria-label="Evidence requirements"
            >
              <h3>Evidence requirements</h3>
              <ul className="intake-list">
                {preview?.required.map((item) => (
                  <li key={item.kind}>
                    {item.present ? "Provided" : "Needed"} · {item.label}
                  </li>
                ))}
              </ul>
              {!!preview?.issues.length && (
                <ul
                  className="intake-list intake-issues"
                  aria-label="Items to review"
                >
                  {preview.issues
                    .filter((issue) => issue.kind !== "missing-attachment")
                    .map((issue, index) => (
                      <li key={index}>{issue.message}</li>
                    ))}
                </ul>
              )}
            </section>
            <div className="intake-actions">
              <Action type="submit" disabled={busy}>
                {correctionId ? "Resubmit" : "Submit for review"}
              </Action>
              <Action
                type="button"
                secondary
                disabled={busy}
                onClick={() => void save(false)}
              >
                Save changes
              </Action>
            </div>
          </form>
        </>
      )}
    </section>
  );
}

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "The file could not be processed. Try again.";
}
