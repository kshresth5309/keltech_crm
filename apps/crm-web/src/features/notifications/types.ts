export type CrmNotificationStatus = "pending" | "acknowledged" | "dismissed" | "withdrawn";

export type CrmNotificationRow = {
  notification_id: string;
  notification_kind: "construction_collection_trigger";
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  milestone_id: string | null;
  milestone_label: string;
  payment_plan_source_kind: "imported_excel" | "operational_booking";
  payment_plan_row_id: string;
  payment_plan_milestone_raw: string | null;
  due_percent: number | null;
  due_amount: number | null;
  payment_plan_raw_values: Record<string, unknown>;
  construction_progress_version_id: string;
  construction_completed_at: string | null;
  became_eligible_at: string | null;
  notification_status: CrmNotificationStatus;
  notification_note: string | null;
  version_no: number;
  status_changed_at: string;
  status_changed_by: string;
  status_changed_by_name: string | null;
  customer_display_name: string | null;
  customer_city: string | null;
  ledger_balance_amount: number | null;
  financial_pending_amount: number | null;
  notification_created_at: string;
};

export type CrmNotificationSummary = {
  total: number;
  pending: number;
  acknowledged: number;
  dismissed: number;
  withdrawn: number;
  oldestPendingDays: number;
};
