export type DocumentLifecycleState =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "issued"
  | "superseded"
  | "voided"
  | "withdrawn";

export type DocumentValidationState = "incomplete" | "warnings" | "valid" | "blocked_template";
export type DemandDocumentType = "demand_letter" | "reminder_1" | "reminder_2" | "reminder_3" | "final_reminder";

export type DemandAction =
  | "generate_demand"
  | "continue_draft"
  | "awaiting_approval"
  | "issue"
  | "view_issued"
  | "generate_reminder"
  | "review_payment"
  | "cancellation_review";

export type DocumentGeneratorCandidate = {
  trigger_key: string;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  milestone_id: string;
  milestone_label: string;
  payment_plan_source_kind: "imported_excel" | "operational_booking";
  payment_plan_row_id: string;
  payment_plan_milestone_raw: string | null;
  due_percent: number | null;
  due_amount: number | null;
  construction_progress_version_id: string;
  construction_completed_at: string;
  became_eligible_at: string;
  disposition_status: "pending" | "acknowledged" | "dismissed" | "withdrawn";
  demand_case_id: string | null;
  demand_status: string | null;
  generated_document_id: string | null;
  document_state: DocumentLifecycleState | null;
  next_action: DemandAction;
  action_due_at?: string | null;
  current_balance?: number | null;
};
export type DocumentGeneratorContext = DocumentGeneratorCandidate & {
  customer_name_masked: string | null;
  customer_city: string | null;
  development_template_version_id: string;
  development_only: boolean;
  preview_notice: string;
  previous_unpaid_candidate: number;
  candidate_net_demand: number;
  calculation_review_required: boolean;
};

export type DocumentBankAccount = {
  bank_account_id: string;
  account_key: string;
  display_label: string;
  account_version_id: string;
  version_no: number;
  company_name: string;
  bank_name: string;
  account_number: string;
  account_last4: string;
  ifsc_code: string;
  branch_address: string;
  verification_status: "user_provided" | "verified" | "rejected";
  supplied_at: string;
};

export type GeneratedDocumentWorkspaceRow = {
  document_id: string;
  unit_id: string;
  document_type: string;
  demand_case_id: string | null;
  source_trigger_key: string | null;
  version_id: string;
  version_no: number;
  lifecycle_state: DocumentLifecycleState;
  validation_state: DocumentValidationState;
  validation_messages: string[];
  template_version_id: string;
  template_name: string;
  template_version_no: number;
  is_development_placeholder: boolean;
  source_snapshot: Record<string, unknown>;
  final_values: Record<string, unknown>;
  override_map: Record<string, unknown>;
  calculation_snapshot: Record<string, unknown>;
  document_number: string | null;
  drive_url: string | null;
  approved_by: string | null;
  approved_at: string | null;
  issued_by: string | null;
  issued_at: string | null;
  delivery_method: string | null;
  delivery_recipient: string | null;
  dispatch_reference: string | null;
  demand_status: string | null;
  current_balance: number | null;
  next_action_at: string | null;
  created_by: string;
  created_at: string;
};

export type DocumentAutofill = {
  trigger_key: string;
  unit_id: string;
  tower: string;
  floor: string | null;
  milestone: string | null;
  due_percent: number | null;
  current_due_amount: number | null;
  previous_unpaid_candidate: number;
  candidate_net_demand: number;
  customer: { name: string | null; mobile: string | null; address: string | null; city: string | null };
  payment_plan_rows: Array<{
    sequence_no: number;
    milestone: string | null;
    due_percent: number | null;
    base_amount: number | null;
    sgst_amount: number | null;
    cgst_amount: number | null;
    tax_amount: number | null;
    total_amount: number | null;
    percent_source: string;
    amount_source: string;
    requires_review: boolean;
  }>;
  received_total: number;
  financial_summary: {
    status: "ready" | "review_required" | "blocked";
    messages: string[];
    base_due_total: number | null;
    tax_rate_percent: number | null;
    sgst_rate_percent: number | null;
    cgst_rate_percent: number | null;
    tax_total: number | null;
    gross_tax_rate_percent: number | null;
    gross_tax_total: number | null;
    gross_due_total: number | null;
    effective_tax_total: number | null;
    cumulative_due_after_credit: number | null;
    input_credit_rate_percent: number | null;
    input_credit_total: number | null;
    received_base: number | null;
    received_sgst: number | null;
    received_cgst: number | null;
    received_total: number;
    net_base: number | null;
    net_sgst: number | null;
    net_cgst: number | null;
    net_amount: number | null;
    advance_credit: number | null;
    interest: 0;
    tax_source: string | null;
    gross_tax_source: string | null;
    receipt_source: string;
  };
  defaults: { project_name: string; project_address: string; crm_phone: string; payment_days: string; payment_days_words: string; salutation: string };
  development_only: true;
  preview_notice: string;
};

export type DevelopmentDemandDraft = {
  values: Record<string, string>;
  overrideReason: string;
  bankAccountVersionId: string;
};
