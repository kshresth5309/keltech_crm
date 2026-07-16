import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { BellRing, CalendarClock, Check, RotateCcw, Search, X } from "lucide-react";
import type { AppProfile } from "../auth/profile";
import { canManageAllCollections, canViewCrmNotifications, roleLabel } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { paymentPlanDueAmount, paymentPlanDuePercent } from "../units/paymentPlanNormalizer";
import { saveCrmNotificationStatus, useCrmNotifications, useRefreshCrmNotifications } from "./api";
import { filterNotifications, summarizeNotifications } from "./notificationModel";
import type { CollectionFollowUpNotificationRow, DocumentWorkflowNotificationRow, NotificationFilter } from "./types";

type ShellContext = { profile: AppProfile };

export function NotificationsPage() {
  const { profile } = useOutletContext<ShellContext>();
  const canView = canViewCrmNotifications(profile.role);
  const notifications = useCrmNotifications(canView);
  const refresh = useRefreshCrmNotifications();
  const canReset = canManageAllCollections(profile.role);
  const [status, setStatus] = useState<NotificationFilter>("action_needed");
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
            <p>Demand triggers, collection follow-ups, and document reminder eligibility in one inbox.</p>
          </div>
          <span className="role-pill">{roleLabel(profile.role)}</span>
        </div>
      </header>

      {notifications.isLoading ? <div className="loading-block">Loading CRM notifications</div> : notifications.error ? (
        <div className="form-error">{notifications.error.message}</div>
      ) : (
        <>
          <section className="metric-grid notification-metrics">
            <NotificationMetric label="Action needed" value={summary.actionNeeded} detail={`${summary.oldestPendingDays} days oldest`} tone="amber" />
            <NotificationMetric label="Overdue follow-ups" value={summary.overdueFollowUps} detail="Assigned collection work" tone="red" />
            <NotificationMetric label="Due today" value={summary.dueTodayFollowUps} detail="Assigned collection work" tone="blue" />
            <NotificationMetric label="Scheduled" value={summary.scheduledFollowUps} detail="Upcoming follow-ups" tone="green" />
          </section>

          <section className="notification-toolbar card-panel">
            <div className="global-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit, customer, milestone, follow-up, or assignee" /></div>
            <div className="notification-status-tabs">
              {(["action_needed", "scheduled", "acknowledged", "dismissed", "withdrawn", "all"] as const).map((option) => (
                <button type="button" className={status === option ? "active" : ""} key={option} onClick={() => setStatus(option)}>
                  {option === "all" ? `All ${summary.total}` : option.replace("_", " ")}
                </button>
              ))}
            </div>
          </section>

          {error ? <div className="form-error">{error}</div> : null}
          {!visible.length ? <div className="empty-panel">No notifications match this view.</div> : (
            <section className="notification-list">
              {visible.map((row) => {
                if (row.notification_kind === "collection_follow_up") {
                  return <FollowUpNotificationCard key={row.notification_id} row={row} />;
                }
                if (row.notification_kind === "document_reminder") {
                  return <DocumentReminderNotificationCard key={row.notification_id} row={row} />;
                }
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
                        {actionable && row.notification_status !== "dismissed" ? (
                          <Link className="primary-button compact" to={`/document-generator/demand?${new URLSearchParams({
                            trigger_key: row.notification_id,
                            unit_id: row.unit_id,
                            payment_plan_source_kind: row.payment_plan_source_kind,
                            payment_plan_row_id: row.payment_plan_row_id,
                            construction_progress_version_id: row.construction_progress_version_id,
                          }).toString()}`}>Generate Demand</Link>
                        ) : null}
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

function DocumentReminderNotificationCard({ row }: { row: DocumentWorkflowNotificationRow }) {
  const statusLabel = row.reminder_status === "due_today" ? "Due today" : row.reminder_status;
  return (
    <article className={`notification-card ${row.reminder_status}`}>
      <div className="notification-card-icon"><BellRing size={19} /></div>
      <div className="notification-card-body">
        <div className="notification-card-heading">
          <div>
            <span className="eyebrow">Document reminder eligibility</span>
            <h2>{row.unit_id} · {formatFollowUpType(row.next_document_type)}</h2>
            <p>{compactText(row.customer_display_name)} · {row.tower} / Floor {row.floor_raw || "-"}</p>
          </div>
          <span className={`collection-trigger-chip ${row.reminder_status}`}>{statusLabel}</span>
        </div>
        <div className="notification-evidence-grid">
          <span>Previous document<strong>{formatFollowUpType(row.previous_document_type)}</strong></span>
          <span>Issued<strong>{formatDateTime(row.issued_at)}</strong></span>
          <span>Reminder due<strong>{formatDateTime(row.due_at)}</strong></span>
          <span>Outstanding balance<strong>{formatCurrency(row.current_balance)}</strong></span>
        </div>
        <p className="muted">Eligibility requires an issued prior document, the configured reminder interval, and a positive allocated balance. Draft DOCX generation is available; issuance remains blocked.</p>
        <div className="notification-actions">
          {row.reminder_status !== "scheduled" ? <Link className="primary-button compact" to={`/document-generator/demand?${new URLSearchParams({ trigger_key: row.trigger_key, unit_id: row.unit_id, demand_case_id: row.demand_case_id, document_type: row.next_document_type, previous_document_id: row.previous_document_id }).toString()}`}>Generate {formatFollowUpType(row.next_document_type)}</Link> : null}
          <Link className="secondary-button compact" to="/document-generator">Open Document Generator</Link>
          <Link className="secondary-button compact" to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}>Review receipts</Link>
        </div>
      </div>
    </article>
  );
}

function FollowUpNotificationCard({ row }: { row: CollectionFollowUpNotificationRow }) {
  const statusLabel = row.reminder_status === "due_today" ? "Due today" : row.reminder_status;
  return (
    <article className={`notification-card ${row.reminder_status}`}>
      <div className="notification-card-icon"><CalendarClock size={19} /></div>
      <div className="notification-card-body">
        <div className="notification-card-heading">
          <div>
            <span className="eyebrow">Assigned collection follow-up</span>
            <h2>{row.unit_id} · {formatFollowUpType(row.follow_up_type)}</h2>
            <p>{compactText(row.customer_display_name)} · {row.tower} / Floor {row.floor_raw || "-"}</p>
          </div>
          <span className={`collection-trigger-chip ${row.reminder_status}`}>{statusLabel}</span>
        </div>

        <div className="notification-evidence-grid">
          <span>Scheduled for<strong>{formatDateTime(row.due_at)}</strong></span>
          <span>Priority<strong>{formatFollowUpType(row.priority)}</strong></span>
          <span>Assigned to<strong>{compactText(row.assigned_to_name)}</strong></span>
          <span>Created by<strong>{compactText(row.created_by_name)}</strong></span>
          <span>Customer city<strong>{compactText(row.customer_city)}</strong></span>
          <span>Reminder state<strong>{statusLabel}</strong></span>
        </div>

        {row.reason_note ? <p className="notification-note">{row.reason_note}</p> : null}
        <div className="notification-actions">
          <Link className="secondary-button compact" to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}>Open and update follow-up</Link>
        </div>
      </div>
    </article>
  );
}

function NotificationMetric({ label, value, detail, tone }: { label: string; value: number; detail: string; tone: "amber" | "green" | "blue" | "red" }) {
  return <div className={`metric-card ${tone}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

function formatFollowUpType(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${formatDate(date.toISOString().slice(0, 10))} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
}
