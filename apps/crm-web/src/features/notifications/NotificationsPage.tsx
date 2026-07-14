import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { BellRing, Check, RotateCcw, Search, X } from "lucide-react";
import type { AppProfile } from "../auth/profile";
import { canManageAllCollections, canViewCrmNotifications, roleLabel } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { paymentPlanDueAmount, paymentPlanDuePercent } from "../units/paymentPlanNormalizer";
import { saveCrmNotificationStatus, useCrmNotifications, useRefreshCrmNotifications } from "./api";
import { filterNotifications, summarizeNotifications } from "./notificationModel";
import type { CrmNotificationStatus } from "./types";

type ShellContext = { profile: AppProfile };

export function NotificationsPage() {
  const { profile } = useOutletContext<ShellContext>();
  const canView = canViewCrmNotifications(profile.role);
  const notifications = useCrmNotifications(canView);
  const refresh = useRefreshCrmNotifications();
  const canReset = canManageAllCollections(profile.role);
  const [status, setStatus] = useState<"all" | CrmNotificationStatus>("pending");
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows = notifications.data ?? [];
  const summary = useMemo(() => summarizeNotifications(rows), [rows]);
  const visible = useMemo(() => filterNotifications(rows, status, search), [rows, search, status]);

  if (!canView) {
    return <main className="workspace"><div className="loading-block">Your role does not have access to CRM notifications.</div></main>;
  }

  async function update(notificationId: string, nextStatus: "pending" | "acknowledged" | "dismissed") {
    const note = notes[notificationId]?.trim() ?? "";
    if ((nextStatus === "dismissed" || nextStatus === "pending") && !note) {
      setError("Add a note before dismissing or resetting a notification.");
      return;
    }
    setBusyId(notificationId);
    setError(null);
    try {
      await saveCrmNotificationStatus({ notificationId, status: nextStatus, note: note || undefined });
      setNotes((current) => ({ ...current, [notificationId]: "" }));
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update the notification.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="workspace notification-page">
      <header className="topbar">
        <div className="page-heading dashboard-heading">
          <div>
            <h1>CRM Notifications</h1>
            <p>Durable construction-to-collection alerts with shared review state and evidence snapshots.</p>
          </div>
          <span className="role-pill">{roleLabel(profile.role)}</span>
        </div>
      </header>

      {notifications.isLoading ? <div className="loading-block">Loading CRM notifications</div> : notifications.error ? (
        <div className="form-error">{notifications.error.message}</div>
      ) : (
        <>
          <section className="metric-grid notification-metrics">
            <NotificationMetric label="Pending" value={summary.pending} detail={`${summary.oldestPendingDays} days oldest`} tone="amber" />
            <NotificationMetric label="Acknowledged" value={summary.acknowledged} detail="CRM review recorded" tone="green" />
            <NotificationMetric label="Dismissed" value={summary.dismissed} detail="Closed with reason" tone="blue" />
            <NotificationMetric label="Withdrawn" value={summary.withdrawn} detail="Eligibility no longer active" tone="red" />
          </section>

          <section className="notification-toolbar card-panel">
            <div className="global-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit, tower, customer, or milestone" /></div>
            <div className="notification-status-tabs">
              {(["pending", "acknowledged", "dismissed", "withdrawn", "all"] as const).map((option) => (
                <button type="button" className={status === option ? "active" : ""} key={option} onClick={() => setStatus(option)}>
                  {option === "all" ? `All ${summary.total}` : option}
                </button>
              ))}
            </div>
          </section>

          {error ? <div className="form-error">{error}</div> : null}
          {!visible.length ? <div className="empty-panel">No notifications match this view.</div> : (
            <section className="notification-list">
              {visible.map((row) => {
                const dueAmount = paymentPlanDueAmount({ due_amount: row.due_amount, raw_values: row.payment_plan_raw_values });
                const duePercent = paymentPlanDuePercent({ due_percent: row.due_percent, raw_values: row.payment_plan_raw_values });
                const actionable = row.notification_status !== "withdrawn";
                return (
                  <article className={`notification-card ${row.notification_status}`} key={row.notification_id}>
                    <div className="notification-card-icon"><BellRing size={19} /></div>
                    <div className="notification-card-body">
                      <div className="notification-card-heading">
                        <div>
                          <span className="eyebrow">Construction collection trigger</span>
                          <h2>{row.unit_id} · {row.milestone_label}</h2>
                          <p>{compactText(row.customer_display_name)} · {row.tower} / Floor {row.floor_raw || "-"}</p>
                        </div>
                        <span className={`collection-trigger-chip ${row.notification_status}`}>{row.notification_status}</span>
                      </div>

                      <div className="notification-evidence-grid">
                        <span>Construction completed<strong>{formatDateTime(row.construction_completed_at)}</strong></span>
                        <span>Payment milestone<strong>{compactText(row.payment_plan_milestone_raw)}</strong></span>
                        <span>Plan amount<strong>{formatCurrency(dueAmount)}</strong></span>
                        <span>Plan percent<strong>{duePercent == null ? "-" : `${duePercent}%`}</strong></span>
                        <span>Financial pending<strong>{formatCurrency(row.financial_pending_amount)}</strong></span>
                        <span>Eligible since<strong>{formatDateTime(row.became_eligible_at)}</strong></span>
                      </div>

                      {row.notification_note ? <p className="notification-note">{row.notification_note}</p> : null}
                      <p className="muted">Version {row.version_no} · last state change {formatDateTime(row.status_changed_at)} by {compactText(row.status_changed_by_name)}</p>

                      {actionable ? (
                        <textarea
                          rows={2}
                          aria-label={`Review note for ${row.unit_id}`}
                          placeholder="Optional acknowledgement note; required for dismiss or reset"
                          value={notes[row.notification_id] ?? ""}
                          onChange={(event) => setNotes((current) => ({ ...current, [row.notification_id]: event.target.value }))}
                        />
                      ) : null}

                      <div className="notification-actions">
                        {actionable && row.notification_status !== "acknowledged" ? (
                          <button type="button" className="secondary-button compact" disabled={busyId === row.notification_id} onClick={() => void update(row.notification_id, "acknowledged")}><Check size={14} /> Acknowledge</button>
                        ) : null}
                        {actionable && row.notification_status !== "dismissed" ? (
                          <button type="button" className="secondary-button compact danger-text" disabled={busyId === row.notification_id} onClick={() => void update(row.notification_id, "dismissed")}><X size={14} /> Dismiss</button>
                        ) : null}
                        {actionable && canReset && row.notification_status !== "pending" ? (
                          <button type="button" className="text-button" disabled={busyId === row.notification_id} onClick={() => void update(row.notification_id, "pending")}><RotateCcw size={14} /> Reset</button>
                        ) : null}
                        <Link className="secondary-button compact" to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}>Open Collections</Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}
    </main>
  );
}

function NotificationMetric({ label, value, detail, tone }: { label: string; value: number; detail: string; tone: "amber" | "green" | "blue" | "red" }) {
  return <div className={`metric-card ${tone}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${formatDate(date.toISOString().slice(0, 10))} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
}
