import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { CalendarDays, ChevronRight } from "lucide-react";
import type { AppProfile } from "../auth/profile";
import { canViewManagementDashboard, roleLabel } from "../../lib/roles";
import { useManagementConstruction, useManagementIssuedDemands, useManagementReceipts, useManagementReportingUnits } from "./api";
import {
  buildConstructionHeatmap,
  buildManagementExceptions,
  buildReceiptTrend,
  buildTowerRisk,
  EMPTY_FILTERS,
  filterReportingData,
  numberValue,
} from "./reportingModel";
import {
  AgeingDistribution,
  ConstructionHeatmap,
  DashboardKpi,
  DashboardSection,
  ManagementExceptionList,
  ReceiptTrendChart,
  TowerRiskChart,
} from "./DashboardVisuals";
import "./dashboard.css";

type ShellContext = { profile: AppProfile };
const TODAY = new Date().toISOString().slice(0, 10);
const PERIOD_OPTIONS = [3, 6, 12] as const;

export function DashboardPage() {
  const { profile } = useOutletContext<ShellContext>();
  const allowed = canViewManagementDashboard(profile.role);
  const unitsQuery = useManagementReportingUnits(allowed);
  const demandsQuery = useManagementIssuedDemands(allowed);
  const receiptsQuery = useManagementReceipts(allowed);
  const constructionQuery = useManagementConstruction(allowed);
  const [tower, setTower] = useState("");
  const [periodMonths, setPeriodMonths] = useState<number>(6);

  const units = unitsQuery.data ?? [];
  const filtered = useMemo(
    () => filterReportingData(units, demandsQuery.data ?? [], receiptsQuery.data ?? [], constructionQuery.data ?? [], { ...EMPTY_FILTERS, tower }),
    [units, demandsQuery.data, receiptsQuery.data, constructionQuery.data, tower],
  );
  const towers = useMemo(() => [...new Set(units.map((row) => row.tower).filter((value): value is string => Boolean(value)))].sort(), [units]);
  const pending = filtered.units.filter((row) => numberValue(row.pending_amount) > 0);
  const overdueDemands = filtered.demands.filter((row) => row.demand_stage !== "current");
  const missedPromises = filtered.units.filter((row) => row.promised_date && row.promised_date < TODAY && numberValue(row.pending_amount) > 0);
  const trend = buildReceiptTrend(filtered.receipts, periodMonths);
  const currentMonth = trend.at(-1)?.amount ?? 0;
  const previousMonth = trend.at(-2)?.amount ?? 0;
  const receiptDelta = previousMonth > 0 ? Math.round(100 * (currentMonth - previousMonth) / previousMonth) : null;
  const exceptions = buildManagementExceptions(filtered.units, filtered.demands, TODAY);
  const towerRisk = buildTowerRisk(filtered.units, TODAY);
  const heatmap = buildConstructionHeatmap(filtered.construction);

  if (!allowed) {
    return <main className="workspace"><div className="loading-block">Your role does not have access to the management dashboard.</div></main>;
  }

  return (
    <main className="workspace management-dashboard executive-dashboard">
      <header className="executive-header">
        <div>
          <span className="executive-eyebrow">Daily management view</span>
          <h1>Management Dashboard</h1>
          <p>Collections, cash movement, construction progress, and cases needing intervention.</p>
        </div>
        <div className="executive-header-actions">
          <span className="dashboard-freshness"><CalendarDays size={14} /> As of {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
          <span className="role-pill">{roleLabel(profile.role)}</span>
        </div>
      </header>

      <section className="executive-controls" aria-label="Dashboard controls">
        <label><span>Cash trend</span><select value={periodMonths} onChange={(event) => setPeriodMonths(Number(event.target.value))}>{PERIOD_OPTIONS.map((months) => <option key={months} value={months}>Last {months} months</option>)}</select></label>
        <label><span>Tower</span><select value={tower} onChange={(event) => setTower(event.target.value)}><option value="">All towers</option>{towers.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        {tower ? <button className="dashboard-clear" type="button" onClick={() => setTower("")}>Clear tower</button> : null}
        <Link className="dashboard-report-link" to="/ledger">Open detailed reports <ChevronRight size={15} /></Link>
      </section>

      <section className="executive-kpis" aria-label="Key performance indicators">
        <DashboardKpi label="Pending collection" value={sumCurrency(pending.map((row) => row.pending_amount))} context={`${pending.length} units`} tone="danger" to={collectionLink(tower)} loading={unitsQuery.isLoading} error={unitsQuery.error} />
        <DashboardKpi label="Receipts this month" value={sumCurrency([currentMonth])} context={receiptDelta == null ? "No prior-month baseline" : `${receiptDelta >= 0 ? "+" : ""}${receiptDelta}% vs last month`} tone="success" to="/ledger?tab=receipts" loading={receiptsQuery.isLoading} error={receiptsQuery.error} />
        <DashboardKpi label="Overdue demand" value={sumCurrency(overdueDemands.map((row) => row.current_balance))} context={`${overdueDemands.length} open demands`} tone="warning" to="/document-generator" loading={demandsQuery.isLoading} error={demandsQuery.error} />
        <DashboardKpi label="Missed promises" value={sumCurrency(missedPromises.map((row) => row.promised_amount))} context={`${missedPromises.length} units`} tone="danger" to={`${collectionLink(tower)}&attention=promiseMissed`} loading={unitsQuery.isLoading} error={unitsQuery.error} />
        <DashboardKpi label="Attention required" value={String(exceptions.length)} context={`${exceptions.filter((row) => row.score >= 500).length} critical cases`} tone="neutral" to={`${collectionLink(tower)}&attention=hot`} loading={unitsQuery.isLoading || demandsQuery.isLoading} error={unitsQuery.error ?? demandsQuery.error} />
      </section>

      <section className="executive-grid executive-grid-primary">
        <DashboardSection title="Collection ageing" subtitle="Current pending amount by age of latest demand" query={unitsQuery} empty={!pending.length} action={{ label: "View collections", to: collectionLink(tower) }}>
          <AgeingDistribution rows={pending} to={collectionLink(tower)} />
        </DashboardSection>
        <DashboardSection title="Cash received" subtitle={`Monthly effective receipts - last ${periodMonths} months`} query={receiptsQuery} empty={!filtered.receipts.length} action={{ label: "View receipts", to: "/ledger?tab=receipts" }}>
          <ReceiptTrendChart rows={trend} />
        </DashboardSection>
      </section>

      <section className="executive-grid executive-grid-secondary">
        <DashboardSection title="Tower collection risk" subtitle="Ranked by pending amount, with overdue signals" query={unitsQuery} empty={!towerRisk.length} action={{ label: "View all towers", to: "/collections" }}>
          <TowerRiskChart rows={towerRisk.slice(0, 6)} />
        </DashboardSection>
        <DashboardSection title="Construction progress" subtitle="Completion across major milestones" query={constructionQuery} empty={!heatmap.rows.length} action={{ label: "Open construction", to: "/construction" }}>
          <ConstructionHeatmap data={heatmap} />
        </DashboardSection>
      </section>

      <DashboardSection title="Management exceptions" subtitle="Highest-priority cases requiring intervention" query={{ isLoading: unitsQuery.isLoading || demandsQuery.isLoading, error: unitsQuery.error ?? demandsQuery.error }} empty={!exceptions.length} action={{ label: "View all attention cases", to: `${collectionLink(tower)}&attention=hot` }}>
        <ManagementExceptionList rows={exceptions.slice(0, 8)} />
      </DashboardSection>

      <details className="dashboard-methodology"><summary>How these metrics are calculated</summary><p>Pending uses the reconciled collection worklist balance. Age starts at the latest demand date, then booking date. Receipts include imported and active operational receipts. Overdue demand includes overdue, reminder-due, and final-escalation stages. Construction percentages are weighted by eligible unit-milestones.</p></details>
    </main>
  );
}

function sumCurrency(values: Array<number | string | null | undefined>) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(values.reduce<number>((sum, value) => sum + numberValue(value), 0));
}

function collectionLink(tower: string) {
  const params = new URLSearchParams({ pending: "positive" });
  if (tower) params.set("tower", tower);
  return `/collections?${params.toString()}`;
}
