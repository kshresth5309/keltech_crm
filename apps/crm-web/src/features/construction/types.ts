export type ConstructionProgressStatus = "not_started" | "completed" | "reopened";
export type ConstructionPaymentLinkStatus = "approved" | "suggested" | "no_link";

export type ConstructionWorkspaceRow = {
  milestone_id: string;
  milestone_version_id: string;
  milestone_code: string;
  milestone_label: string;
  display_order: number;
  collection_relevant: boolean;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  unit_status_raw: string | null;
  progress_id: string | null;
  progress_version_id: string | null;
  progress_version_no: number | null;
  progress_status: ConstructionProgressStatus;
  effective_at: string | null;
  progress_note: string | null;
  correction_reason: string | null;
  actor_user_id: string | null;
  actor_display_name: string | null;
  batch_id: string | null;
  payment_link_status: ConstructionPaymentLinkStatus;
  approved_payment_link_count: number;
  suggested_payment_link_count: number;
  collection_trigger_count: number;
};

export type ConstructionHistoryRow = {
  unit_id: string;
  milestone_id: string;
  milestone_code: string;
  milestone_label: string;
  progress_version_id: string;
  version_no: number;
  version_status: "active" | "superseded";
  progress_status: "completed" | "reopened";
  effective_at: string;
  progress_note: string | null;
  correction_reason: string | null;
  actor_user_id: string;
  actor_display_name: string | null;
  batch_id: string;
  batch_action: "complete" | "reopen";
  tower_snapshot: string;
  floor_raw_snapshot: string | null;
  recorded_at: string;
  superseded_at: string | null;
};

export type ConstructionProgressResult = {
  batch_id: string;
  selected_count: number;
  changed_count: number;
  unchanged_count: number;
};

export type ConstructionMilestoneCatalogRow = {
  milestone_id: string;
  milestone_code: string;
  milestone_version_id: string;
  version_no: number;
  milestone_label: string;
  milestone_description: string | null;
  display_order: number;
  is_active: boolean;
  collection_relevant: boolean;
  change_note: string | null;
  created_at: string;
  created_by: string | null;
};

export type ConstructionPaymentPlanMappingRow = {
  payment_plan_row_id: string;
  payment_plan_source_kind: "imported_excel" | "operational_booking";
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  sequence_no: number;
  milestone_raw: string;
  milestone_bucket: string | null;
  due_percent: number | null;
  due_amount: number | null;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  link_id: string | null;
  link_version_id: string | null;
  milestone_id: string | null;
  milestone_code: string | null;
  milestone_label: string | null;
  review_status: "unreviewed" | "suggested" | "approved" | "rejected";
  match_method: "exact_rule" | "normalized_rule" | "manual" | null;
  confidence: "exact" | "inferred" | "manual_review" | "unparsed" | null;
  review_note: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

export type ConstructionSelection = {
  milestoneId: string;
  tower: string;
  floor: string;
  unitIds: string[];
};

export type ConstructionFilters = {
  tower: string;
  floor: string;
  status: "all" | ConstructionProgressStatus;
  search: string;
};

export type ConstructionProgressDraft = {
  action: "complete" | "reopen";
  milestoneId: string;
  tower: string;
  floor: string;
  unitIds: string[];
  note: string;
  reason: string;
  effectiveAt: string;
};
