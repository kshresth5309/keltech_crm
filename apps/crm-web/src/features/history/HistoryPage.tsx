import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock3, ExternalLink, List, RotateCcw, Table2 } from "lucide-react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import type { AppProfile } from "../auth/profile";
import { HISTORY_PAGE_SIZE, useHistory } from "./api";
import { compareHistoryFields, formatHistoryValue, humanizeHistoryToken } from "./historyModel";
import type { HistoryFilters, HistoryRow } from "./types";
import styles from "./history.module.css";

const emptyFilters: HistoryFilters = { unit: "", module: "", entityType: "", action: "", actor: "", dateFrom: "", dateTo: "" };
const modules = ["unit", "ledger", "booking", "receipt", "collection", "construction", "document", "generated_document"];
const entityTypes = ["unit_status", "booking", "payment_plan", "receipt", "collection_case", "collection_interaction", "collection_follow_up", "collection_trigger_disposition", "construction_progress", "construction_milestone", "construction_payment_plan_link", "unit_document", "unit_document_deletion", "generated_document", "demand_event", "demand_receipt_allocation", "document_template", "document_generation_constants", "document_bank_account"];
const actions = ["imported", "insert", "update", "delete", "create", "save", "revise", "supersede", "cancel", "completed", "complete", "reopen", "review", "request_delete", "approved", "rejected", "allocate", "reverse", "issued", "submitted", "version"];

export function HistoryPage() {
  const { profile } = useOutletContext<{ profile: AppProfile }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<HistoryFilters>({ ...emptyFilters, unit: searchParams.get("unit") ?? "" });
  const [page, setPage] = useState(0);
  const [view, setView] = useState<"timeline" | "table">("timeline");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const history = useHistory(filters, page);
  const pageCount = Math.max(1, Math.ceil((history.data?.count ?? 0) / HISTORY_PAGE_SIZE));

  useEffect(() => {
    const requestedUnit = searchParams.get("unit") ?? "";
    setFilters((current) => current.unit === requestedUnit ? current : { ...current, unit: requestedUnit });
    setPage(0);
  }, [searchParams]);

  function updateFilter<K extends keyof HistoryFilters>(key: K, value: HistoryFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(0);
    if (key === "unit") {
      const next = new URLSearchParams(searchParams);
      value ? next.set("unit", value) : next.delete("unit");
      setSearchParams(next, { replace: true });
    }
  }

  return (
    <main className={styles.workspace}>
      <header className={styles.header}>
        <div><span className={styles.eyebrow}>Audit workspace</span><h1>Unified Version History</h1><p>Role-filtered evidence and operational changes visible to {profile.display_name || profile.email}.</p></div>
        <div className={styles.viewSwitch} aria-label="History view">
          <button className={view === "timeline" ? styles.active : ""} onClick={() => setView("timeline")}><List size={16} />Timeline</button>
          <button className={view === "table" ? styles.active : ""} onClick={() => setView("table")}><Table2 size={16} />Table</button>
        </div>
      </header>

      <section className={styles.filters} aria-label="History filters">
        <label><span>Unit</span><input value={filters.unit} onChange={(event) => updateFilter("unit", event.target.value)} placeholder="K1-101" /></label>
        <FilterSelect label="Module" value={filters.module} values={modules} onChange={(value) => updateFilter("module", value)} />
        <FilterSelect label="Entity type" value={filters.entityType} values={entityTypes} onChange={(value) => updateFilter("entityType", value)} />
        <FilterSelect label="Action" value={filters.action} values={actions} onChange={(value) => updateFilter("action", value)} />
        <label><span>Actor</span><input value={filters.actor} onChange={(event) => updateFilter("actor", event.target.value)} placeholder="Name or user ID" /></label>
        <label><span>From</span><input type="date" value={filters.dateFrom} onChange={(event) => updateFilter("dateFrom", event.target.value)} /></label>
        <label><span>To</span><input type="date" value={filters.dateTo} onChange={(event) => updateFilter("dateTo", event.target.value)} /></label>
        <button className={styles.reset} onClick={() => { setFilters(emptyFilters); setSearchParams({}, { replace: true }); setPage(0); }}><RotateCcw size={15} />Reset</button>
      </section>

      <div className={styles.resultMeta}><span>{history.data?.count ?? 0} visible events</span><span>Newest first · read only</span></div>
      {history.isLoading ? <div className={styles.state}>Loading history…</div> : null}
      {history.error ? <div className={styles.error}>{history.error.message}</div> : null}
      {!history.isLoading && !history.error && !history.data?.rows.length ? <div className={styles.state}><Clock3 size={24} /><strong>No matching history</strong><span>Adjust the filters or date range.</span></div> : null}
      {history.data?.rows.length ? view === "timeline" ? (
        <div className={styles.timeline}>{history.data.rows.map((row) => <TimelineEvent key={row.history_id} row={row} expanded={expandedId === row.history_id} onToggle={() => setExpandedId((current) => current === row.history_id ? null : row.history_id)} />)}</div>
      ) : (
        <HistoryTable rows={history.data.rows} expandedId={expandedId} onToggle={setExpandedId} />
      ) : null}

      <footer className={styles.pagination}>
        <button disabled={page === 0} onClick={() => setPage((current) => current - 1)}><ChevronLeft size={16} />Previous</button>
        <span>Page {page + 1} of {pageCount}</span>
        <button disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>Next<ChevronRight size={16} /></button>
      </footer>
    </main>
  );
}

function FilterSelect({ label, value, values, onChange }: { label: string; value: string; values: string[]; onChange: (value: string) => void }) {
  return <label><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">All</option>{values.map((item) => <option key={item} value={item}>{humanizeHistoryToken(item)}</option>)}</select></label>;
}

function TimelineEvent({ row, expanded, onToggle }: { row: HistoryRow; expanded: boolean; onToggle: () => void }) {
  return <article className={styles.event}>
    <div className={styles.marker} data-source={row.source_kind}><Clock3 size={14} /></div>
    <div className={styles.eventBody}>
      <div className={styles.eventTop}><div><span className={styles.source} data-source={row.source_kind}>{row.source_label}</span><strong>{row.summary}</strong></div><time>{formatDateTime(row.occurred_at)}</time></div>
      <div className={styles.meta}><span>{humanizeHistoryToken(row.module)}</span><span>{humanizeHistoryToken(row.action)}</span>{row.unit_id ? <span>Unit {row.unit_id}</span> : null}<span>{row.actor_label}</span></div>
      <div className={styles.actions}><button onClick={onToggle}>{expanded ? "Hide comparison" : "Compare fields"}</button>{row.related_path ? <Link to={row.related_path}>{row.related_label || "Open record"}<ExternalLink size={13} /></Link> : null}</div>
      {expanded ? <Comparison row={row} /> : null}
    </div>
  </article>;
}

function HistoryTable({ rows, expandedId, onToggle }: { rows: HistoryRow[]; expandedId: string | null; onToggle: (id: string | null) => void }) {
  return <div className={styles.tableWrap}><table><thead><tr><th>When</th><th>Source</th><th>Unit</th><th>Module / entity</th><th>Action</th><th>Actor</th><th>Summary</th><th /></tr></thead><tbody>{rows.map((row) => <HistoryTableRows key={row.history_id} row={row} expanded={expandedId === row.history_id} onToggle={() => onToggle(expandedId === row.history_id ? null : row.history_id)} />)}</tbody></table></div>;
}

function HistoryTableRows({ row, expanded, onToggle }: { row: HistoryRow; expanded: boolean; onToggle: () => void }) {
  return <><tr><td>{formatDateTime(row.occurred_at)}</td><td><span className={styles.source} data-source={row.source_kind}>{row.source_label}</span></td><td>{row.unit_id ?? "—"}</td><td>{humanizeHistoryToken(row.module)}<small>{humanizeHistoryToken(row.entity_type)}</small></td><td>{humanizeHistoryToken(row.action)}</td><td>{row.actor_label}</td><td>{row.summary}{row.related_path ? <small><Link to={row.related_path}>Open {row.related_label || "record"} <ExternalLink size={11} /></Link></small> : null}</td><td><button className={styles.rowButton} onClick={onToggle}>Compare</button></td></tr>{expanded ? <tr><td colSpan={8}><Comparison row={row} /></td></tr> : null}</>;
}

export function Comparison({ row }: { row: HistoryRow }) {
  const comparisons = useMemo(() => compareHistoryFields(row), [row]);
  if (!comparisons.length) return <p className={styles.noDiff}>This event has no field-level payload.</p>;
  return <div className={styles.comparison}><div className={styles.compareHeader}><span>Field</span><span>Before</span><span>After</span></div>{comparisons.map((item) => <div key={item.field} className={item.changed ? styles.changed : ""}><strong>{humanizeHistoryToken(item.field)}</strong><pre>{formatHistoryValue(item.before)}</pre><pre>{formatHistoryValue(item.after)}</pre></div>)}</div>;
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
