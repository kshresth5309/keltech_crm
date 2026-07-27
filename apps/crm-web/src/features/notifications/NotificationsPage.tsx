import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { BellRing, CalendarClock, Check, RotateCcw, Search, X } from "lucide-react";
import { ActionInbox } from "../../components/ui/ActionInbox";
import { ActionInboxItem } from "../../components/ui/ActionInboxItem";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { ViewToolbar } from "../../components/ui/ViewToolbar";
import type { AppProfile } from "../auth/profile";
import { canManageAllCollections, canViewCrmNotifications } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { paymentPlanDueAmount, paymentPlanDuePercent } from "../units/paymentPlanNormalizer";
import { saveCrmNotificationStatus, useCrmNotifications, useRefreshCrmNotifications } from "./api";
import { filterNotifications, summarizeNotifications } from "./notificationModel";
import type { CollectionFollowUpNotificationRow, ConstructionNotificationRow, DocumentWorkflowNotificationRow, NotificationFilter } from "./types";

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
    return <main className="workspace normalized-module-page"><EmptyState title="Notifications unavailable" description="Your role does not have access to CRM notifications." /></main>;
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
    <main className="workspace normalized-module-page notification-page workflow-slice-page">
      <PageHeader eyebrow="Workflow" title="CRM Notifications" description="Demand triggers, collection follow-ups, and document reminder eligibility in one inbox." />

      <ViewToolbar
        ariaLabel="Notification inbox controls"
        search={<div className="global-search"><Search size={16} aria-hidden="true" /><input aria-label="Search notifications" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit, customer, milestone, follow-up, or assignee" /></div>}
        filters={<label className="filter-field"><span>State</span><select value={status} onChange={(event) => setStatus(event.target.value as NotificationFilter)}>
          <option value="action_needed">Action needed</option><option value="scheduled">Scheduled</option><option value="acknowledged">Acknowledged</option><option value="dismissed">Dismissed</option><option value="withdrawn">Withdrawn</option><option value="all">All</option>
        </select></label>}
        summary={<div className="summary-strip">
          <NotificationMetric label="Action needed" value={summary.actionNeeded} detail={`${summary.oldestPendingDays} days oldest`} />
          <NotificationMetric label="Overdue" value={summary.overdueFollowUps} detail="Follow-ups" />
          <NotificationMetric label="Due today" value={summary.dueTodayFollowUps} detail="Follow-ups" />
          <NotificationMetric label="Scheduled" value={summary.scheduledFollowUps} detail="Upcoming" />
        </div>}
      />

      {error ? <div className="form-error" role="alert">{error}</div> : null}
      {notifications.isLoading ? <LoadingState label="Loading CRM notifications" /> : notifications.error ? (
        <div className="form-error" role="alert">{notifications.error.message}</div>
      ) : !visible.length ? <EmptyState title="No notifications" description="No notifications match this view." compact /> : (
        <ActionInbox ariaLabel="CRM action inbox" count={visible.length} description={`${status.replaceAll("_", " ")} view`}>
          {visible.map((row) => {
            if (row.notification_kind === "collection_follow_up") return <FollowUpNotificationCard key={row.notification_id} row={row} />;
            if (row.notification_kind === "document_reminder") return <DocumentReminderNotificationCard key={row.notification_id} row={row} />;
            return <ConstructionNotificationCard key={row.notification_id} row={row} notes={notes} busyId={busyId} canReset={canReset} onNoteChange={(value) => setNotes((current) => ({ ...current, [row.notification_id]: value }))} onUpdate={update} />;
          })}
        </ActionInbox>
      )}
    </main>
  );
}

function ConstructionNotificationCard({ row, notes, busyId, canReset, onNoteChange, onUpdate }: {
  row: ConstructionNotificationRow;
  notes: Record<string, string>;
  busyId: string | null;
  canReset: boolean;
  onNoteChange: (value: string) => void;
  onUpdate: (notificationId: string, status: "pending" | "acknowledged" | "dismissed") => Promise<void>;
}) {
  const dueAmount = paymentPlanDueAmount({ due_amount: row.due_amount, raw_values: row.payment_plan_raw_values });
  const duePercent = paymentPlanDuePercent({ due_percent: row.due_percent, raw_values: row.payment_plan_raw_values });
  const actionable = row.notification_status !== "withdrawn";
  const params = new URLSearchParams({ trigger_key: row.notification_id, unit_id: row.unit_id, payment_plan_source_kind: row.payment_plan_source_kind, payment_plan_row_id: row.payment_plan_row_id, construction_progress_version_id: row.construction_progress_version_id });
  return <ActionInboxItem
    icon={BellRing}
    eyebrow="Construction collection trigger"
    title={`${row.unit_id} · ${row.milestone_label}`}
    description={`${compactText(row.customer_display_name)} · ${row.tower} / Floor ${row.floor_raw || "-"}`}
    status={<StatusBadge value={row.notification_status} />}
    facts={<>
      <span>Completed<strong>{formatDateTime(row.construction_completed_at)}</strong></span><span>Payment milestone<strong>{compactText(row.payment_plan_milestone_raw)}</strong></span><span>Plan amount<strong>{formatCurrency(dueAmount)}</strong></span><span>Plan percent<strong>{duePercent == null ? "-" : `${duePercent}%`}</strong></span><span>Outstanding<strong>{formatCurrency(row.financial_pending_amount)}</strong></span><span>Eligible since<strong>{formatDateTime(row.became_eligible_at)}</strong></span>
    </>}
    note={<>{row.notification_note ? <p>{row.notification_note}</p> : null}<p className="muted">Version {row.version_no} · last state change {formatDateTime(row.status_changed_at)} by {compactText(row.status_changed_by_name)}</p></>}
    actions={<>
      {actionable && row.notification_status !== "dismissed" ? <Link className="primary-button compact" to={`/document-generator/demand?${params.toString()}`}>Generate Demand</Link> : null}
      {actionable && row.notification_status !== "acknowledged" ? <button type="button" className="secondary-button compact" disabled={busyId === row.notification_id} onClick={() => void onUpdate(row.notification_id, "acknowledged")}><Check size={14} /> Acknowledge</button> : null}
      {actionable && row.notification_status !== "dismissed" ? <button type="button" className="secondary-button compact danger-text" disabled={busyId === row.notification_id} onClick={() => void onUpdate(row.notification_id, "dismissed")}><X size={14} /> Dismiss</button> : null}
      {actionable && canReset && row.notification_status !== "pending" ? <button type="button" className="text-button" disabled={busyId === row.notification_id} onClick={() => void onUpdate(row.notification_id, "pending")}><RotateCcw size={14} /> Reset</button> : null}
      <WorkflowLinks unitId={row.unit_id} constructionHref={`/construction?unit=${encodeURIComponent(row.unit_id)}&milestone=${encodeURIComponent(row.milestone_id ?? "")}`} />
    </>}
  >
    {actionable ? <textarea rows={2} aria-label={`Review note for ${row.unit_id}`} placeholder="Optional acknowledgement note; required for dismiss or reset" value={notes[row.notification_id] ?? ""} onChange={(event) => onNoteChange(event.target.value)} /> : null}
  </ActionInboxItem>;
}

function DocumentReminderNotificationCard({ row }: { row: DocumentWorkflowNotificationRow }) {
  const statusLabel = row.reminder_status === "due_today" ? "Due today" : row.reminder_status;
  const params = new URLSearchParams({ trigger_key: row.trigger_key, unit_id: row.unit_id, demand_case_id: row.demand_case_id, document_type: row.next_document_type, previous_document_id: row.previous_document_id });
  return <ActionInboxItem icon={BellRing} eyebrow="Document reminder eligibility" title={`${row.unit_id} · ${formatFollowUpType(row.next_document_type)}`} description={`${compactText(row.customer_display_name)} · ${row.tower} / Floor ${row.floor_raw || "-"}`} status={<StatusBadge value={statusLabel} />} facts={<><span>Previous document<strong>{formatFollowUpType(row.previous_document_type)}</strong></span><span>Issued<strong>{formatDateTime(row.issued_at)}</strong></span><span>Reminder due<strong>{formatDateTime(row.due_at)}</strong></span><span>Outstanding<strong>{formatCurrency(row.current_balance)}</strong></span></>} note={<p className="muted">Eligibility requires an issued predecessor, the configured reminder interval, and a positive allocated balance.</p>} actions={<>{row.reminder_status !== "scheduled" ? <Link className="primary-button compact" to={`/document-generator/demand?${params.toString()}`}>Generate {formatFollowUpType(row.next_document_type)}</Link> : null}<WorkflowLinks unitId={row.unit_id} /></>} />;
}

function FollowUpNotificationCard({ row }: { row: CollectionFollowUpNotificationRow }) {
  const statusLabel = row.reminder_status === "due_today" ? "Due today" : row.reminder_status;
  return <ActionInboxItem icon={CalendarClock} eyebrow="Assigned collection follow-up" title={`${row.unit_id} · ${formatFollowUpType(row.follow_up_type)}`} description={`${compactText(row.customer_display_name)} · ${row.tower} / Floor ${row.floor_raw || "-"}`} status={<StatusBadge value={statusLabel} />} facts={<><span>Scheduled for<strong>{formatDateTime(row.due_at)}</strong></span><span>Priority<strong>{formatFollowUpType(row.priority)}</strong></span><span>Assigned to<strong>{compactText(row.assigned_to_name)}</strong></span><span>Created by<strong>{compactText(row.created_by_name)}</strong></span></>} note={row.reason_note ? <p>{row.reason_note}</p> : null} actions={<WorkflowLinks unitId={row.unit_id} primaryCollections />} />;
}

function WorkflowLinks({ unitId, constructionHref, primaryCollections = false }: { unitId: string; constructionHref?: string; primaryCollections?: boolean }) {
  return <><Link className={primaryCollections ? "primary-button compact" : "secondary-button compact"} to={`/collections?unit=${encodeURIComponent(unitId)}`}>Collections</Link><Link className="secondary-button compact" to={`/units?unit=${encodeURIComponent(unitId)}`}>View Unit</Link><Link className="secondary-button compact" to={`/documents?unit=${encodeURIComponent(unitId)}`}>Documents</Link>{constructionHref ? <Link className="text-button" to={constructionHref}>Construction</Link> : null}</>;
}

function NotificationMetric({ label, value, detail }: { label: string; value: number; detail: string }) {
  return <div className="summary-stat"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

function formatFollowUpType(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function formatDateTime(value: string | null | undefined) { if (!value) return "-"; const date = new Date(value); if (Number.isNaN(date.getTime())) return "-"; return `${formatDate(date.toISOString().slice(0, 10))} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`; }
