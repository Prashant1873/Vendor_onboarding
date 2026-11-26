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
    let objectUrl: string | undefined;
    async function load() {
      try {
        const response = await guestFetch(path, { signal: controller.signal });
        if (!response.ok) throw new Error("Evidence unavailable");
        if (response.headers.get("Content-Type")?.includes("application/json")) {
          const signed = (await response.json()).url;
          if (!controller.signal.aborted) setUrl(signed);
        } else {
          const blob = await response.blob();
          if (controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, retry]);
  const preview = url && contentType === "application/pdf" ? `${url}#page=${pageNumber}` : url;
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
        <h4 ref={heading} tabIndex={-1}>{name} · Page {pageNumber}</h4>
        <Action secondary onClick={onClose}>Close source</Action>
      </div>
      <p className="intake-metadata">Revision {revisionId}</p>
      {failed ? (
        <>
          <Alert>Unable to open the evidence. Try again.</Alert>
          <Action secondary onClick={() => { setFailed(false); setRetry((value) => value + 1); }}>Retry evidence</Action>
        </>
      ) : preview ? (
        <>
          <iframe src={preview} className="run-document" referrerPolicy="no-referrer" title={`${name}, page ${pageNumber}`} />
          <a href={preview} target="_blank" rel="noreferrer">Open source document</a>
        </>
      ) : <p role="status">Loading evidence…</p>}
      {excerpts.map(({ field, source }, index) => (
        <blockquote key={`${field}-${index}`} className="intake-excerpt">
          <strong>{fields[field]}</strong> {source.excerpt}
        </blockquote>
      ))}
    </motion.div>
  );
}
