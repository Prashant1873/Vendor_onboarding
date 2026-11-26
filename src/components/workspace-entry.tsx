"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  browserRecovery,
  guestFetch,
  SessionExpiredError,
} from "@/lib/guest-client";
import { Action, Alert, WorkspaceShell } from "./ui";
import { VendorIntake } from "./vendor-intake";
import { IntakeRun } from "./intake-run";

type CaseSummary = {
  id: string;
  status: "draft" | "submitted";
  runId?: string;
};
type View =
  | { kind: "loading" | "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "ready"; record: CaseSummary | null };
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
  const pending = useRef(false);
  const router = useRouter();
  const path = caseId
    ? "/api/cases/" + encodeURIComponent(caseId)
    : vendor
      ? "/api/vendor/draft"
      : "/api/procurement/case";
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const result = await guestFetch(path, { signal: controller.signal });
        if (caseId && [401, 404].includes(result.status)) {
          setView({ kind: "unavailable" });
          return;
        }
        if (!result.ok) throw Error();
        const data = await result.json();
        if (!controller.signal.aborted)
          setView({
            kind: "ready",
            record: caseId || !vendor ? data.case : data.draft,
          });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (caseId && error instanceof SessionExpiredError)
          setView({ kind: "unavailable" });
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
    return () => controller.abort();
  }, [path, attempt, caseId, vendor]);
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
    if (caseId && record)
      body = (
        <>
          <span className="status">{record.status}</span>
          <h2>
            {record.status === "draft"
              ? "Saved draft"
              : "Submitted application"}
          </h2>
          <dl>
            <dt>Case ID</dt>
            <dd>{record.id}</dd>
          </dl>
          {vendor && record.status === "draft" && (
            <VendorIntake
              key={record.id}
              caseId={record.id}
              submitted={() => {
                setView({ kind: "loading" });
                retry((value) => value + 1);
              }}
            />
          )}
          {record.runId && (
            <IntakeRun
              key={record.runId}
              caseId={record.id}
              runId={record.runId}
              vendor={vendor}
            />
          )}
          {vendor && (
            <Action secondary asChild>
              <Link href={"/procurement/cases/" + record.id}>
                View in Procurement Workspace
              </Link>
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
    else if (record)
      body = (
        <>
          <h2>Submitted application</h2>
          <p>{record.id}</p>
          <Action asChild>
            <Link href={"/procurement/cases/" + record.id}>Open case</Link>
          </Action>
        </>
      );
    else
      body = (
        <>
          <h2>No submitted applications yet</h2>
          <p>Submitted applications appear here.</p>
          {vendorLink}
        </>
      );
  }
  return <WorkspaceShell workspace={workspace}>{body}</WorkspaceShell>;
}
