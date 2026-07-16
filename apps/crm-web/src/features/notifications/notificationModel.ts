import type { CrmNotificationRow, CrmNotificationSummary, NotificationFilter } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function summarizeNotifications(rows: CrmNotificationRow[], now = new Date()): CrmNotificationSummary {
  const construction = rows.filter((row) => row.notification_kind === "construction_collection_trigger");
  const followUps = rows.filter((row) => row.notification_kind === "collection_follow_up");
  const documentReminders = rows.filter((row) => row.notification_kind === "document_reminder");
  const constructionCount = (status: "pending" | "acknowledged" | "dismissed" | "withdrawn") =>
    construction.filter((row) => row.notification_status === status).length;
  const followUpCount = (status: "overdue" | "due_today" | "scheduled") =>
    followUps.filter((row) => row.reminder_status === status).length;
  const documentReminderCount = (status: "overdue" | "due_today" | "scheduled") =>
    documentReminders.filter((row) => row.reminder_status === status).length;
  const oldestPendingDays = rows.reduce((oldest, row) => {
    const pendingAt = row.notification_kind === "construction_collection_trigger"
      ? row.notification_status === "pending" ? row.became_eligible_at : null
      : row.reminder_status === "overdue" ? row.due_at : null;
    if (!pendingAt) return oldest;
    const eligibleAt = new Date(pendingAt).getTime();
    if (Number.isNaN(eligibleAt)) return oldest;
    return Math.max(oldest, Math.max(0, Math.floor((now.getTime() - eligibleAt) / DAY_MS)));
  }, 0);

  const overdueFollowUps = followUpCount("overdue");
  const dueTodayFollowUps = followUpCount("due_today");
  const constructionPending = constructionCount("pending");

  return {
    total: rows.length,
    actionNeeded: constructionPending + overdueFollowUps + dueTodayFollowUps + documentReminderCount("overdue") + documentReminderCount("due_today"),
    overdueFollowUps,
    dueTodayFollowUps,
    scheduledFollowUps: followUpCount("scheduled") + documentReminderCount("scheduled"),
    constructionPending,
    acknowledged: constructionCount("acknowledged"),
    dismissed: constructionCount("dismissed"),
    withdrawn: constructionCount("withdrawn"),
    oldestPendingDays,
  };
}

export function filterNotifications(
  rows: CrmNotificationRow[],
  status: NotificationFilter,
  search: string,
) {
  const term = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (!matchesFilter(row, status)) return false;
    if (!term) return true;
    const searchable = row.notification_kind === "construction_collection_trigger"
      ? [row.unit_id, row.tower, row.milestone_label, row.customer_display_name, row.payment_plan_milestone_raw]
      : row.notification_kind === "collection_follow_up"
        ? [row.unit_id, row.tower, row.customer_display_name, row.follow_up_type, row.reason_note, row.assigned_to_name]
        : [row.unit_id, row.tower, row.customer_display_name, row.next_document_type, row.previous_document_type];
    return searchable
      .some((value) => value?.toLowerCase().includes(term));
  }).sort((left, right) => notificationTime(left) - notificationTime(right));
}

function matchesFilter(row: CrmNotificationRow, status: NotificationFilter) {
  if (status === "all") return true;
  if (status === "action_needed") {
    return row.notification_kind === "construction_collection_trigger"
      ? row.notification_status === "pending"
      : row.reminder_status === "overdue" || row.reminder_status === "due_today";
  }
  if (status === "scheduled") {
    return row.notification_kind !== "construction_collection_trigger" && row.reminder_status === "scheduled";
  }
  return row.notification_kind === "construction_collection_trigger" && row.notification_status === status;
}

function notificationTime(row: CrmNotificationRow) {
  const value = row.notification_kind === "construction_collection_trigger" ? row.became_eligible_at : row.due_at;
  const time = value ? new Date(value).getTime() : Number.MAX_SAFE_INTEGER;
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}
