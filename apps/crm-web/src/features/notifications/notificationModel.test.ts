import { describe, expect, it } from "vitest";
import type { CrmNotificationRow } from "./types";
import { filterNotifications, summarizeNotifications } from "./notificationModel";

const rows = [
  { notification_id: "1", notification_kind: "construction_collection_trigger", unit_id: "K1-101", tower: "K1", milestone_label: "Superstructure", notification_status: "pending", became_eligible_at: "2026-07-10T00:00:00Z" },
  { notification_id: "2", notification_kind: "construction_collection_trigger", unit_id: "K2-201", tower: "K2", milestone_label: "Possession", notification_status: "acknowledged", became_eligible_at: "2026-07-01T00:00:00Z", customer_display_name: "Sample Customer" },
  { notification_id: "follow_up:3", notification_kind: "collection_follow_up", follow_up_id: "3", case_id: "case-3", unit_id: "K3-301", tower: "K3", due_at: "2026-07-12T10:00:00Z", follow_up_type: "call", priority: "high", reminder_status: "overdue", assigned_to_name: "Monika Kohli" },
  { notification_id: "follow_up:4", notification_kind: "collection_follow_up", follow_up_id: "4", case_id: "case-4", unit_id: "K4-401", tower: "K4", due_at: "2026-07-20T10:00:00Z", follow_up_type: "email", priority: "normal", reminder_status: "scheduled" },
  { notification_id: "document_reminder:5", notification_kind: "document_reminder", demand_case_id: "case-5", trigger_key: "trigger-5", unit_id: "K5-501", tower: "K5", floor_raw: null, customer_display_name: null, previous_document_id: "document-5", previous_document_type: "demand_letter", next_document_type: "reminder_1", issued_at: "2026-07-01T00:00:00Z", due_at: "2026-07-11T00:00:00Z", reminder_status: "overdue", current_balance: 1000, notification_created_at: "2026-07-01T00:00:00Z", issuance_blocked: true },
] as CrmNotificationRow[];

describe("notificationModel", () => {
  it("summarizes shared operational notification states", () => {
    expect(summarizeNotifications(rows, new Date("2026-07-13T12:00:00Z"))).toMatchObject({
      total: 5,
      actionNeeded: 3,
      overdueFollowUps: 1,
      scheduledFollowUps: 1,
      constructionPending: 1,
      acknowledged: 1,
      oldestPendingDays: 3,
    });
  });

  it("filters by state and searchable evidence", () => {
    expect(filterNotifications(rows, "action_needed", "K1")).toHaveLength(1);
    expect(filterNotifications(rows, "action_needed", "Monika")).toEqual([rows[2]]);
    expect(filterNotifications(rows, "scheduled", "")).toEqual([rows[3]]);
    expect(filterNotifications(rows, "all", "sample customer")).toEqual([rows[1]]);
    expect(filterNotifications(rows, "action_needed", "reminder_1")).toEqual([rows[4]]);
  });
});
