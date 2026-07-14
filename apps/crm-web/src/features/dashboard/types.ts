import type { CollectionPriority, CollectionStage, CollectionStatus } from "../collections/types";

export type ManagementCollectionSummary = {
  pending_amount_total: number | string;
  pending_unit_count: number;
  hot_count: number;
  overdue_follow_up_count: number;
  promise_due_count: number;
  promise_missed_count: number;
  today_follow_up_count: number;
  collection_row_count: number;
  receipts_this_month: number | string;
};

export type ManagementTowerCollectionSummary = {
  tower: string;
  pending_amount_total: number | string;
  pending_unit_count: number;
  hot_count: number;
  overdue_follow_up_count: number;
  today_follow_up_count: number;
  promise_due_count: number;
  promise_missed_count: number;
  receipts_this_month: number | string;
};

export type ManagementStaffCollectionSummary = {
  user_id: string;
  display_name: string | null;
  email: string | null;
  role: "admin" | "management" | "accounts" | "crm_staff" | "legal";
  owned_case_count: number;
  assigned_work_count: number;
  pending_amount_total: number | string;
  hot_count: number;
  overdue_follow_up_count: number;
  today_follow_up_count: number;
  next_follow_up_at: string | null;
};

export type ManagementHotCollectionRow = {
  unit_id: string;
  tower: string | null;
  customer_display_name: string | null;
  customer_city: string | null;
  financial_pending_amount: number | string | null;
  collection_status: CollectionStatus | null;
  collection_stage: CollectionStage | null;
  priority: CollectionPriority | null;
  owner_user_id: string | null;
  assigned_user_names: string[];
  promised_amount: number | string | null;
  promised_date: string | null;
  hot_reason: string | null;
  next_follow_up_at: string | null;
  overdue_follow_up_count: number;
  today_follow_up_count: number;
  is_hot: boolean;
};

export type ConstructionProgressSummaryRow = {
  milestone_id: string;
  milestone_code: string;
  milestone_label: string;
  display_order: number;
  collection_relevant: boolean;
  tower: string;
  floor_raw: string | null;
  eligible_unit_count: number;
  completed_unit_count: number;
  reopened_unit_count: number;
  remaining_unit_count: number;
  completion_percent: number | string;
  collection_trigger_count: number;
};

export type ManagementConstructionSnapshot = {
  trackedUnitMilestones: number;
  completedUnitMilestones: number;
  completionPercent: number;
  activeTriggerCount: number;
  pendingTriggerCount: number;
  acknowledgedTriggerCount: number;
  dismissedTriggerCount: number;
  oldestPendingDays: number;
};
