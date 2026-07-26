import { useMemo, useState, type ReactNode } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Download, FileSpreadsheet, Info } from "lucide-react";
import type { AppProfile } from "../auth/profile";
import { formatCurrency, formatDate } from "../../lib/format";
import { canViewManagementDashboard, roleLabel } from "../../lib/roles";
import { useManagementConstruction, useManagementIssuedDemands, useManagementReceipts, useManagementReportingUnits } from "./api";
import { exportCsv, exportExcel } from "./exports";
import { aggregate, attentionUnits, buildStaffOptions, buildStaffWorkload, EMPTY_FILTERS, filterReportingData, numberValue } from "./reportingModel";
import type { AggregateRow, ConstructionReportRow, DashboardFilters, ReportingUnitRow } from "./types";
import "./dashboard.css";

type ShellContext = { profile: AppProfile };
const today = new Date().toISOString().slice(0, 10);

export function DashboardPage() {
  const { profile } = useOutletContext<ShellContext>();
  const allowed = canViewManagementDashboard(profile.role);
  const unitsQuery = useManagementReportingUnits(allowed);
  const demandsQuery = useManagementIssuedDemands(allowed);
  const receiptsQuery = useManagementReceipts(allowed);
  const constructionQuery = useManagementConstruction(allowed);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const units = unitsQuery.data ?? [];
  const demands = demandsQuery.data ?? [];
  const receipts = receiptsQuery.data ?? [];
  const construction = constructionQuery.data ?? [];
  const staffOptions = useMemo(() => buildStaffOptions(units), [units]);
  const filtered = useMemo(() => filterReportingData(units, demands, receipts, construction, filters), [units, demands, receipts, construction, filters]);
  const pending = filtered.units.filter((row) => numberValue(row.pending_amount) > 0);
  const attention = attentionUnits(filtered.units);
  const ageing = aggregate(pending, (row) => ageLabel(row.ageing_band), (row) => numberValue(row.pending_amount));
  const demandStages = aggregate(filtered.demands, (row) => label(row.demand_stage), (row) => numberValue(row.current_balance));
  const receiptsByMonth = aggregate(filtered.receipts, (row) => row.receipt_month?.slice(0, 7) ?? "Undated", (row) => numberValue(row.received_amount));
  const receiptsByTower = aggregate(filtered.receipts, (row) => row.tower || "Unassigned", (row) => numberValue(row.received_amount));
  const receiptsBySource = aggregate(filtered.receipts, (row) => row.payment_source, (row) => numberValue(row.received_amount));
  const towerStatus = aggregate(filtered.units, (row) => `${row.tower || "Unassigned"} · ${label(row.status_bucket)}`, (row) => numberValue(row.pending_amount));
  const workload = buildStaffWorkload(filtered.units, staffOptions, today);

  if (!allowed) return <main className="workspace"><div className="loading-block">Your role does not have access to management reporting.</div></main>;

  return (
    <main className="workspace management-dashboard reporting-dashboard">
      <header className="topbar management-dashboard-topbar">
        <div className="page-heading dashboard-heading"><div><h1>Dashboard & Reporting</h1><p>Reconciled operational metrics with drill-downs and exportable detail.</p></div><span className="role-pill">{roleLabel(profile.role)}</span></div>
      </header>

      <DashboardFiltersPanel filters={filters} setFilters={setFilters} units={units} construction={construction} staff={staffOptions} />

      <section className="report-kpi-strip" aria-label="Key performance indicators">
        <Kpi label="Pending collection" value={formatCurrency(pending.reduce((sum, row) => sum + numberValue(row.pending_amount), 0))} detail={`${pending.length} units`} to={collectionLink(filters)} tone="danger" loading={unitsQuery.isLoading} error={unitsQuery.error} />
        <Kpi label="Issued demand balance" value={formatCurrency(filtered.demands.reduce((sum, row) => sum + numberValue(row.current_balance), 0))} detail={`${filtered.demands.length} demands`} to="/document-generator" tone="warning" loading={demandsQuery.isLoading} error={demandsQuery.error} />
        <Kpi label="Receipts" value={formatCurrency(filtered.receipts.reduce((sum, row) => sum + numberValue(row.received_amount), 0))} detail={`${filtered.receipts.length} rows`} to="/ledger?tab=receipts" tone="success" loading={receiptsQuery.isLoading} error={receiptsQuery.error} />
        <Kpi label="Attention units" value={String(attention.length)} detail={`${attention.filter((row) => row.is_hot).length} hot`} to="/units" tone="danger" loading={unitsQuery.isLoading} error={unitsQuery.error} />
      </section>

      <div className="report-grid two">
        <ReportCard title="Pending collection ageing" subtitle="Exact outstanding by ageing reference" query={unitsQuery} empty={!ageing.length}>
          <BarComparison rows={ageing} currency to={collectionLink(filters)} />
          <AggregateTable rows={ageing} first="Age band" amount="Pending" />
        </ReportCard>
        <ReportCard title="Issued demands by stage" subtitle="Mutually exclusive operational demand stages" query={demandsQuery} empty={!demandStages.length}>
          <BarComparison rows={demandStages} currency to="/document-generator" />
          <AggregateTable rows={demandStages} first="Stage" amount="Balance" />
        </ReportCard>
      </div>

      <ReportCard title="Receipts" subtitle="Effective receipts by month, tower, and payment/funding source" query={receiptsQuery} empty={!filtered.receipts.length} actions={<ExportButtons name="management-receipts" rows={filtered.receipts as unknown as Record<string, unknown>[]} />}>
        <div className="report-grid three"><MiniAggregate title="By month" rows={receiptsByMonth} /><MiniAggregate title="By tower" rows={receiptsByTower} /><MiniAggregate title="By payment source" rows={receiptsBySource} /></div>
      </ReportCard>

      <ReportCard title="Construction completion" subtitle="Tower, floor, and milestone completion; construction records are not date-filtered" query={constructionQuery} empty={!filtered.construction.length} actions={<ExportButtons name="construction-completion" rows={filtered.construction as unknown as Record<string, unknown>[]} />}>
        <ConstructionTable rows={filtered.construction} />
      </ReportCard>

      <div className="report-grid two">
        <ReportCard title="Collection staff workload" subtitle="Owned or assigned cases, hot cases, follow-ups, and promises" query={unitsQuery} empty={!workload.length} actions={<ExportButtons name="collection-workload" rows={workload as unknown as Record<string, unknown>[]} />}>
          <div className="table-shell dashboard-table-shell"><table className="unit-table dashboard-table"><thead><tr><th>Staff</th><th>Cases</th><th>Pending</th><th>Hot</th><th>Overdue follow-ups</th><th>Promises</th><th>Missed</th><th></th></tr></thead><tbody>{workload.map((row) => <tr key={row.key}><td><strong>{row.key}</strong></td><td>{row.count}</td><td>{formatCurrency(row.amount)}</td><td>{row.hot}</td><td>{row.overdueFollowUps}</td><td>{row.promises}</td><td>{row.missedPromises}</td><td><Link to={`/collections?assignee=${encodeURIComponent(staffOptions.find((option) => option.name === row.key)?.id ?? "")}`}>Open</Link></td></tr>)}</tbody></table></div>
        </ReportCard>
        <ReportCard title="Tower / status breakdown" subtitle="Unit count and pending value" query={unitsQuery} empty={!towerStatus.length}>
          <BarComparison rows={towerStatus.slice(0, 12)} currency to="/units" />
          <AggregateTable rows={towerStatus} first="Tower · Status" amount="Pending" />
        </ReportCard>
      </div>

      <ReportCard title="Units requiring management attention" subtitle="Hot collections, overdue work, missed promises, data issues, or missing classification" query={unitsQuery} empty={!attention.length} actions={<ExportButtons name="management-attention-units" rows={attention as unknown as Record<string, unknown>[]} />}>
        <AttentionTable rows={attention} />
      </ReportCard>

      <details className="detail-card metric-definitions"><summary><Info size={16} /> Metric definitions and reconciliation notes</summary><dl>
        <Definition term="Pending collection">`collection_worklist.financial_pending_amount`, floored at zero. It reconciles demand less receipt credit when demand exists; otherwise it uses positive ledger balance.</Definition>
        <Definition term="Ageing">Latest demand date is the ageing start. Booking date is the fallback; rows without either date are Unaged. Bands are calendar days: 0–30, 31–60, 61–90, and 91+.</Definition>
        <Definition term="Issued demands">Only issued/open `operational_demand_cases`. Final escalation wins, then reminder due, then overdue, then current, so a demand appears in one stage only.</Definition>
        <Definition term="Receipts">Effective imported plus active operational receipts. Amount uses `total_received_amount`, falling back to credit amount, and excludes negative values.</Definition>
        <Definition term="Construction">`construction_progress_summary`; completion is completed eligible unit-milestones divided by eligible unit-milestones. Reopened records are not complete.</Definition>
        <Definition term="Filters">Tower/status apply wherever those dimensions exist. Date uses unit demand/booking reference, demand issued date, and receipt date. Milestone applies to demands/construction; staff applies to collection-unit metrics.</Definition>
      </dl></details>
    </main>
  );
}

function DashboardFiltersPanel({ filters, setFilters, units, construction, staff }: { filters: DashboardFilters; setFilters: (value: DashboardFilters) => void; units: ReportingUnitRow[]; construction: ConstructionReportRow[]; staff: { id: string; name: string }[] }) {
  const towers = unique(units.map((row) => row.tower)); const statuses = unique(units.map((row) => row.status_bucket));
  const milestones = [...new Map(construction.map((row) => [row.milestone_id, row.milestone_label])).entries()];
  const field = (key: keyof DashboardFilters, value: string) => setFilters({ ...filters, [key]: value });
  return <section className="detail-card report-filters"><label>From<input type="date" value={filters.dateFrom} onChange={(event) => field("dateFrom", event.target.value)} /></label><label>To<input type="date" value={filters.dateTo} onChange={(event) => field("dateTo", event.target.value)} /></label><Select label="Tower" value={filters.tower} options={towers.map((x) => [x, x])} onChange={(v) => field("tower", v)} /><Select label="Status" value={filters.status} options={statuses.map((x) => [x, label(x)])} onChange={(v) => field("status", v)} /><Select label="Milestone" value={filters.milestone} options={milestones} onChange={(v) => field("milestone", v)} /><Select label="Staff" value={filters.staffId} options={staff.map((x) => [x.id, x.name])} onChange={(v) => field("staffId", v)} /><button className="secondary-button compact" onClick={() => setFilters(EMPTY_FILTERS)}>Clear</button></section>;
}

function Select({ label: text, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) { return <label>{text}<select value={value} onChange={(event) => onChange(event.target.value)}><option value="">All</option>{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>; }

function Kpi({ label: text, value, detail, to, tone, loading, error }: { label: string; value: string; detail: string; to: string; tone: string; loading: boolean; error: Error | null }) { return <Link className={`report-kpi ${tone}`} to={to}><span>{text}</span>{loading ? <strong>Loading…</strong> : error ? <strong>Unavailable</strong> : <strong>{value}</strong>}<small>{error ? error.message : detail} · Drill down</small></Link>; }

function ReportCard({ title, subtitle, query, empty, actions, children }: { title: string; subtitle: string; query: { isLoading: boolean; error: Error | null }; empty: boolean; actions?: ReactNode; children: ReactNode }) { return <section className="detail-card dashboard-card report-card"><div className="section-title-row"><div><h3>{title}</h3><p>{subtitle}</p></div>{actions}</div>{query.isLoading ? <State text={`Loading ${title.toLowerCase()}…`} /> : query.error ? <State error text={query.error.message} /> : empty ? <State text="No rows match the current filters." /> : children}</section>; }
function State({ text, error = false }: { text: string; error?: boolean }) { return <div className={error ? "form-error report-state" : "loading-block report-state"}>{text}</div>; }
function ExportButtons({ name, rows }: { name: string; rows: Record<string, unknown>[] }) { return <div className="report-actions"><button className="secondary-button compact" onClick={() => exportCsv(name, rows)}><Download size={14} /> CSV</button><button className="secondary-button compact" onClick={() => exportExcel(name, rows)}><FileSpreadsheet size={14} /> Excel</button></div>; }

function BarComparison({ rows, currency = false, to }: { rows: AggregateRow[]; currency?: boolean; to: string }) { const max = Math.max(1, ...rows.map((row) => row.amount || row.count)); return <div className="report-bars">{rows.map((row) => <Link className="report-bar-row" to={to} key={row.key} aria-label={`Open ${row.key} operational records`}><span title={row.key}>{row.key}</span><div><i style={{ width: `${Math.max(2, 100 * (row.amount || row.count) / max)}%` }} /></div><strong>{currency ? formatCurrency(row.amount) : row.count}</strong></Link>)}</div>; }
function AggregateTable({ rows, first, amount }: { rows: AggregateRow[]; first: string; amount: string }) { return <div className="table-shell dashboard-table-shell"><table className="unit-table dashboard-table compact-report-table"><thead><tr><th>{first}</th><th>Rows</th><th>{amount}</th></tr></thead><tbody>{rows.map((row) => <tr key={row.key}><td>{row.key}</td><td>{row.count}</td><td>{formatCurrency(row.amount)}</td></tr>)}</tbody></table></div>; }
function MiniAggregate({ title, rows }: { title: string; rows: AggregateRow[] }) { return <section className="report-subsection"><h4>{title}</h4><AggregateTable rows={rows} first={title.replace("By ", "")} amount="Received" /></section>; }

function ConstructionTable({ rows }: { rows: ConstructionReportRow[] }) { return <div className="table-shell dashboard-table-shell"><table className="unit-table dashboard-table"><thead><tr><th>Tower</th><th>Floor</th><th>Milestone</th><th>Eligible</th><th>Complete</th><th>Reopened</th><th>Remaining</th><th>Completion</th><th></th></tr></thead><tbody>{rows.map((row) => <tr key={`${row.milestone_id}:${row.tower}:${row.floor_raw}`}><td>{row.tower}</td><td>{row.floor_raw || "—"}</td><td>{row.milestone_label}</td><td>{row.eligible_unit_count}</td><td>{row.completed_unit_count}</td><td>{row.reopened_unit_count}</td><td>{row.remaining_unit_count}</td><td>{numberValue(row.completion_percent).toFixed(1)}%</td><td><Link to={`/construction?tower=${encodeURIComponent(row.tower)}&milestone=${encodeURIComponent(row.milestone_id)}`}>Open</Link></td></tr>)}</tbody></table></div>; }
function AttentionTable({ rows }: { rows: ReportingUnitRow[] }) { return <div className="table-shell dashboard-table-shell"><table className="unit-table dashboard-table"><thead><tr><th>Unit</th><th>Tower</th><th>Status</th><th>Pending</th><th>Age</th><th>Attention</th><th>Next follow-up</th><th></th></tr></thead><tbody>{rows.map((row) => <tr key={row.unit_id}><td><strong>{row.unit_id}</strong></td><td>{row.tower || "—"}</td><td>{label(row.status_bucket)}</td><td>{formatCurrency(row.pending_amount)}</td><td>{row.age_days == null ? "Unaged" : `${row.age_days} days`}</td><td><span className="attention-tags">{row.attention_reasons.map(label).join(" · ")}</span></td><td>{row.next_follow_up_at ? formatDate(row.next_follow_up_at.slice(0, 10)) : "—"}</td><td><Link to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}>Open</Link></td></tr>)}</tbody></table></div>; }
function Definition({ term, children }: { term: string; children: ReactNode }) { return <div><dt>{term}</dt><dd>{children}</dd></div>; }
function unique(values: (string | null)[]) { return [...new Set(values.filter((value): value is string => Boolean(value)))].sort(); }
function label(value: string | null | undefined) { return value ? value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "Unspecified"; }
function ageLabel(value: ReportingUnitRow["ageing_band"]) { return ({ "0_30": "0–30 days", "31_60": "31–60 days", "61_90": "61–90 days", "91_plus": "91+ days", unaged: "Unaged", not_pending: "Not pending" })[value]; }
function collectionLink(filters: DashboardFilters) { const params = new URLSearchParams({ pending: "positive" }); if (filters.tower) params.set("tower", filters.tower); if (filters.status) params.set("status", filters.status); if (filters.staffId) params.set("assignee", filters.staffId); return `/collections?${params}`; }
