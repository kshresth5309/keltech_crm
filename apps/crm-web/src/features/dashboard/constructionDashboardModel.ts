import type { CollectionConstructionTriggerRow } from "../collections/types";
import type { ConstructionProgressSummaryRow, ManagementConstructionSnapshot } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function buildManagementConstructionSnapshot(
  progress: ConstructionProgressSummaryRow[],
  triggers: CollectionConstructionTriggerRow[],
  now = new Date(),
): ManagementConstructionSnapshot {
  const trackedUnitMilestones = progress.reduce((sum, row) => sum + row.eligible_unit_count, 0);
  const completedUnitMilestones = progress.reduce((sum, row) => sum + row.completed_unit_count, 0);
  const pending = triggers.filter((row) => row.disposition_status === "pending");
  const oldestPendingDays = pending.reduce((oldest, row) => {
    const eligibleAt = new Date(row.became_eligible_at).getTime();
    if (Number.isNaN(eligibleAt)) return oldest;
    return Math.max(oldest, Math.max(0, Math.floor((now.getTime() - eligibleAt) / DAY_MS)));
  }, 0);

  return {
    trackedUnitMilestones,
    completedUnitMilestones,
    completionPercent: trackedUnitMilestones
      ? Math.round((completedUnitMilestones / trackedUnitMilestones) * 100)
      : 0,
    activeTriggerCount: triggers.length,
    pendingTriggerCount: pending.length,
    acknowledgedTriggerCount: triggers.filter((row) => row.disposition_status === "acknowledged").length,
    dismissedTriggerCount: triggers.filter((row) => row.disposition_status === "dismissed").length,
    oldestPendingDays,
  };
}
