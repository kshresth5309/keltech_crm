export type CrmNotificationStatus = "pending" | "acknowledged" | "dismissed" | "withdrawn";
export type FollowUpReminderStatus = "overdue" | "due_today" | "scheduled";
export type NotificationFilter = "action_needed" | "scheduled" | "acknowledged" | "dismissed" | "withdrawn" | "all";

export type ConstructionNotificationRow = {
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

export type CollectionFollowUpNotificationRow = {
  notification_id: string;
  notification_kind: "collection_follow_up";
  follow_up_id: string;
  case_id: string;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  due_at: string;
  follow_up_type: string;
  priority: "low" | "normal" | "high" | "urgent";
  reason_note: string | null;
  assigned_to: string | null;
  assigned_to_name: string | null;
  created_by: string;
  created_by_name: string | null;
  customer_display_name: string | null;
  customer_city: string | null;
  reminder_status: FollowUpReminderStatus;
  notification_created_at: string;
};

export type DocumentWorkflowNotificationRow = {
  notification_id: string;
  notification_kind: "document_reminder";
  demand_case_id: string;
  trigger_key: string;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  customer_display_name: string | null;
  previous_document_id: string;
  previous_document_type: string;
  next_document_type: "reminder_1" | "reminder_2" | "reminder_3" | "final_reminder";
  issued_at: string;
  due_at: string;
  reminder_status: FollowUpReminderStatus;
  current_balance: number;
  notification_created_at: string;
  issuance_blocked: boolean;
};

export type CrmNotificationRow = ConstructionNotificationRow | CollectionFollowUpNotificationRow | DocumentWorkflowNotificationRow;

export type CrmNotificationSummary = {
  total: number;
  actionNeeded: number;
  overdueFollowUps: number;
  dueTodayFollowUps: number;
  scheduledFollowUps: number;
  constructionPending: number;
  acknowledged: number;
  dismissed: number;
  withdrawn: number;
  oldestPendingDays: number;
};
