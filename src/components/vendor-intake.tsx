"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createEvidenceReader } from "@/lib/browser-evidence";
import { guestFetch } from "@/lib/guest-client";
import { deriveReview } from "@/lib/evidence-fields";
import { browserTiming } from "@/lib/run-events";
import { validNoticeEmail } from "@/lib/notice-email";
import { draftEventLimit, draftProgressInterval, type DraftUpdate } from "@/lib/draft-intake";
import {
  fields,
  isEvidenceType,
  maxFileBytes,
  maxFiles,
  type IntakeField,
  type IntakeReview,
  type IntakeValues,
  type IntakeFile,
  type Candidate,
  type PageTranscript,
} from "@/lib/intake-model";
import type { CorrectionTarget } from "@/lib/decision-model";
import { Action, Alert, Disclosure, IntakeSteps, SelectField, StatusBadge } from "./ui";
import { VendorDesktop } from "./vendor-desktop";

type Ticket = {
  id: string;
  url: string;
  mode: "local" | "cloud";
  headers: Record<string, string>;
};
type Job = { id: string; file: File; ticket?: Ticket; replaces?: string };
type Progress = { id: string; name: string; status: string; error?: boolean };
type ReportProgress = (job: Job, event: Omit<DraftUpdate, "id" | "job">) => void;
type Step = "upload" | "review";
const fieldGroups = [
  { label: "Business", fields: ["entityType", "legalName", "tradeName", "cin"] },
  { label: "Tax", fields: ["pan", "gstRegistered", "gstin"] },
  { label: "Payment", fields: ["holder", "accountNumber", "ifsc"] },
] as const;
const evidenceProgress = {
  reading: ["pdf", "Reading"],
  ocr: ["ocr", "Recognising text on"],
  readable: ["text", "Extracted text from"],
  unreadable: ["unreadable", "Could not read"],
} as const;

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

function draftProgressReporter(caseId: string, signal: AbortSignal): ReportProgress {
  let queued: DraftUpdate[] = [];
  let scheduled = false;

  async function send() {
    if (signal.aborted || !queued.length) { scheduled = false; return; }
    const events = queued;
    queued = [];
    try {
      await guestFetch(`/api/cases/${caseId}/intake-progress`,
        json("POST", { events }, AbortSignal.any([signal, AbortSignal.timeout(5000)])));
    } catch {
      // Observability must never delay evidence processing.
    } finally {
      setTimeout(send, draftProgressInterval);
    }
  }

  return (job, event) => {
    queued = [...queued, { ...event, job: job.id, id: crypto.randomUUID() }].slice(-draftEventLimit);
    if (!scheduled) { scheduled = true; void send(); }
  };
}

export function VendorIntake({
  caseId,
  correctionId,
  correctionTarget,
  submitted,
}: {
  caseId: string;
  correctionId?: string;
  correctionTarget?: CorrectionTarget;
  submitted: (runId: string) => void;
}) {
  const path = `/api/cases/${caseId}/intake${correctionId ? `?correction=${encodeURIComponent(correctionId)}` : ""}`;
  const controller = useRef<AbortController | null>(null);
  const jobs = useRef(new Map<string, Job>());
  const heading = useRef<HTMLHeadingElement>(null);
  const focusStep = useRef(false);
  const stepKey = `ps2:step:${correctionId ?? caseId}`;
  const submissionKey = useRef<{ id: string; payload: string } | undefined>(
    undefined,
  );
  const [review, setReview] = useState<IntakeReview>();
  const [step, setStep] = useState<Step>("upload");
  const [pendingEdits, setPendingEdits] = useState<IntakeValues>({});
  const [pendingEmail, setPendingEmail] = useState<string>();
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
          try {
            if (data.files.length && sessionStorage.getItem(stepKey) === "review")
              setStep("review");
          } catch {
            // The saved case remains usable when browser storage is restricted.
          }
        }
      } catch (failure) {
        if (!load.signal.aborted) setError(message(failure));
      }
    })();
    return () => load.abort();
  }, [path, attempt, stepKey]);

  useEffect(() => {
    if (!focusStep.current) return;
    focusStep.current = false;
    heading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (correctionId) heading.current?.focus();
  }, [correctionId]);

  function showStep(next: Step) {
    focusStep.current = true;
    setStep(next);
    try {
      sessionStorage.setItem(stepKey, next);
    } catch {
      // The active step still changes in this tab.
    }
  }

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

  async function uploadAndFinalize(job: Job, pages: PageTranscript[], signal: AbortSignal, report: ReportProgress) {
    try {
      const { file } = job;
      update(job, "Uploading evidence");
      report(job, { stage: "uploading" });
      job.ticket ??= await responseData<Ticket>(
        await guestFetch(
          path,
          json(
            "POST",
            { name: file.name, bytes: file.size, contentType: file.type, replaces: job.replaces },
            signal,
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
        signal,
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
        }, signal),
      );
      if (result.status === 410) job.ticket = undefined;
      const next = await responseData<IntakeReview>(result);
      setReview(next);
      const fieldsFound = new Set(next.candidates.filter(({ source }) => source.fileId === id).map(({ field }) => field));
      report(job, { stage: "ready", fields: fieldsFound.size });
      jobs.current.delete(job.id);
      setProgress((previous) => previous.filter(({ id }) => id !== job.id));
      setAnnouncement(`${file.name}. Ready to review.`);
    } catch (failure) {
      if (signal.aborted) return;
      report(job, { stage: "failed" });
      update(job, `Upload failed. ${message(failure)}`, true);
    }
  }

  async function processFiles(list: Job[]) {
    if (controller.current) return;
    const batch = new AbortController();
    controller.current = batch;
    setBusy(true);
    const reader = createEvidenceReader();
    const report: ReportProgress = correctionId ? () => {} : draftProgressReporter(caseId, batch.signal);
    // Bounded 2-lane overlap: 1 reader lane + 1 ordered upload/finalize lane (at most 1 prepared file waiting).
    let activeUpload = Promise.resolve();
    try {
      for (const job of list) {
        batch.signal.throwIfAborted();
        let pages: PageTranscript[];
        try {
          const { file } = job;
          if (
            !isEvidenceType(file.type) ||
            !file.size ||
            file.size > maxFileBytes
          )
            throw Error("Choose a PDF, PNG, JPEG or WebP file up to 10 MiB.");
          update(job, "Reading evidence");
          report(job, { stage: "reading" });
          pages = await reader.read(file, batch.signal, (page, stage) => {
            const [draftStage, label] = evidenceProgress[stage];
            update(job, `${label} page ${page}`);
            report(job, { page, stage: draftStage });
          });
        } catch (failure) {
          if (batch.signal.aborted) break;
          report(job, { stage: "failed" });
          update(job, `Upload failed. ${message(failure)}`, true);
          continue;
        }
        await activeUpload;
        if (batch.signal.aborted) break;
        activeUpload = uploadAndFinalize(job, pages, batch.signal, report);
      }
      await activeUpload;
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

  async function save(submit: boolean, next?: Step) {
    if (!review || controller.current) return;
    const email = pendingEmail?.trim();
    if (email && !validNoticeEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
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
          ...(email === undefined ? {} : { contactEmail: email }),
          files: review.files.map(({ id, generation }) => ({ id, generation })),
        };
        const encoded = JSON.stringify(payload);
        if (submissionKey.current?.payload !== encoded)
          submissionKey.current = { payload: encoded, id: crypto.randomUUID() };
        const receipt = await responseData<{ runId: string }>(
          await guestFetch(
            `/api/cases/${caseId}/submit`,
            json(
              "POST",
              { ...payload, key: submissionKey.current.id },
              request.signal,
            ),
          ),
        );
        submitted(receipt.runId);
      } else {
        const saved = await responseData<IntakeReview>(
          await guestFetch(
            path,
            json("PATCH", { version: review.version, edits, ...(email === undefined ? {} : { contactEmail: email }) }, request.signal),
          ),
        );
        setReview(saved);
        setPendingEdits({});
        setPendingEmail(undefined);
        setAnnouncement("Review saved.");
        if (next) showStep(next);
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
  const baseline = review?.correctionBase;
  const changedFiles = review?.files.filter(({ id }) => baseline && !baseline.fileIds.includes(id)) ?? [];
  const changedFields = visibleFields.filter((field) => baseline && edits[field] !== baseline.edits[field]);
  const affectedFile = correctionTarget && "fileId" in correctionTarget
    ? review?.files.find(({ id }) => id === correctionTarget.fileId) ?? changedFiles.at(-1)
    : undefined;
  const affectedField = correctionTarget && "field" in correctionTarget &&
    visibleFields.includes(correctionTarget.field) ? correctionTarget.field : undefined;
  const canAdvance = Boolean(review?.files.length && !busy && !progress.some(({ error }) => error) &&
    (!correctionId || changedFiles.length || changedFields.length));
  const issues = preview?.issues ?? [];
  const needsAttention = visibleFields.filter((field) =>
    review?.issues.some((issue) => issue.field === field) ||
    issues.some((issue) => issue.field === field && !Object.hasOwn(pendingEdits, field)));
  const title = step === "review" ? correctionId ? "Review changes" : "Review details"
    : correctionId ? affectedField ? "Correct details" : "Update evidence" : "Upload documents";

  function editField(field: IntakeField) {
    return (
      <ReviewField key={field} field={field} value={values[field] ?? ""} busy={busy}
        edited={Object.hasOwn(edits, field)}
        candidates={review?.candidates.filter((candidate) => candidate.field === field) ?? []}
        onChange={(value) => setPendingEdits((previous) => ({ ...previous, [field]: value }))}
      />
    );
  }

  function fileRow(file: IntakeFile, offerReplacement = false) {
    return (
      <li key={file.id} className="intake-file">
        <div className="intake-row">
          <strong>{file.name}</strong>
          <StatusBadge tone="approved">Ready</StatusBadge>
        </div>
        <details>
          <summary>{file.pages.length} {file.pages.length === 1 ? "page" : "pages"} · Source evidence</summary>
          {file.pages.map((page) => (
            <section key={page.page}>
              <h4>Page {page.page} · {page.method === "pdf-text" ? "PDF text" : "Browser OCR"}</h4>
              <p className="intake-excerpt">{page.readable ? page.text : "Text could not be read. Recovery may be possible after submission."}</p>
            </section>
          ))}
        </details>
        {offerReplacement && <VendorDesktop
          addFiles={(files) => addFiles(files, file.id)}
          disabled={busy}
          secondary={canAdvance}
          replacement={file.name}
        />}
      </li>
    );
  }

  function back() {
    if (Object.keys(pendingEdits).length || pendingEmail !== undefined) void save(false, "upload");
    else showStep("upload");
  }

  return (
    <section className="intake guided-intake" aria-labelledby="evidence-heading">
      <IntakeSteps active={step} />
      <h2 id="evidence-heading" tabIndex={-1} ref={heading}>{title}</h2>
      <p className="sr-only" role="status">{announcement}</p>
      {error && (
        <div className="intake-block">
          <Alert>{error}</Alert>
          <Action secondary disabled={busy} onClick={() => { setError(""); retryLoad((current) => current + 1); }}>
            {review ? "Reload latest review" : "Reload evidence"}
          </Action>
        </div>
      )}
      {!review && !error && <p role="status">Loading evidence…</p>}

      {step === "upload" && review && (
        <>
          {!correctionId && <p>Choose fictional vendor documents or upload your own demo files.</p>}
          {affectedField && !affectedFile && editField(affectedField)}
          {affectedFile && <ul className="intake-list">{fileRow(affectedFile, true)}</ul>}
          {!affectedField && !affectedFile && (
            <VendorDesktop addFiles={addFiles} disabled={busy} secondary={canAdvance} />
          )}
          {!!progress.length && (
            <ul className="intake-list" aria-label="Upload progress">
              {progress.map((item) => (
                <li key={item.id} className="intake-row" data-upload-error={item.error || undefined}>
                  <div><strong>{item.name}</strong><p>{item.status}</p></div>
                  {item.error && <div className="intake-actions">
                    <Action secondary disabled={busy} aria-label={`Retry ${item.name}`} onClick={() => {
                      const job = jobs.current.get(item.id);
                      if (job) void processFiles([job]);
                    }}>Retry upload</Action>
                    <Action secondary disabled={busy} aria-label={`Dismiss ${item.name}`} onClick={() => {
                      jobs.current.delete(item.id);
                      setProgress((previous) => previous.filter(({ id }) => id !== item.id));
                    }}>Dismiss</Action>
                  </div>}
                </li>
              ))}
            </ul>
          )}
          {!!review.files.length && !correctionId && (
            <div className="intake-block">
              <p>{review.files.length} {review.files.length === 1 ? "file" : "files"} ready</p>
              <ul className="intake-list" aria-label="Uploaded evidence">{review.files.map((file) => fileRow(file))}</ul>
            </div>
          )}
          {correctionId && (
            <Disclosure label="Other evidence and details">
              {(affectedField || affectedFile) && <VendorDesktop addFiles={addFiles} disabled={busy} secondary />}
              <ul className="intake-list">
                {review.files.filter(({ id }) => id !== affectedFile?.id).map((file) => fileRow(file, true))}
              </ul>
              {visibleFields.filter((field) => field !== affectedField).map(editField)}
            </Disclosure>
          )}
          {canAdvance && (
            <Action onClick={() => {
              if (correctionId && Object.keys(pendingEdits).length) void save(false, "review");
              else showStep("review");
            }}>{correctionId ? "Review changes" : "Review details"}</Action>
          )}
        </>
      )}

      {step === "review" && review && (
        <form className="intake-block" data-slot="form"
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (canAdvance) void save(true);
          }}>
          {correctionId && (
            <div className="intake-block">
              <p className="intake-metadata">Changed items</p>
              <ul className="intake-list change-summary" aria-label="Changed items">
                {changedFiles.map(({ id, name }) => <li key={id}>{name}</li>)}
                {changedFields.map((field) => <li key={field}>{fields[field]} · {values[field] || "Cleared"}</li>)}
              </ul>
            </div>
          )}
          {(!!issues.length || !!needsAttention.length) && (
            <section className="intake-block" aria-labelledby="review-attention">
              <h3 id="review-attention">Items to review</h3>
              {!!issues.length && <ul className="intake-list intake-issues">
                {issues.map((issue, index) => <li key={index}>{issue.message}</li>)}
              </ul>}
              {!!needsAttention.length && <div className="intake-grid">{needsAttention.map(editField)}</div>}
            </section>
          )}
          {fieldGroups.map(({ label, fields: group }) => {
            const editable = group.filter((field) => visibleFields.includes(field) && !needsAttention.includes(field));
            if (!editable.length) return null;
            const paymentFallback = label === "Payment" && !values.holder;
            const summary = label === "Business" ? values.legalName
              : label === "Tax" ? values.gstRegistered === "yes" ? "GST registered" : "Tax details"
              : values.holder || "Account holder needed";
            return (
              <div key={label} className="review-group">
                <h3>{label}</h3>
                {summary && <p className={paymentFallback ? "intake-metadata" : undefined}>{summary}</p>}
                <Disclosure label={`Edit ${label.toLowerCase()} details`}>
                  <div className="intake-grid">{editable.map(editField)}</div>
                </Disclosure>
              </div>
            );
          })}
          <Disclosure label="Evidence requirements">
            <ul className="intake-list">
              {preview?.required.map((item) => (
                <li key={item.kind}>{item.present ? "Provided" : "Needed"} · {item.label}</li>
              ))}
            </ul>
          </Disclosure>
          <div className="intake-field">
            <label htmlFor="decision-email">Decision email <span className="intake-metadata">(optional)</span></label>
            <input id="decision-email" type="email" autoComplete="email" maxLength={254} disabled={busy}
              value={pendingEmail ?? review.contactEmail ?? ""} onChange={(event) => setPendingEmail(event.target.value)}
              aria-describedby="decision-email-help" />
            <p id="decision-email-help" className="intake-metadata">Use the configured demo inbox to receive your approval or follow-up by email.</p>
          </div>
          <div className="intake-actions">
            <Action type="submit" disabled={!canAdvance}>{correctionId ? "Resubmit" : "Submit for review"}</Action>
            <Action secondary disabled={busy} onClick={back}>Back</Action>
            {(!!Object.keys(pendingEdits).length || pendingEmail !== undefined) &&
              <Action secondary disabled={busy} onClick={() => void save(false)}>Save changes</Action>}
          </div>
        </form>
      )}
    </section>
  );
}

function ReviewField({ field, value, candidates, busy, edited, onChange }: {
  field: IntakeField; value: string; candidates: Candidate[]; busy: boolean; edited: boolean;
  onChange: (value: string) => void;
}) {
  const id = "intake-" + field;
  return (
    <div className="intake-field" data-slot="form-field">
      <label htmlFor={id}>{fields[field]}</label>
      {field === "entityType" || field === "gstRegistered" ? (
        <SelectField id={id} value={value} onChange={onChange} disabled={busy}
          options={field === "entityType" ? [["company", "Company"], ["proprietor", "Sole proprietor"]]
            : [["yes", "Registered"], ["no", "Unregistered"]]} />
      ) : (
        <input id={id} value={value} onChange={(event) => onChange(event.target.value)}
          maxLength={160} disabled={busy} />
      )}
      {!!candidates.length && (
        <Disclosure label="Source evidence">
          <ul className="intake-list">
            {candidates.map(({ source }, index) => (
              <li key={`${source.fileId}-${source.page}-${index}`}>
                <strong>{source.name}, page {source.page}</strong>
                <p className="intake-excerpt">{source.excerpt}</p>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
      {edited && <p className="intake-metadata">Vendor-entered value</p>}
    </div>
  );
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "The file could not be processed. Try again.";
}
