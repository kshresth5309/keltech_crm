export type LedgerTab = "summary" | "demands" | "receipts" | "paymentPlan";

export type BalanceBand = "all" | "positive" | "negative" | "zeroOrBlank";

export type LedgerFilters = {
  search: string;
  tower: string;
  status: string;
  funding: string;
  fundingDetail: string;
  balanceBand: BalanceBand;
};

export type LedgerSort = "unit_asc" | "balance_desc" | "balance_asc" | "status_asc" | "funding_asc" | "customer_asc";

export type LedgerSearchMetadata = {
  lender_raw?: string | null;
  loan_branch_raw?: string | null;
  customer_name_search?: string | null;
  customer_mobile_search?: string | null;
  customer_email_search?: string | null;
  customer_city_search?: string | null;
};

export type LedgerUnitSummary = LedgerSearchMetadata & {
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
  super_area_sq_ft: number | null;
  total_due_with_tax: number | null;
  amount_received_with_tax: number | null;
  balance_amount: number | null;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
  demand_row_count: number;
  latest_demand_date: string | null;
  demand_total: number | null;
  receipt_row_count: number;
  latest_receipt_date: string | null;
  receipt_debit_total: number | null;
  receipt_credit_total: number | null;
  payment_plan_row_count: number;
  payment_plan_due_total: number | null;
  open_issue_count: number;
};

export type LedgerDemandRow = LedgerSearchMetadata & {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  balance_amount: number | null;
  sequence_no: number;
  section_raw: string | null;
  demand_date: string | null;
  demand_amount: number | null;
  raw_values: Record<string, unknown>;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
};

export type LedgerReceiptRow = LedgerSearchMetadata & {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  balance_amount: number | null;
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
  imported_at: string;
};

export type LedgerPaymentPlanRow = LedgerSearchMetadata & {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  balance_amount: number | null;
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
  imported_at: string;
};

export type LedgerRow = LedgerDemandRow | LedgerReceiptRow | LedgerPaymentPlanRow;
