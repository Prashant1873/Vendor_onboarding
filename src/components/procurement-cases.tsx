"use client";

import Link from "next/link";
import { useState } from "react";
import type { ProcurementCase } from "@/lib/procurement-cases";
import { Action } from "./ui";

export function ProcurementCases({ cases }: { cases: ProcurementCase[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const term = search.trim().toLowerCase();
  const matches = cases.filter((row) => (!status || row.decision === status) &&
    (row.id.toLowerCase().includes(term) || row.supplier?.toLowerCase().includes(term)));
  if (!cases.length) return (
    <>
      <h2>No submitted applications yet</h2>
      <p>Submitted applications appear here.</p>
      <Action asChild><Link href="/vendor">Open Vendor Portal</Link></Action>
    </>
  );
  return (
    <section className="intake" aria-labelledby="case-list-heading">
      <h2 id="case-list-heading">Submitted applications</h2>
      <div className="intake-grid">
        <label className="intake-field">Search cases
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label className="intake-field">Status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option>Approved</option><option>Pending</option><option>Rejected</option>
          </select>
        </label>
      </div>
      {!matches.length ? (
        <div className="intake-block">
          <p role="status">No matching cases.</p>
          <Action secondary onClick={() => { setSearch(""); setStatus(""); }}>Clear filters</Action>
        </div>
      ) : (
        <div className="case-table-region" tabIndex={0} role="region" aria-label="Case results">
          <table className="case-table">
            <thead><tr><th scope="col">Supplier</th><th scope="col">Case ID</th><th scope="col">Status</th><th scope="col">Top finding</th><th scope="col">Revision</th><th scope="col">Last run</th><th scope="col">Case</th></tr></thead>
            <tbody>{matches.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.supplier ?? "Supplier unavailable"}</th>
                <td>{row.id}</td>
                <td>
                  <span>{row.decision ?? (row.stage ? "Processing" : "Awaiting review")}</span>
                  {row.decision && row.stage && <p>New revision processing</p>}
                </td>
                <td>{row.reason ?? "Decision pending"}</td>
                <td>{row.revisionId ?? "Unavailable"}</td>
                <td>{row.lastRunAt ? <time dateTime={new Date(row.lastRunAt).toISOString()}>{new Date(row.lastRunAt).toLocaleString()}</time> : "Unavailable"}</td>
                <td><Link className="run-source" href={`/procurement/cases/${row.id}`}>Open case</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
