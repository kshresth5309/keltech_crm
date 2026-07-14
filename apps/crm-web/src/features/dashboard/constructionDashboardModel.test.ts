import { describe, expect, it } from "vitest";
import type { CollectionConstructionTriggerRow } from "../collections/types";
import type { ConstructionProgressSummaryRow } from "./types";
import { buildManagementConstructionSnapshot } from "./constructionDashboardModel";

describe("buildManagementConstructionSnapshot", () => {
  it("aggregates progress, disposition counts, and pending age", () => {
    const progress = [
      { eligible_unit_count: 10, completed_unit_count: 4 },
      { eligible_unit_count: 6, completed_unit_count: 4 },
    ] as ConstructionProgressSummaryRow[];
    const triggers = [
      { disposition_status: "pending", became_eligible_at: "2026-07-08T00:00:00Z" },
      { disposition_status: "acknowledged", became_eligible_at: "2026-07-01T00:00:00Z" },
      { disposition_status: "dismissed", became_eligible_at: "2026-07-02T00:00:00Z" },
    ] as CollectionConstructionTriggerRow[];

    expect(buildManagementConstructionSnapshot(progress, triggers, new Date("2026-07-13T12:00:00Z"))).toEqual({
      trackedUnitMilestones: 16,
      completedUnitMilestones: 8,
      completionPercent: 50,
      activeTriggerCount: 3,
      pendingTriggerCount: 1,
      acknowledgedTriggerCount: 1,
      dismissedTriggerCount: 1,
      oldestPendingDays: 5,
    });
  });

  it("returns zero-safe metrics for an empty workspace", () => {
    expect(buildManagementConstructionSnapshot([], [], new Date("2026-07-13T12:00:00Z"))).toMatchObject({
      completionPercent: 0,
      activeTriggerCount: 0,
      oldestPendingDays: 0,
    });
  });
});
