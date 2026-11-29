"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  browserRecovery,
  guestFetch,
  SessionExpiredError,
} from "@/lib/guest-client";
import { Action, Alert, IntakeSteps, WorkspaceShell } from "./ui";
import { VendorIntake } from "./vendor-intake";
import { IntakeRun } from "./intake-run";
import { ProcurementCases } from "./procurement-cases";
import type { CaseHistory } from "@/lib/case-access";
import type { CorrectionTarget } from "@/lib/decision-model";
import type { ProcurementCase } from "@/lib/procurement-cases";
import { activeDraftEvent, draftActivity, draftProgressInterval, draftRunEvent, type DraftEvent } from "@/lib/draft-intake";
import { AnimatedRunEvents } from "./animated-run-events";

type View =
  | { kind: "loading" | "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "ready"; record: CaseHistory | null; cases: ProcurementCase[] };
export function WorkspaceEntry({
  workspace,
  caseId,
}: {
  workspace: "vendor" | "procurement";
  caseId?: string;
}) {
  const vendor = workspace === "vendor";
  const [view, setView] = useState<View>({ kind: "loading" });
  const [attempt, retry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [correction, setCorrection] = useState<{ runId: string; id: string; target?: CorrectionTarget }>();
  const [correctionError, setCorrectionError] = useState("");
  const [selectedRun, setSelectedRun] = useState("");
  const [submittedRun, setSubmittedRun] = useState("");
  const [refreshError, setRefreshError] = useState(false);
  const pending = useRef(false);
  const router = useRouter();
  const path = caseId
    ? "/api/cases/" + encodeURIComponent(caseId)
    : vendor
      ? "/api/vendor/draft"
      : "/api/procurement/case";
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hasView = false;
    async function read() {
      if (hasView && document.hidden) {
        timer = setTimeout(read, 2000);
        return;
      }
      try {
        const result = await guestFetch(path, { signal: controller.signal });
        if (caseId && [401, 404].includes(result.status)) {
          setView({ kind: "unavailable" });
          return;
        }
        if (!result.ok) throw Error();
        const data = await result.json();
        const record: CaseHistory | null = caseId || !vendor ? data.case : data.draft;
        if (!controller.signal.aborted) {
          setRefreshError(false);
          const nextCases: ProcurementCase[] = data.cases ?? [];
          setView({
            kind: "ready",
            record,
            cases: nextCases,
          });
          hasView = true;
          const activeWork = !vendor && (
            caseId
              ? Boolean(activeDraftEvent(record?.intakeEvents ?? []) || (record?.runId && record.currentDecision?.runId !== record.runId))
              : nextCases.some((item) => item.draft ? item.draft.active : !item.decision || Boolean(item.stage))
          );
          if (!vendor || (caseId && record?.revisionId)) timer = setTimeout(read, activeWork ? draftProgressInterval : 2000);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (caseId && error instanceof SessionExpiredError)
          setView({ kind: "unavailable" });
        else if (hasView && !(error instanceof SessionExpiredError)) {
          setRefreshError(true);
          timer = setTimeout(read, 2000);
        }
        else
          setView({
            kind: "error",
            message:
              error instanceof Error && error.message === browserRecovery
                ? browserRecovery
                : "Unable to open this workspace. Try again.",
          });
      }
    }
    void read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, attempt, caseId, vendor]);

  async function openCorrection(record: CaseHistory, target?: CorrectionTarget) {
    if (pending.current || !record.runId) return;
    pending.current = true;
    setSaving(true);
    setCorrectionError("");
    try {
      const response = await guestFetch(`${path}/intake`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "correct", runId: record.runId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to open the correction.");
      setCorrection({ runId: record.runId, id: result.correctionId, target });
    } catch (error) {
      setCorrectionError(error instanceof Error ? error.message : "Unable to open the correction.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function submitted(runId: string) {
    setSubmittedRun(runId);
    setCorrection(undefined);
    setSelectedRun("");
    setView((current) =>
      current.kind === "ready" && current.record
        ? {
            ...current,
            record: {
              ...current.record,
              status: "submitted",
              runId,
              correctionId: undefined,
            },
          }
        : current,
    );
  }
  async function start() {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      const result = await guestFetch("/api/vendor/draft", { method: "POST" });
      if (!result.ok) throw Error();
      router.push("/vendor/cases/" + (await result.json()).draft.id);
    } catch {
      pending.current = false;
      setSaving(false);
      setView({
        kind: "error",
        message: "Unable to save the application. Try again.",
      });
    }
  }
  const vendorLink = (
    <Action asChild>
      <Link href="/vendor">Open Vendor Portal</Link>
    </Action>
  );
  let body;
  if (view.kind === "loading") body = <p role="status">Loading workspace…</p>;
  if (view.kind === "error")
    body = (
      <>
        <Alert>{view.message}</Alert>
        <Action
          onClick={() => {
            setView({ kind: "loading" });
            retry((value) => value + 1);
          }}
        >
          Try again
        </Action>
      </>
    );
  if (view.kind === "unavailable")
    body = (
      <>
        <h2>This case is unavailable in this browser</h2>
        {vendorLink}
      </>
    );
  if (view.kind === "ready") {
    const record = view.record;
    const history = record?.history ?? [];
    const past = history.find(({ runId }) => runId === selectedRun && runId !== record?.runId);
    const published = record?.currentDecision;
    const correctionId = record?.runId === correction?.runId ? correction?.id ?? record?.correctionId : record?.correctionId;
    const correctionAction = vendor && record && !correctionId && !past ? (target?: CorrectionTarget) => (
      <div className="intake-block">
        <Action disabled={saving} onClick={() => void openCorrection(record, target)}>
          {saving ? "Opening correction…" : target && "fileId" in target ? "Replace document" : "Correct details"}
        </Action>
        {correctionError && <Alert>{correctionError}</Alert>}
      </div>
    ) : undefined;
    const previousDecision = published && published.runId !== record?.runId && (
      <aside className="intake-block previous-decision" aria-label="Previous decision">
        <h3>Previous decision · {published.status}</h3>
        <p>{published.reason}</p>
        <p className="intake-metadata">Revision {published.revisionId}</p>
      </aside>
    );
    if (caseId && record)
      body = (
        <>
          {!vendor && record.status === "draft" && (
            <DraftProgress events={record.intakeEvents ?? []} />
          )}
          {record.status === "submitted" && !record.runId && (
            <div className="intake-block">
              <h2>Submitted application</h2>
              <p>There is no saved run for this application.</p>
            </div>
          )}
          {vendor && record.runId && !correctionId && <IntakeSteps active="decision" />}
          {vendor && (record.status === "draft" || correctionId) && !past && (
            <VendorIntake
              key={correctionId ?? record.id}
              caseId={record.id}
              correctionId={correctionId}
              correctionTarget={(correction?.runId === record.runId ? correction?.target : undefined) ?? published?.correctionTarget}
              submitted={submitted}
            />
          )}
          {record.runId && (
            <div className="case-run" hidden={Boolean(past || correctionId)}>
              <IntakeRun key={record.runId} caseId={record.id} runId={record.runId} vendor={vendor}
                focusOnMount={submittedRun === record.runId}
                autoRecover={submittedRun === record.runId}
                onDecision={() => {
                  if (submittedRun === record.runId) retry((value) => value + 1);
                }}
                correctionAction={correctionAction} previousDecision={previousDecision} />
            </div>
          )}
          {past && <IntakeRun key={past.runId} caseId={record.id} runId={past.runId} vendor={false} historical />}
          {history.length > 1 && !correctionId && (
            <details className="run-disclosure">
              <summary>Revision history</summary>
              <div className="intake-field history-control">
                <label htmlFor="revision-history">Revision history</label>
                <select id="revision-history" value={past?.runId ?? ""} onChange={(event) => setSelectedRun(event.target.value)}>
                  <option value="">Latest revision</option>
                  {history.filter(({ runId }) => runId !== record.runId).map(({ runId, revisionId, status }) => (
                    <option key={runId} value={runId}>{status ?? "Processing"} · {revisionId}</option>
                  ))}
                </select>
              </div>
            </details>
          )}
          {vendor && record.runId && !correctionId && (
            <Action secondary asChild>
              <Link href={"/procurement/cases/" + record.id}>
                View in Procurement Workspace
              </Link>
            </Action>
          )}
          {!vendor && (
            <Action secondary asChild>
              <Link href={`/procurement#case-${record.id}`}>Back to cases</Link>
            </Action>
          )}
        </>
      );
    else if (vendor)
      body = (
        <>
          <h2>{record ? "Saved draft" : "New application"}</h2>
          {record ? (
            <Action asChild>
              <Link href={"/vendor/cases/" + record.id}>
                Continue application
              </Link>
            </Action>
          ) : (
            <Action disabled={saving} onClick={start}>
              {saving ? "Saving application…" : "Start application"}
            </Action>
          )}
          {saving && (
            <span role="status" className="sr-only">
              Saving application
            </span>
          )}
        </>
      );
    else body = <ProcurementCases cases={view.cases} />;
  }
  return <WorkspaceShell workspace={workspace}>
    {view.kind === "ready" && refreshError && (
      <div>
        <Alert>Unable to refresh this workspace. Showing the last saved view.</Alert>
        <Action secondary onClick={() => retry((value) => value + 1)}>Refresh workspace</Action>
      </div>
    )}
    {body}
  </WorkspaceShell>;
}

function DraftProgress({ events }: { events: DraftEvent[] }) {
  const timeline = events.map(draftRunEvent);
  return (
    <section className="intake run-panel" aria-labelledby="draft-heading">
      <h2 id="draft-heading" className="run-heading">Application draft</h2>
      <p role="status">{draftActivity(events)}</p>
      {!!timeline.length && (
        <>
          <section aria-label="Live intake timeline" className="intake-block">
            <h3>Recent events</h3>
            <AnimatedRunEvents events={timeline} />
          </section>
          <details className="run-disclosure">
            <summary>Intake log</summary>
            <ol className="intake-list">
              {timeline.map(({ id, label, outcome, at }) => (
                <li key={id}>
                  <strong>{label} · {outcome}</strong>
                  {at !== undefined && <p className="intake-metadata"><time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleTimeString()}</time></p>}
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </section>
  );
}
