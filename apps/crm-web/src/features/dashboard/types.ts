export type DashboardFilters = {
  dateFrom: string;
  dateTo: string;
  tower: string;
  status: string;
  milestone: string;
  staffId: string;
};

export type ReportingUnitRow = {
  unit_id: string;
  tower: string | null;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  booking_date: string | null;
  latest_demand_date: string | null;
  latest_receipt_date: string | null;
  pending_amount: number | string;
  ageing_band: "not_pending" | "0_30" | "31_60" | "61_90" | "91_plus" | "unaged";
  age_days: number | null;
  collection_status: string | null;
  collection_stage: string | null;
  priority: string | null;
  owner_user_id: string | null;
  assigned_user_ids: string[] | null;
  assigned_user_names: string[] | null;
  promised_amount: number | string | null;
  promised_date: string | null;
  next_follow_up_at: string | null;
  overdue_follow_up_count: number;
  today_follow_up_count: number;
  is_hot: boolean;
  open_issue_count: number;
  attention_reasons: string[];
};

export type IssuedDemandReportRow = {
  demand_case_id: string;
  unit_id: string;
  tower: string | null;
  status_bucket: string | null;
  milestone_id: string;
  milestone_label: string;
  workflow_status: string;
  issued_net_amount: number | string | null;
  current_balance: number | string | null;
  issued_at: string | null;
  next_action_at: string | null;
  demand_stage: "current" | "overdue" | "reminder_due" | "final_escalation";
};

export type ReceiptReportRow = {
  receipt_id: string;
  unit_id: string;
  tower: string | null;
  status_bucket: string | null;
  funding_bucket: string | null;
  receipt_date: string | null;
  receipt_month: string | null;
  payment_source: string;
  received_amount: number | string;
  source_kind: string;
};

export type ConstructionReportRow = {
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

export type ConstructionProgressSummaryRow = ConstructionReportRow;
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

export type StaffOption = { id: string; name: string };
export type AggregateRow = { key: string; amount: number; count: number };
export type StaffWorkloadRow = AggregateRow & {
  hot: number;
  overdueFollowUps: number;
  promises: number;
  missedPromises: number;
};
