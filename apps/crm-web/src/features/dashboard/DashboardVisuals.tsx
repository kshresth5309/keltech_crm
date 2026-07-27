import type { ReactNode } from "react";
import { AlertCircle, ArrowUpRight, Banknote, Clock3, IndianRupee, Siren } from "lucide-react";
import { Link } from "react-router-dom";
import type { ReportingUnitRow } from "./types";
import { numberValue } from "./reportingModel";

type QueryState = { isLoading: boolean; error: Error | null };

export function DashboardKpi({ label, value, context, tone, to, loading, error }: { label: string; value: string; context: string; tone: "danger" | "warning" | "success" | "neutral"; to: string; loading: boolean; error: Error | null }) {
  const icon = tone === "success" ? <Banknote size={15} /> : tone === "warning" ? <Clock3 size={15} /> : tone === "danger" ? <Siren size={15} /> : <AlertCircle size={15} />;
  return (
    <Link className={`executive-kpi ${tone}`} to={to}>
      {icon}<span>{label}</span><strong>{loading ? "Loading..." : error ? "Unavailable" : value}</strong>
      <small>{error ? "Source unavailable" : context}</small><ArrowUpRight className="executive-kpi-open" size={14} />
    </Link>
  );
}

export function DashboardSection({ title, subtitle, query, empty, action, children }: { title: string; subtitle: string; query: QueryState; empty: boolean; action: { label: string; to: string }; children: ReactNode }) {
  return (
    <section className="executive-card">
      <header><div><h2>{title}</h2><p>{subtitle}</p></div><Link to={action.to}>{action.label}<ArrowUpRight size={14} /></Link></header>
      {query.isLoading ? <DashboardState>Loading summary...</DashboardState> : query.error ? <DashboardState error>Unable to load this summary.</DashboardState> : empty ? <DashboardState>No matching data.</DashboardState> : children}
    </section>
  );
}

function DashboardState({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={`executive-state${error ? " error" : ""}`}>{children}</div>;
}

const AGE_BANDS = [
  { key: "0_30", label: "0-30 days", tone: "current" },
  { key: "31_60", label: "31-60 days", tone: "watch" },
  { key: "61_90", label: "61-90 days", tone: "risk" },
  { key: "91_plus", label: "91+ days", tone: "critical" },
  { key: "unaged", label: "Unaged", tone: "unknown" },
] as const;

export function AgeingDistribution({ rows, to }: { rows: ReportingUnitRow[]; to: string }) {
  const bands = AGE_BANDS.map((band) => {
    const matches = rows.filter((row) => row.ageing_band === band.key);
    return { ...band, amount: matches.reduce((sum, row) => sum + numberValue(row.pending_amount), 0), count: matches.length };
  }).filter((band) => band.count > 0);
  const total = bands.reduce((sum, band) => sum + band.amount, 0) || 1;

  return (
    <div className="ageing-visual">
      <div className="ageing-stack" role="group" aria-label={bands.map((band) => `${band.label}: ${formatCompactCurrency(band.amount)}`).join(", ")}>
        {bands.map((band) => <Link key={band.key} className={`ageing-segment ${band.tone}`} to={`${to}&ageing=${band.key}`} style={{ width: `${100 * band.amount / total}%` }} title={`${band.label}: ${formatCurrency(band.amount)} across ${band.count} units`}><span /></Link>)}
      </div>
      <div className="ageing-legend">
        {bands.map((band) => <Link key={band.key} to={`${to}&ageing=${band.key}`}><i className={band.tone} /><span>{band.label}<small>{band.count} units</small></span><strong>{formatCompactCurrency(band.amount)}</strong></Link>)}
      </div>
    </div>
  );
}

export function ReceiptTrendChart({ rows }: { rows: Array<{ key: string; label: string; amount: number; count: number }> }) {
  const max = Math.max(1, ...rows.map((row) => row.amount));
  return (
    <div className="cash-chart" role="group" aria-label={`Monthly receipts: ${rows.map((row) => `${row.label} ${formatCompactCurrency(row.amount)}`).join(", ")}`}>
      <div className="cash-chart-bars">
        {rows.map((row) => <Link key={row.key} to={`/ledger?tab=receipts&month=${row.key}`} className="cash-bar-column" title={`${row.label}: ${formatCurrency(row.amount)} from ${row.count} receipts`}><strong>{formatCompactCurrency(row.amount)}</strong><div><i style={{ height: `${Math.max(row.amount ? 8 : 2, 100 * row.amount / max)}%` }} /></div><span>{row.label}</span></Link>)}
      </div>
    </div>
  );
}

export function TowerRiskChart({ rows }: { rows: Array<{ tower: string; amount: number; units: number; overdue: number; missedPromises: number; hot: number }> }) {
  const max = Math.max(1, ...rows.map((row) => row.amount));
  return (
    <div className="tower-risk-list">
      {rows.map((row) => <Link key={row.tower} to={`/collections?pending=positive&tower=${encodeURIComponent(row.tower)}`}><div className="tower-risk-heading"><strong>{row.tower}</strong><span>{formatCompactCurrency(row.amount)} - {row.units} units</span></div><div className="tower-risk-track"><i style={{ width: `${Math.max(3, 100 * row.amount / max)}%` }} /></div><div className="tower-risk-signals">{row.overdue > 0 ? <span className="critical">{row.overdue} overdue</span> : null}{row.missedPromises > 0 ? <span className="warning">{row.missedPromises} missed promise{row.missedPromises === 1 ? "" : "s"}</span> : null}{row.hot > 0 ? <span>{row.hot} hot</span> : null}</div></Link>)}
    </div>
  );
}

export function ConstructionHeatmap({ data }: { data: { milestones: Array<{ id: string; label: string }>; rows: Array<{ tower: string; cells: Array<{ milestoneId: string; eligible: number; completed: number; percent: number | null }> }> } }) {
  return (
    <div className="construction-heatmap-wrap">
      <div className="construction-heatmap" style={{ gridTemplateColumns: `84px repeat(${data.milestones.length}, minmax(86px, 1fr))` }}>
        <span className="heatmap-corner">Tower</span>
        {data.milestones.map((milestone) => <span className="heatmap-column" key={milestone.id} title={milestone.label}>{milestone.label}</span>)}
        {data.rows.map((row) => <HeatmapRow key={row.tower} tower={row.tower} cells={row.cells} />)}
      </div>
      <div className="heatmap-scale"><span>Not started</span><i className="level-1" /><i className="level-2" /><i className="level-3" /><i className="level-4" /><span>Complete</span></div>
    </div>
  );
}

function HeatmapRow({ tower, cells }: { tower: string; cells: Array<{ milestoneId: string; eligible: number; completed: number; percent: number | null }> }) {
  return <><strong className="heatmap-tower">{tower}</strong>{cells.map((cell) => <Link key={cell.milestoneId} to={`/construction?tower=${encodeURIComponent(tower)}&milestone=${encodeURIComponent(cell.milestoneId)}`} className={`heatmap-cell ${heatLevel(cell.percent)}`} title={cell.percent == null ? "No eligible units" : `${cell.percent}% - ${cell.completed}/${cell.eligible} units`}><strong>{cell.percent == null ? "-" : `${cell.percent}%`}</strong><small>{cell.percent == null ? "No data" : `${cell.completed}/${cell.eligible}`}</small></Link>)}</>;
}

export function ManagementExceptionList({ rows }: { rows: Array<ReportingUnitRow & { reason: string | null; score: number }> }) {
  return (
    <div className="exception-list">
      <div className="exception-list-header" aria-hidden="true"><span /><span>Unit</span><span>Reason</span><span>Pending</span><span>Age</span><span>Owner</span><span /></div>
      {rows.map((row, index) => <Link key={row.unit_id} to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}><span className="exception-rank">{index + 1}</span><div className="exception-unit"><strong>{row.unit_id}</strong><small>{row.tower || "Unassigned tower"} - {label(row.status_bucket)}</small></div><span className={`exception-reason ${row.score >= 500 ? "critical" : row.score >= 250 ? "warning" : ""}`}>{row.reason}</span><strong className="exception-amount"><IndianRupee size={13} />{formatIndianNumber(numberValue(row.pending_amount))}</strong><span className="exception-age">{row.age_days == null ? "Unaged" : `${row.age_days}d`}</span><span className="exception-owner">{row.assigned_user_names?.[0] || "Unassigned"}</span><ArrowUpRight className="exception-open" size={14} /></Link>)}
    </div>
  );
}

function heatLevel(percent: number | null) { if (percent == null) return "empty"; if (percent >= 90) return "level-4"; if (percent >= 60) return "level-3"; if (percent >= 30) return "level-2"; return "level-1"; }
function label(value: string | null | undefined) { return value ? value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "Unspecified"; }
function formatIndianNumber(value: number) { return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value); }
function formatCurrency(value: number) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value); }
function formatCompactCurrency(value: number) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 }).format(value); }
