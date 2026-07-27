import { describe, expect, it } from "vitest";
import { filterLedgerRows, filterLedgerSummaries, ledgerTabLabel, paginateLedgerRows, sortLedgerRows } from "./filtering";

const summaries = [
  {
    id: "1",
    import_batch_id: "batch",
    unit_id: "K2-1203A",
    tower: "K2",
    floor_raw: "12",
    raw_flat_no: "1203A",
    unit_type_raw: "3 BHK",
    current_status_raw: "Booked (Active)",
    status_bucket: "active",
    funding_raw: "HDFC Bank",
    funding_bucket: "home_loan",
    lender_raw: "HDFC Bank",
    loan_branch_raw: "Noida Sector 18",
    customer_name_search: "Sanjay Buyer",
    customer_mobile_search: "9999999999",
    customer_email_search: "buyer@example.com",
    customer_city_search: "Noida",
    super_area_sq_ft: 1685,
    total_due_with_tax: 1000,
    amount_received_with_tax: 700,
    balance_amount: 300,
    source_file: "ledger.xlsm",
    source_sheet: "K2-1203A",
    source_row: 42,
    imported_at: "2026-07-01T00:00:00Z",
    demand_row_count: 2,
    latest_demand_date: "2026-06-01",
    demand_total: 1000,
    receipt_row_count: 1,
    latest_receipt_date: "2026-06-02",
    receipt_debit_total: 0,
    receipt_credit_total: 700,
    payment_plan_row_count: 3,
    payment_plan_due_total: 1000,
    open_issue_count: 0,
  },
  {
    id: "2",
    import_batch_id: "batch",
    unit_id: "K5-0202",
    tower: "K5",
    floor_raw: "2",
    raw_flat_no: "0202",
    unit_type_raw: "2 BHK",
    current_status_raw: "Unsold",
    status_bucket: "unsold",
    funding_raw: null,
    funding_bucket: null,
    lender_raw: null,
    loan_branch_raw: null,
    customer_name_search: "Asha Buyer",
    customer_mobile_search: "8888888888",
    customer_email_search: null,
    customer_city_search: "Pune",
    super_area_sq_ft: 1180,
    total_due_with_tax: null,
    amount_received_with_tax: null,
    balance_amount: 0,
    source_file: "ledger.xlsm",
    source_sheet: "K5-0202",
    source_row: 18,
    imported_at: "2026-07-01T00:00:00Z",
    demand_row_count: 0,
    latest_demand_date: null,
    demand_total: 0,
    receipt_row_count: 0,
    latest_receipt_date: null,
    receipt_debit_total: 0,
    receipt_credit_total: 0,
    payment_plan_row_count: 0,
    payment_plan_due_total: 0,
    open_issue_count: 1,
  },
] as const;

const receiptRows = [
  {
    id: "r1",
    import_batch_id: "batch",
    unit_id: "K2-1203A",
    tower: "K2",
    floor_raw: "12",
    current_status_raw: "Booked (Active)",
    status_bucket: "active",
    funding_raw: "HDFC Bank",
    funding_bucket: "home_loan",
    balance_amount: 300,
    sequence_no: 1,
    receipt_date: "2026-06-02",
    receipt_no_raw: "36801",
    mode_of_payment_raw: "Chq No. 36801",
    debit_amount: null,
    credit_amount: 100000,
    total_received_amount: 100000,
    receipt_note: null,
    raw_values: {
      c6: "5/14/2025",
      c7: "Chq No. 36801",
      c9: 100000,
      c10: 100000,
      total_received_label: "Total Received",
    },
    source_kind: "imported_excel",
    source_file: "ledger.xlsm",
    source_sheet: "K2-1203A",
    source_row: 88,
    imported_at: "2026-07-01T00:00:00Z",
  },
] as const;

const paymentPlanRows = [
  {
    id: "p1",
    import_batch_id: "batch",
    unit_id: "K1-003",
    tower: "K1",
    floor_raw: "0",
    current_status_raw: "Unsold",
    status_bucket: "unsold",
    funding_raw: null,
    funding_bucket: null,
    balance_amount: 0,
    sequence_no: 1,
    due_date: null,
    milestone_raw: "On Srart of Sixth Floor Roof Slab",
    milestone_bucket: null,
    basis_raw: null,
    due_percent: null,
    base_amount: null,
    service_tax_amount: null,
    gst_percent: null,
    gst_amount: null,
    total_amount: null,
    due_amount: null,
    raw_values: {
      c1: "On Srart of Sixth Floor Roof Slab",
      c5: 0.05,
      c6: "Of Sales Price",
    },
    source_kind: "imported_excel",
    source_file: "ledger.xlsm",
    source_sheet: "K1-003",
    source_row: 40,
    imported_at: "2026-07-01T00:00:00Z",
  },
] as const;

const baseFilters = {
  search: "",
  tower: "all",
  status: "all",
  funding: "all",
  fundingDetail: "all",
  balanceBand: "all" as const,
};

describe("ledger filtering", () => {
  it("filters summaries by search, tower, status, funding, and balance band", () => {
    const result = filterLedgerSummaries(summaries, {
      ...baseFilters,
      search: "1203",
      tower: "K2",
      status: "active",
      funding: "home_loan",
      balanceBand: "positive",
    });

    expect(result.map((row) => row.unit_id)).toEqual(["K2-1203A"]);
  });

  it("keeps zero and blank balances together", () => {
    expect(
      filterLedgerSummaries(summaries, { ...baseFilters, balanceBand: "zeroOrBlank" }).map(
        (row) => row.unit_id,
      ),
    ).toEqual(["K5-0202"]);
  });

  it("searches customer name, phone, lender, and filters lender detail", () => {
    expect(filterLedgerSummaries(summaries, { ...baseFilters, search: "Sanjay" }).map((row) => row.unit_id)).toEqual(["K2-1203A"]);
    expect(filterLedgerSummaries(summaries, { ...baseFilters, search: "999999" }).map((row) => row.unit_id)).toEqual(["K2-1203A"]);
    expect(filterLedgerSummaries(summaries, { ...baseFilters, fundingDetail: "HDFC Bank" }).map((row) => row.unit_id)).toEqual(["K2-1203A"]);
  });

  it("sorts lowest and highest balance and customer name", () => {
    expect(sortLedgerRows(summaries, "balance_asc").map((row) => row.unit_id)).toEqual(["K5-0202", "K2-1203A"]);
    expect(sortLedgerRows(summaries, "balance_desc").map((row) => row.unit_id)).toEqual(["K2-1203A", "K5-0202"]);
    expect(sortLedgerRows(summaries, "customer_asc").map((row) => row.unit_id)).toEqual(["K5-0202", "K2-1203A"]);
  });

  it("searches receipt numbers and raw Excel source values", () => {
    expect(filterLedgerRows(receiptRows, { ...baseFilters, search: "36801" }).map((row) => row.id)).toEqual([
      "r1",
    ]);
    expect(
      filterLedgerRows(receiptRows, { ...baseFilters, search: "total received" }).map((row) => row.id),
    ).toEqual(["r1"]);
  });

  it("searches derived payment-plan normalization values", () => {
    expect(
      filterLedgerRows(paymentPlanRows, { ...baseFilters, search: "floor_slab" }).map((row) => row.id),
    ).toEqual(["p1"]);
    expect(
      filterLedgerRows(paymentPlanRows, { ...baseFilters, search: "spelling" }).map((row) => row.id),
    ).toEqual(["p1"]);
  });

  it("paginates ledger rows", () => {
    expect(paginateLedgerRows(summaries, 1, 1).map((row) => row.unit_id)).toEqual(["K2-1203A"]);
    expect(paginateLedgerRows(summaries, 1, "all").map((row) => row.unit_id)).toEqual([
      "K2-1203A",
      "K5-0202",
    ]);
  });

  it("labels tabs", () => {
    expect(ledgerTabLabel("summary")).toBe("Summary");
    expect(ledgerTabLabel("paymentPlan")).toBe("Payment Plan");
  });
});
