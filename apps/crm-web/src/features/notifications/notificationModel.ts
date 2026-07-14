import type { CrmNotificationRow, CrmNotificationStatus, CrmNotificationSummary } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function summarizeNotifications(rows: CrmNotificationRow[], now = new Date()): CrmNotificationSummary {
  const count = (status: CrmNotificationStatus) => rows.filter((row) => row.notification_status === status).length;
  const oldestPendingDays = rows.reduce((oldest, row) => {
    if (row.notification_status !== "pending" || !row.became_eligible_at) return oldest;
    const eligibleAt = new Date(row.became_eligible_at).getTime();
    if (Number.isNaN(eligibleAt)) return oldest;
    return Math.max(oldest, Math.max(0, Math.floor((now.getTime() - eligibleAt) / DAY_MS)));
  }, 0);

  return {
    total: rows.length,
    pending: count("pending"),
    acknowledged: count("acknowledged"),
    dismissed: count("dismissed"),
    withdrawn: count("withdrawn"),
    oldestPendingDays,
  };
}

export function filterNotifications(
  rows: CrmNotificationRow[],
  status: "all" | CrmNotificationStatus,
  search: string,
) {
  const term = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (status !== "all" && row.notification_status !== status) return false;
    if (!term) return true;
    return [row.unit_id, row.tower, row.milestone_label, row.customer_display_name, row.payment_plan_milestone_raw]
      .some((value) => value?.toLowerCase().includes(term));
  });
}
