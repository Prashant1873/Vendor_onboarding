"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { guestFetch } from "@/lib/guest-client";
import { fields, type Candidate, type EvidenceType } from "@/lib/intake-model";
import type { RunEvidenceTarget } from "@/lib/run-events";
import { Action, Alert } from "./ui";

export type SelectedEvidence = RunEvidenceTarget & { name: string; contentType: EvidenceType };

export function RunEvidence({ caseId, runId, revisionId, source, candidates, onClose }: {
  caseId: string; runId: string; revisionId: string; source: SelectedEvidence; candidates: Candidate[]; onClose: () => void;
}) {
  const [url, setUrl] = useState<string>();
  const [preview, setPreview] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const reducedMotion = useReducedMotion();
  const { fileId, generation, page: pageNumber, name, contentType } = source;
  const params = new URLSearchParams({ run: runId, revision: revisionId, generation, page: String(pageNumber) });
  const path = `/api/cases/${caseId}/files/${fileId}?${params}`;
  useEffect(() => {
    if (source.fileId) heading.current?.focus();
  }, [source]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const objectUrls: string[] = [];
    function makeUrl(blob: Blob) {
      const objectUrl = URL.createObjectURL(blob);
      objectUrls.push(objectUrl);
      return objectUrl;
    }
    async function load() {
      try {
        const response = await guestFetch(path, {
          signal,
          headers: contentType === "application/pdf" ? { Accept: "application/pdf" } : undefined,
        });
        if (!response.ok) throw new Error("Evidence unavailable");
        let original: Blob | undefined;
        let sourceUrl: string;
        if (response.headers.get("Content-Type")?.includes("application/json")) {
          sourceUrl = (await response.json()).url;
        } else {
          original = await response.blob();
          if (signal.aborted) return;
          sourceUrl = makeUrl(original);
        }
        if (signal.aborted) return;
        setUrl(sourceUrl);
        if (contentType !== "application/pdf") {
          setPreview(sourceUrl);
          return;
        }
        const { renderEvidencePage } = await import("@/lib/browser-evidence");
        if (!original) throw Error("The authorized PDF could not be loaded for preview.");
        const page = await renderEvidencePage(original, pageNumber, signal);
        if (!signal.aborted) setPreview(makeUrl(page));
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl));
    };
  }, [path, contentType, pageNumber, retry]);
  const original = url && contentType === "application/pdf" ? `${url}#page=${pageNumber}` : url;
  const excerpts = candidates.filter(({ source }) => source.fileId === fileId && source.generation === generation && source.page === pageNumber);
  return (
    <motion.div className="intake-block evidence-preview"
      initial={reducedMotion ? false : { x: -12, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={reducedMotion ? { duration: 0 } : {
        x: { type: "spring", visualDuration: 0.26, bounce: 0 },
        opacity: { duration: 0.16 },
      }}>
      <div className="intake-row">
        <h4 ref={heading} tabIndex={-1}>{name} · <span className="evidence-page">Page {pageNumber}</span></h4>
        <Action secondary onClick={onClose}>Close source</Action>
      </div>
      <p className="intake-metadata">Revision {revisionId}</p>
      {failed ? (
        <>
          <Alert>{original ? "Unable to render the preview." : "Unable to open the evidence."}</Alert>
          <Action secondary onClick={() => {
            setFailed(false);
            setPreview(undefined);
            setUrl(undefined);
            setRetry((value) => value + 1);
          }}>Retry evidence</Action>
        </>
      ) : preview ? (
        // eslint-disable-next-line @next/next/no-img-element -- The preview is an authorized file or locally rendered Blob.
        <img src={preview} className="run-document" referrerPolicy="no-referrer"
          alt={`${name}, page ${pageNumber}`} onError={() => setFailed(true)} />
      ) : <p role="status">Loading evidence…</p>}
      {original && <a href={original} target="_blank" rel="noreferrer">Open source document</a>}
      {excerpts.map(({ field, source }, index) => {
        const label = fields[field];
        const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const cleanedExcerpt = source.excerpt.replace(new RegExp(`^${escapedLabel}\\s*:\\s*`, "i"), "").trimStart();
        return (
          <blockquote key={`${field}-${index}`} className="intake-excerpt">
            <strong>{label}:</strong> {cleanedExcerpt}
          </blockquote>
        );
      })}
    </motion.div>
  );
}
