export type CollectionStatus =
  | "open"
  | "in_progress"
  | "promise_to_pay"
  | "dispute"
  | "on_hold"
  | "escalated"
  | "resolved"
  | "closed";

export type CollectionStage =
  | "not_started"
  | "contacted"
  | "promise_received"
  | "partial_payment"
  | "payment_received"
  | "disputed"
  | "escalated"
  | "on_hold"
  | "closed";

export type CollectionPriority = "low" | "normal" | "high" | "urgent";
export type CollectionChannel = "phone" | "whatsapp" | "email" | "sms" | "office_visit" | "site_visit" | "other";
export type CollectionDirection = "outbound" | "inbound";
export type CollectionOutcome =
  | "connected"
  | "no_answer"
  | "switched_off"
  | "callback_requested"
  | "promise_to_pay"
  | "dispute"
  | "paid_claimed"
  | "wrong_number"
  | "other";
export type FollowUpType = "call" | "whatsapp" | "email" | "visit" | "internal_review" | "other";
export type FollowUpBand = "all" | "overdue" | "today" | "next7" | "none";
export type PendingBand = "all" | "positive" | "cleared" | "activeOnly";
export type WorkScope = "all" | "mine" | "unassigned";
export type AttentionBand = "all" | "hot" | "overdue" | "today" | "next7" | "noContact" | "promiseMissed";
export type ConstructionTriggerBand = "all" | "pending" | "acknowledged" | "dismissed";

export type CollectionFilters = {
  search: string;
  tower: string;
  status: string;
  funding: string;
  fundingDetail: string;
  collectionStatus: CollectionStatus | "all";
  priority: CollectionPriority | "all";
  followUpBand: FollowUpBand;
  pendingBand: PendingBand;
  workScope: WorkScope;
  attentionBand: AttentionBand;
  constructionTriggerBand: ConstructionTriggerBand;
  ownerUserId: string;
  assigneeUserId: string;
};

export type CollectionSort = "smart" | "pending_desc" | "pending_asc" | "balance_desc" | "balance_asc" | "status_asc" | "customer_asc" | "unit_asc";

export type CollectionWorklistRow = {
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  lender_raw?: string | null;
  loan_branch_raw?: string | null;
  customer_name_masked: string | null;
  customer_display_name: string | null;
  customer_mobile_raw: string | null;
  customer_email_raw: string | null;
  customer_city: string | null;
  demand_total: number | null;
  receipt_debit_total: number | null;
  receipt_credit_total: number | null;
  latest_receipt_date: string | null;
  ledger_balance_amount: number | null;
  financial_pending_amount: number | null;
  payment_plan_due_total: number | null;
  payment_plan_row_count: number;
  open_issue_count: number;
  collection_case_id: string | null;
  collection_version_id: string | null;
  collection_status: CollectionStatus | null;
  collection_stage: CollectionStage | null;
  priority: CollectionPriority | null;
  owner_user_id: string | null;
  assigned_user_ids: string[];
  assigned_user_names: string[];
  promised_amount: number | null;
  promised_date: string | null;
  hot_reason: string | null;
  progress_note: string | null;
  last_contacted_at: string | null;
  latest_interaction_outcome: CollectionOutcome | null;
  interaction_count: number;
  next_follow_up_at: string | null;
  active_follow_up_count: number;
  overdue_follow_up_count: number;
  today_follow_up_count: number;
  is_pending_collection: boolean;
  is_hot: boolean;
  office_remark_count: number;
  office_remarks: CollectionOfficeRemark[];
  construction_trigger_count: number;
  construction_trigger_pending_count: number;
  construction_trigger_acknowledged_count: number;
  construction_trigger_dismissed_count: number;
  construction_trigger_labels: string[];
  is_construction_trigger_only: boolean;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
};

export type CollectionConstructionTriggerRow = {
  trigger_key: string;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  milestone_id: string;
  milestone_code: string;
  milestone_label: string;
  payment_plan_source_kind: "imported_excel" | "operational_booking";
  payment_plan_row_id: string;
  payment_plan_milestone_raw: string | null;
  due_percent: number | null;
  due_amount: number | null;
  construction_progress_version_id: string;
  construction_completed_at: string;
  became_eligible_at: string;
  disposition_status: "pending" | "acknowledged" | "dismissed";
  disposition_note: string | null;
  disposition_version_no: number | null;
  disposition_at: string | null;
  disposition_by: string | null;
  disposition_by_name: string | null;
  payment_plan_raw_values: Record<string, unknown>;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  customer_display_name: string | null;
  customer_name_masked: string | null;
  customer_city: string | null;
  customer_mobile_raw: string | null;
  customer_email_raw: string | null;
  demand_total: number | null;
  receipt_debit_total: number | null;
  receipt_credit_total: number | null;
  latest_receipt_date: string | null;
  ledger_balance_amount: number | null;
  financial_pending_amount: number | null;
  payment_plan_due_total: number | null;
  payment_plan_row_count: number;
  open_issue_count: number;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
};

export type CollectionOfficeRemark = {
  id: string;
  remark_text: string;
  remark_source: string;
  print_date: string | null;
  source_row: number | null;
};

export type CollectionCaseHistoryRow = {
  id: string;
  case_id: string;
  unit_id: string;
  version_no: number;
  version_status: "active" | "superseded";
  supersedes_version_id: string | null;
  collection_status: CollectionStatus;
  collection_stage: CollectionStage;
  priority: CollectionPriority;
  owner_user_id: string | null;
  promised_amount: number | null;
  promised_date: string | null;
  hot_reason: string | null;
  progress_note: string | null;
  source_kind: "manual_collection" | "ledger_balance" | "construction_milestone";
  source_ref_table: string | null;
  source_ref_id: string | null;
  raw_values: Record<string, unknown>;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  superseded_at: string | null;
};

export type CollectionInteractionHistoryRow = {
  id: string;
  case_id: string;
  unit_id: string;
  workflow_status: "active" | "superseded" | "cancelled";
  supersedes_interaction_id: string | null;
  contacted_at: string;
  channel: CollectionChannel;
  direction: CollectionDirection;
  contacted_party_raw: string | null;
  outcome: CollectionOutcome;
  conversation_note: string;
  promised_amount: number | null;
  promised_date: string | null;
  follow_up_required: boolean;
  suggested_follow_up_at: string | null;
  source_kind: "manual_collection" | "construction_milestone";
  raw_values: Record<string, unknown>;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_note: string | null;
};

export type CollectionFollowUpHistoryRow = {
  id: string;
  case_id: string;
  unit_id: string;
  workflow_status: "active" | "completed" | "cancelled" | "superseded";
  supersedes_follow_up_id: string | null;
  due_at: string;
  follow_up_type: FollowUpType;
  assigned_to: string | null;
  priority: CollectionPriority;
  reason_note: string | null;
  completion_note: string | null;
  completed_at: string | null;
  completed_by: string | null;
  source_kind: "manual_collection" | "construction_milestone";
  source_ref_table: string | null;
  source_ref_id: string | null;
  raw_values: Record<string, unknown>;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_note: string | null;
};

export type CollectionTimelineEntry = {
  id: string;
  unit_id: string;
  case_id: string;
  event_kind: "case_update" | "conversation" | "follow_up";
  event_status: string;
  event_at: string;
  created_at: string;
  updated_at: string;
  actor_user_id: string | null;
  title: string;
  body: string | null;
  metadata: Record<string, unknown>;
  source_kind: string;
};

export type CollectionCaseUpdateDraft = {
  unitId: string;
  collectionStatus: CollectionStatus;
  collectionStage: CollectionStage;
  priority: CollectionPriority;
  ownerUserId: string;
  promisedAmount: string;
  promisedDate: string;
  hotReason: string;
  progressNote: string;
};

export type CollectionInteractionDraft = {
  interactionId?: string;
  unitId: string;
  contactedAt: string;
  channel: CollectionChannel;
  direction: CollectionDirection;
  contactedPartyRaw: string;
  outcome: CollectionOutcome;
  conversationNote: string;
  promisedAmount: string;
  promisedDate: string;
  followUpRequired: boolean;
  suggestedFollowUpAt: string;
};

export type CollectionFollowUpDraft = {
  followUpId?: string;
  unitId: string;
  dueAt: string;
  followUpType: FollowUpType;
  assignedTo: string;
  priority: CollectionPriority;
  reasonNote: string;
};

export type CollectionCompletionDraft = {
  followUpId: string;
  completionNote: string;
};

export type CollectionCancellationDraft = {
  recordId: string;
  cancellationNote: string;
};

export type CollectionAssignableUser = {
  user_id: string;
  display_name: string | null;
  email: string | null;
  role: "admin" | "management" | "accounts" | "crm_staff" | "legal";
};

export type CollectionValidationResult = {
  valid: boolean;
  errors: string[];
};
