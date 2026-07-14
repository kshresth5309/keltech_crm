import { describe, expect, it } from "vitest";
import type { CrmNotificationRow } from "./types";
import { filterNotifications, summarizeNotifications } from "./notificationModel";

const rows = [
  { notification_id: "1", unit_id: "K1-101", tower: "K1", milestone_label: "Superstructure", notification_status: "pending", became_eligible_at: "2026-07-10T00:00:00Z" },
  { notification_id: "2", unit_id: "K2-201", tower: "K2", milestone_label: "Possession", notification_status: "acknowledged", became_eligible_at: "2026-07-01T00:00:00Z", customer_display_name: "Sample Customer" },
] as CrmNotificationRow[];

describe("notificationModel", () => {
  it("summarizes shared operational notification states", () => {
    expect(summarizeNotifications(rows, new Date("2026-07-13T12:00:00Z"))).toMatchObject({
      total: 2,
      pending: 1,
      acknowledged: 1,
      oldestPendingDays: 3,
    });
  });

  it("filters by state and searchable evidence", () => {
    expect(filterNotifications(rows, "pending", "K1")).toHaveLength(1);
    expect(filterNotifications(rows, "all", "sample customer")).toEqual([rows[1]]);
  });
});
