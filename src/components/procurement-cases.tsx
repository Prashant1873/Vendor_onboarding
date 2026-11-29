"use client";

import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import type { ProcurementCase } from "@/lib/procurement-cases";
import { Action, SelectField, StatusBadge } from "./ui";

const statuses = [
  ["all", "All statuses"],
  ["draft", "Draft"],
  ["Approved", "Approved"],
  ["Pending", "Pending"],
  ["Rejected", "Rejected"],
] as const;
const pageSize = 8;

export function ProcurementCases({ cases }: { cases: ProcurementCase[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const reducedMotion = useReducedMotion();
  const [returnId] = useState(() => typeof window === "undefined" ? "" : window.location.hash.slice(1));
  const [requestedPage, setRequestedPage] = useState(() =>
    Math.max(0, Math.floor(cases.findIndex(({ id }) => "case-" + id === returnId) / pageSize)));
  const term = search.trim().toLowerCase();
  const matches = cases.filter((row) => (status === "all" || (status === "draft" ? row.draft : row.decision === status)) &&
    (row.id.toLowerCase().includes(term) || row.supplier?.toLowerCase().includes(term)));
  const pageCount = Math.ceil(matches.length / pageSize);
  const page = Math.min(requestedPage, Math.max(0, pageCount - 1));
  const visibleCases = matches.slice(page * pageSize, (page + 1) * pageSize);

  useEffect(() => {
    if (returnId.startsWith("case-")) document.getElementById(returnId)?.focus();
  }, [returnId]);

  useEffect(() => {
    if (!filtersOpen) return;
    const desktop = matchMedia("(min-width: 768px)");
    function closeOnDesktop() {
      if (desktop.matches) setFiltersOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [filtersOpen]);

  function changeStatus(value: string) {
    setStatus(value);
    setRequestedPage(0);
  }

  if (!cases.length) return (
    <>
      <h2>No applications yet</h2>
      <p>Applications appear when the vendor starts.</p>
      <Action asChild><Link href="/vendor">Open Vendor Portal</Link></Action>
    </>
  );

  return (
    <section className="intake case-list" aria-labelledby="case-list-heading">
      <h2 id="case-list-heading">Applications</h2>
      <div className="case-filters">
        <label className="intake-field">Search cases
          <input type="search" placeholder="Supplier or case ID" value={search} onChange={(event) => {
            setSearch(event.target.value);
            setRequestedPage(0);
          }} />
        </label>
        <div className="intake-field case-status-filter">
          <label htmlFor="case-status">Status</label>
          <SelectField id="case-status" value={status} options={statuses} onChange={changeStatus} />
        </div>
        <Dialog.Root open={filtersOpen} onOpenChange={setFiltersOpen}>
          <Dialog.Trigger asChild>
            <Action secondary className="case-filter-trigger">{status === "all" ? "Filters" : `Filters · ${status}`}</Action>
          </Dialog.Trigger>
          <Dialog.Portal forceMount>
            <AnimatePresence>
              {filtersOpen && (
                <Dialog.Overlay asChild forceMount>
                  <motion.div className="intake-overlay" initial={reducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.16 }} />
                </Dialog.Overlay>
              )}
            </AnimatePresence>
            <AnimatePresence>
              {filtersOpen && (
                <Dialog.Content asChild forceMount aria-describedby={undefined} onCloseAutoFocus={(event) => {
                  if (matchMedia("(min-width: 768px)").matches) {
                    event.preventDefault();
                    document.getElementById("case-status")?.focus();
                  }
                }}>
                  <motion.div className="filter-sheet" data-slot="sheet-content"
                    initial={reducedMotion ? false : { x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
                    transition={reducedMotion ? { duration: 0 } : { type: "spring", visualDuration: 0.26, bounce: 0 }}>
                    <Dialog.Title>Filter cases</Dialog.Title>
                    <div className="intake-field">
                      <label htmlFor="sheet-status">Status</label>
                      <SelectField id="sheet-status" value={status} options={statuses} onChange={changeStatus} />
                    </div>
                    <Dialog.Close asChild><Action>Done</Action></Dialog.Close>
                  </motion.div>
                </Dialog.Content>
              )}
            </AnimatePresence>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      {!matches.length ? (
        <div className="intake-block">
          <p role="status">No matching cases.</p>
          <Action secondary onClick={() => { setSearch(""); changeStatus("all"); }}>Clear filters</Action>
        </div>
      ) : (
        <>
          <div className="case-table-region" tabIndex={0} role="region" aria-label="Case results">
            <table className="case-table" data-slot="data-table">
              <thead>
                <tr>
                  <th scope="col">Supplier</th>
                  <th scope="col">Status</th>
                  <th scope="col">Reason or progress</th>
                  <th scope="col">Latest activity</th>
                </tr>
              </thead>
              <tbody>
                {visibleCases.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      <Link className="run-source" id={"case-" + row.id} href={`/procurement/cases/${row.id}`}
                        aria-label={`Open case: ${row.supplier ?? (row.draft ? "New application" : "Supplier unavailable")}`}>
                        {row.supplier ?? (row.draft ? "New application" : "Supplier unavailable")}
                      </Link>
                    </th>
                    <td>
                      <StatusBadge tone={row.decision === "Approved" ? "approved" : row.decision === "Pending" ? "pending" :
                        row.decision === "Rejected" ? "rejected" : "progress"}>
                        {row.decision ?? (row.draft ? "Draft" : row.stage ? "Processing" : "Awaiting review")}
                      </StatusBadge>
                      {row.decision && row.stage && <p className="intake-metadata">New revision processing</p>}
                    </td>
                    <td>{row.reason ?? row.draft?.activity ?? "Decision pending"}</td>
                    <td>{row.lastRunAt ? (
                      <time dateTime={new Date(row.lastRunAt).toISOString()}>
                        {new Date(row.lastRunAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    ) : "Unavailable"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <nav className="case-pagination" aria-label="Case pages" data-slot="pagination">
              <Action secondary disabled={page === 0} onClick={() => setRequestedPage(page - 1)}>Previous</Action>
              <span aria-live="polite">Page {page + 1} of {pageCount}</span>
              <Action secondary disabled={page + 1 === pageCount} onClick={() => setRequestedPage(page + 1)}>Next</Action>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
