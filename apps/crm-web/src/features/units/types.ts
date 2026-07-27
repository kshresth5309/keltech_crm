export type UnitRow = {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  raw_flat_no: string | null;
  unit_type_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  lender_raw?: string | null;
  loan_branch_raw?: string | null;
  customer_name_search?: string | null;
  customer_mobile_search?: string | null;
  customer_email_search?: string | null;
  customer_city_search?: string | null;
  area_bba_sq_ft: number | null;
  diff_area_sq_ft: number | null;
  super_area_sq_ft: number | null;
  price_psf: number | null;
  total_due_with_tax: number | null;
  amount_received_with_tax: number | null;
  balance_amount: number | null;
  bsp_due_pct: number | null;
  total_received_pct: number | null;
  broker_raw: string | null;
  unit_correction_note: string | null;
  unit_corrected_at: string | null;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
};

export type UnitFilters = {
  search: string;
  tower: string;
  status: string;
  floor: string;
  funding: string;
  fundingDetail: string;
  unitType: string;
  balanceBand: "all" | "positive" | "negative" | "zeroOrBlank";
};

export type UnitSort = "unit_asc" | "balance_desc" | "balance_asc" | "status_asc" | "funding_asc" | "customer_asc";

export type BookingRow = {
  id: string;
  unit_id: string;
  booking_date: string | null;
  bba_date: string | null;
  agreement_date: string | null;
  broker_raw: string | null;
  source_kind: "imported_excel" | "operational_booking";
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  created_at?: string;
};

export type OperationalBookingHistoryRow = {
  id: string;
  unit_id: string;
  workflow_status: "active" | "cancelled" | "superseded";
  booking_date: string | null;
  bba_date: string | null;
  agreement_date: string | null;
  broker_raw: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  status_raw: string | null;
  status_bucket: string | null;
  booking_note: string | null;
  source_kind: "operational_booking";
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  cancellation_note: string | null;
  active_payment_plan_version_id: string | null;
  active_payment_plan_version_no: number | null;
  payment_plan_version_count: number;
  active_payment_plan_line_count: number;
  active_payment_plan_total: number;
};

export type OperationalPaymentPlanVersionHistoryRow = {
  id: string;
  booking_id: string;
  unit_id: string;
  version_no: number;
  version_status: "active" | "superseded";
  version_note: string | null;
  created_at: string;
  updated_at: string;
  superseded_at: string | null;
  line_count: number;
  total_amount: number;
};

export type LoanRow = {
  id: string;
  unit_id: string;
  funding_raw: string | null;
  funding_bucket: string | null;
  loan_branch_raw: string | null;
  lender_raw: string | null;
  sanction_amount: number | null;
  sanction_date: string | null;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
};

export type CustomerPrivileged = {
  id: string;
  unit_id: string;
  name_raw: string | null;
  mobile_raw: string | null;
  email_raw: string | null;
  pan_raw: string | null;
  uid_raw: string | null;
  address_raw: string | null;
  city_raw: string | null;
  customer_correction_note: string | null;
  customer_corrected_at: string | null;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
};

export type CustomerRedacted = {
  unit_id: string;
  has_customer: boolean;
  name_masked: string | null;
  mobile_masked: string | null;
  email_masked: string | null;
  pan_masked: string | null;
  uid_masked: string | null;
  city_raw: string | null;
};

export type DemandLine = {
  id: string;
  unit_id: string;
  sequence_no: number;
  section_raw: string | null;
  demand_date: string | null;
  demand_amount: number | null;
  raw_values: Record<string, unknown>;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
};

export type ReceiptLine = {
  id: string;
  unit_id: string;
  sequence_no: number;
  receipt_date: string | null;
  receipt_no_raw: string | null;
  mode_of_payment_raw: string | null;
  debit_amount: number | null;
  credit_amount: number | null;
  total_received_amount: number | null;
  receipt_note: string | null;
  raw_values: Record<string, unknown>;
  source_kind: "imported_excel" | "operational_receipt";
  source_file: string;
  source_sheet: string;
  source_row: number | null;
};

export type OperationalReceiptHistoryRow = {
  id: string;
  unit_id: string;
  workflow_status: "active" | "cancelled" | "superseded";
  supersedes_receipt_id: string | null;
  sequence_no: number;
  receipt_date: string | null;
  receipt_no_raw: string | null;
  mode_of_payment_raw: string | null;
  debit_amount: number | null;
  credit_amount: number | null;
  total_received_amount: number | null;
  receipt_note: string | null;
  source_kind: "operational_receipt";
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  cancellation_note: string | null;
};

export type PaymentPlanMilestone = {
  id: string;
  unit_id: string;
  sequence_no: number;
  due_date: string | null;
  milestone_raw: string;
  milestone_bucket: string | null;
  basis_raw: string | null;
  due_percent: number | null;
  base_amount: number | null;
  service_tax_amount: number | null;
  gst_percent: number | null;
  gst_amount: number | null;
  total_amount: number | null;
  due_amount: number | null;
  raw_values: Record<string, unknown>;
  source_kind: "imported_excel" | "operational_booking";
  source_file: string;
  source_sheet: string;
  source_row: number | null;
};

export type OfficeRemark = {
  id: string;
  unit_id: string;
  remark_text: string;
  remark_source: string;
  print_date: string | null;
  source_row: number | null;
};

export type ImportIssue = {
  id: string;
  unit_id: string | null;
  issue_type: string;
  severity: "low" | "medium" | "high";
  status: "open" | "accepted" | "resolved" | "ignored";
  details: string | null;
  recommended_action: string | null;
  source_file: string;
  source_sheet: string | null;
  source_row: number | null;
};

export type IssueReview = {
  issue_id: string;
  status: "open" | "accepted" | "resolved" | "ignored";
  review_note: string | null;
};

export type UnitFieldEditPayload = {
  unit_id: string;
  status_raw?: string | null;
  status_bucket?: string | null;
  funding_raw?: string | null;
  funding_bucket?: string | null;
  broker_raw?: string | null;
  correction_note?: string | null;
  updated_by?: string;
};

export type CustomerFieldEditPayload = {
  unit_id: string;
  name_raw?: string | null;
  mobile_raw?: string | null;
  email_raw?: string | null;
  pan_raw?: string | null;
  uid_raw?: string | null;
  address_raw?: string | null;
  city_raw?: string | null;
  correction_note?: string | null;
  updated_by?: string;
};
