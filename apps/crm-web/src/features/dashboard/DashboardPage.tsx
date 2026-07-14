import { Link, useOutletContext } from "react-router-dom";
import { AlertTriangle, BarChart3, BellRing, Building2, CalendarClock, CheckCircle2, Clock3, History } from "lucide-react";
import type { ReactNode } from "react";
import type { AppProfile } from "../auth/profile";
import { formatCurrency, formatDate } from "../../lib/format";
import { canViewManagementDashboard, roleLabel } from "../../lib/roles";
import {
  useManagementCollectionSummary,
  useManagementConstructionVisibility,
  useManagementHotCollectionRows,
  useManagementStaffCollectionSummary,
  useManagementTowerCollectionSummary,
} from "./api";
import type { CollectionConstructionTriggerRow } from "../collections/types";
import { paymentPlanDueAmount } from "../units/paymentPlanNormalizer";
import type { ManagementHotCollectionRow, ManagementStaffCollectionSummary, ManagementTowerCollectionSummary } from "./types";

type ShellContext = {
  profile: AppProfile;
};

export function DashboardPage() {
  const { profile } = useOutletContext<ShellContext>();
  const canViewDashboard = canViewManagementDashboard(profile.role);
  const summary = useManagementCollectionSummary(canViewDashboard);
  const towers = useManagementTowerCollectionSummary(canViewDashboard);
  const staff = useManagementStaffCollectionSummary(canViewDashboard);
  const hotRows = useManagementHotCollectionRows(canViewDashboard);
  const construction = useManagementConstructionVisibility(canViewDashboard);

  if (!canViewDashboard) {
    return (
      <main className="workspace">
        <div className="loading-block">Your role does not have access to the management dashboard.</div>
      </main>
    );
  }

  const isLoading = summary.isLoading || towers.isLoading || staff.isLoading || hotRows.isLoading || construction.isLoading;
  const error = summary.error ?? towers.error ?? staff.error ?? hotRows.error ?? construction.error;
  const summaryData = summary.data;
  const constructionData = construction.data?.snapshot;

  return (
    <main className="workspace management-dashboard">
      <header className="topbar management-dashboard-topbar">
        <div className="page-heading dashboard-heading">
          <div>
            <h1>Management Dashboard</h1>
            <p>
              Collection overview for pending units, urgent follow-ups, promises, staff workload, and ledger receipts.
            </p>
          </div>
          <span className="role-pill">{roleLabel(profile.role)}</span>
        </div>
      </header>

      {isLoading ? (
        <div className="loading-block">Loading management dashboard</div>
      ) : error ? (
        <div className="form-error">{error instanceof Error ? error.message : "Unable to load management dashboard"}</div>
      ) : (
        <>
          <section className="metric-grid management-kpis">
            <DashboardMetric
              tone="red"
              icon={<BarChart3 size={18} />}
              label="Pending Collection"
              value={formatCurrency(summaryData?.pending_amount_total ?? 0)}
              detail={`${summaryData?.pending_unit_count ?? 0} units`}
            />
            <DashboardMetric
              tone="amber"
              icon={<AlertTriangle size={18} />}
              label="Hot Clients"
              value={String(summaryData?.hot_count ?? 0)}
              detail={`${summaryData?.overdue_follow_up_count ?? 0} overdue follow-ups`}
            />
            <DashboardMetric
              tone="blue"
              icon={<CalendarClock size={18} />}
              label="Promises"
              value={String(summaryData?.promise_due_count ?? 0)}
              detail={`${summaryData?.promise_missed_count ?? 0} missed`}
            />
            <DashboardMetric
              tone="green"
              icon={<Building2 size={18} />}
              label="Receipts This Month"
              value={formatCurrency(summaryData?.receipts_this_month ?? 0)}
              detail={`${summaryData?.today_follow_up_count ?? 0} due today`}
            />
          </section>

          <section className="metric-grid management-kpis construction-dashboard-kpis">
            <DashboardMetric
              tone="green"
              icon={<CheckCircle2 size={18} />}
              label="Milestones Complete"
              value={String(constructionData?.completedUnitMilestones ?? 0)}
              detail={`${constructionData?.completionPercent ?? 0}% of ${constructionData?.trackedUnitMilestones ?? 0} tracked`}
            />
            <DashboardMetric
              tone="amber"
              icon={<BellRing size={18} />}
              label="Collection Triggers"
              value={String(constructionData?.pendingTriggerCount ?? 0)}
              detail={`${constructionData?.activeTriggerCount ?? 0} active evidence records`}
            />
            <DashboardMetric
              tone="blue"
              icon={<History size={18} />}
              label="Triggers Reviewed"
              value={String((constructionData?.acknowledgedTriggerCount ?? 0) + (constructionData?.dismissedTriggerCount ?? 0))}
              detail={`${constructionData?.acknowledgedTriggerCount ?? 0} acknowledged · ${constructionData?.dismissedTriggerCount ?? 0} dismissed`}
            />
            <DashboardMetric
              tone="red"
              icon={<Clock3 size={18} />}
              label="Oldest Pending"
              value={`${constructionData?.oldestPendingDays ?? 0} days`}
              detail="Since collection became eligible"
            />
          </section>

          <DashboardCard title="Construction Collection Queue" subtitle="Milestone evidence awaiting or recording CRM review">
            <ConstructionTriggerTable rows={construction.data?.triggers ?? []} />
          </DashboardCard>

          <section className="management-grid">
            <DashboardCard title="Tower Collection" subtitle="Pending and received by tower">
              <TowerTable rows={towers.data ?? []} />
            </DashboardCard>

            <DashboardCard title="Staff Workload" subtitle="Owners and active follow-up assignees">
              <StaffTable rows={staff.data ?? []} />
            </DashboardCard>
          </section>

          <DashboardCard title="Hot And Urgent Clients" subtitle="Operational list linked back to Collections">
            <HotRowsTable rows={hotRows.data ?? []} />
          </DashboardCard>
        </>
      )}
    </main>
  );
}

function ConstructionTriggerTable({ rows }: { rows: CollectionConstructionTriggerRow[] }) {
  if (!rows.length) return <div className="loading-block">No active construction collection triggers right now.</div>;
  const ordered = [...rows].sort((left, right) => {
    if (left.disposition_status === right.disposition_status) return left.became_eligible_at.localeCompare(right.became_eligible_at);
    return left.disposition_status === "pending" ? -1 : right.disposition_status === "pending" ? 1 : 0;
  });

  return (
    <div className="table-shell dashboard-table-shell">
      <table className="unit-table dashboard-table construction-trigger-dashboard-table">
        <thead><tr><th>Unit</th><th>Milestone</th><th>Eligible</th><th>Plan Amount</th><th>Review</th><th></th></tr></thead>
        <tbody>
          {ordered.slice(0, 10).map((row) => (
            <tr key={row.trigger_key}>
              <td><div className="stacked-cell"><strong>{row.unit_id}</strong><span>{row.tower} · Floor {row.floor_raw || "-"}</span></div></td>
              <td><div className="stacked-cell"><strong>{row.milestone_label}</strong><span>{row.payment_plan_milestone_raw || "Payment milestone"}</span></div></td>
              <td><div className="stacked-cell"><strong>{formatDateTime(row.became_eligible_at)}</strong><span>{pendingAgeLabel(row)}</span></div></td>
              <td>{formatCurrency(paymentPlanDueAmount({ due_amount: row.due_amount, raw_values: row.payment_plan_raw_values }))}</td>
              <td><span className={`collection-trigger-chip ${row.disposition_status}`}>{row.disposition_status}</span></td>
              <td><Link className="secondary-button compact" to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}>Open</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function pendingAgeLabel(row: CollectionConstructionTriggerRow) {
  if (row.disposition_status !== "pending") return row.disposition_at ? `Reviewed ${formatDateTime(row.disposition_at)}` : "Reviewed";
  const eligibleAt = new Date(row.became_eligible_at).getTime();
  if (Number.isNaN(eligibleAt)) return "Pending";
  const days = Math.max(0, Math.floor((Date.now() - eligibleAt) / (24 * 60 * 60 * 1000)));
  return `${days} day${days === 1 ? "" : "s"} pending`;
}

function DashboardMetric({
  tone,
  icon,
  label,
  value,
  detail,
}: {
  tone: "red" | "amber" | "blue" | "green";
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className={`metric-card dashboard-metric ${tone}`}>
      <div className="metric-icon-row">
        {icon}
        <span>{label}</span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function DashboardCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="detail-card dashboard-card">
      <div className="section-title-row">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function TowerTable({ rows }: { rows: ManagementTowerCollectionSummary[] }) {
  if (!rows.length) return <div className="loading-block">No tower collection rows are available.</div>;

  return (
    <div className="table-shell dashboard-table-shell">
      <table className="unit-table dashboard-table">
        <thead>
          <tr>
            <th>Tower</th>
            <th>Pending</th>
            <th>Units</th>
            <th>Hot</th>
            <th>Overdue</th>
            <th>Receipts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.tower}>
              <td><strong>{row.tower}</strong></td>
              <td>{formatCurrency(row.pending_amount_total)}</td>
              <td>{row.pending_unit_count}</td>
              <td>{row.hot_count}</td>
              <td>{row.overdue_follow_up_count}</td>
              <td>{formatCurrency(row.receipts_this_month)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StaffTable({ rows }: { rows: ManagementStaffCollectionSummary[] }) {
  if (!rows.length) return <div className="loading-block">No assignable collection staff found.</div>;

  return (
    <div className="table-shell dashboard-table-shell">
      <table className="unit-table dashboard-table">
        <thead>
          <tr>
            <th>Staff</th>
            <th>Role</th>
            <th>Owned</th>
            <th>Assigned</th>
            <th>Hot</th>
            <th>Next</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.user_id}>
              <td>
                <div className="stacked-cell">
                  <strong>{row.display_name || row.email || row.user_id}</strong>
                  <span>{formatCurrency(row.pending_amount_total)}</span>
                </div>
              </td>
              <td>{row.role.replace(/_/g, " ")}</td>
              <td>{row.owned_case_count}</td>
              <td>{row.assigned_work_count}</td>
              <td>{row.hot_count}</td>
              <td>{formatDateTime(row.next_follow_up_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HotRowsTable({ rows }: { rows: ManagementHotCollectionRow[] }) {
  if (!rows.length) return <div className="loading-block">No hot or urgent collection rows right now.</div>;

  return (
    <div className="table-shell dashboard-table-shell">
      <table className="unit-table dashboard-table hot-collection-table">
        <thead>
          <tr>
            <th>Unit</th>
            <th>Customer</th>
            <th>Pending</th>
            <th>Status</th>
            <th>Promise</th>
            <th>Follow-up</th>
            <th>Assigned</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.unit_id}>
              <td>
                <div className="stacked-cell">
                  <strong>{row.unit_id}</strong>
                  <span>{row.tower || "-"}</span>
                </div>
              </td>
              <td>
                <div className="stacked-cell">
                  <strong>{row.customer_display_name || "Customer"}</strong>
                  <span>{row.hot_reason || row.customer_city || "-"}</span>
                </div>
              </td>
              <td>{formatCurrency(row.financial_pending_amount)}</td>
              <td>
                <div className="stacked-cell">
                  <strong>{(row.priority || "normal").replace(/_/g, " ")}</strong>
                  <span>{(row.collection_status || "open").replace(/_/g, " ")}</span>
                </div>
              </td>
              <td>
                <div className="stacked-cell">
                  <strong>{formatCurrency(row.promised_amount)}</strong>
                  <span>{formatDate(row.promised_date)}</span>
                </div>
              </td>
              <td>
                <div className="stacked-cell">
                  <strong>{formatDateTime(row.next_follow_up_at)}</strong>
                  <span>{row.overdue_follow_up_count} overdue / {row.today_follow_up_count} today</span>
                </div>
              </td>
              <td>{row.assigned_user_names.length ? row.assigned_user_names.join(", ") : "-"}</td>
              <td>
                <Link className="secondary-button compact" to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}>
                  Open
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${formatDate(date.toISOString().slice(0, 10))} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
}
