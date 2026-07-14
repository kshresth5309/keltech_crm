import { describe, expect, it } from "vitest";
import {
  collectionContactItems,
  collectionOfficeRemarkCount,
  visibleCollectionOfficeRemarks,
} from "./collectionDetailModel";
import type { CollectionWorklistRow } from "./types";

function row(overrides: Partial<CollectionWorklistRow> = {}): CollectionWorklistRow {
  return {
    unit_id: "K1-1203A",
    tower: "K1",
    floor_raw: "12",
    current_status_raw: "Booked",
    status_bucket: "sold",
    funding_raw: "HDFC Bank",
    funding_bucket: "bank",
    customer_display_name: "Subhash Chandra Verma",
    customer_name_masked: "S*****",
    customer_mobile_raw: "9873500000",
    customer_email_raw: "customer@example.com",
    customer_city: "Uttar Pradesh",
    demand_total: 5793564,
    receipt_credit_total: 827652,
    receipt_debit_total: 0,
    latest_receipt_date: "2026-07-01",
    ledger_balance_amount: 5793564,
    financial_pending_amount: 5793564,
    payment_plan_due_total: 0,
    payment_plan_row_count: 0,
    open_issue_count: 0,
    collection_case_id: null,
    collection_version_id: null,
    collection_status: "open",
    collection_stage: "not_started",
    priority: "normal",
    owner_user_id: null,
    assigned_user_ids: [],
    assigned_user_names: [],
    promised_amount: null,
    promised_date: null,
    hot_reason: null,
    progress_note: null,
    last_contacted_at: null,
    latest_interaction_outcome: null,
    interaction_count: 0,
    next_follow_up_at: null,
    active_follow_up_count: 0,
    overdue_follow_up_count: 0,
    today_follow_up_count: 0,
    is_pending_collection: true,
    is_hot: false,
    office_remark_count: 2,
    office_remarks: [
      {
        id: "remark-1",
        remark_text: "Customer requested callback after bank confirmation.",
        remark_source: "Office",
        print_date: "2026-07-09",
        source_row: 12,
      },
      {
        id: "remark-2",
        remark_text: "Agreement documents pending.",
        remark_source: "Sales",
        print_date: "2026-07-01",
        source_row: 7,
      },
    ],
    construction_trigger_count: 0,
    construction_trigger_pending_count: 0,
    construction_trigger_acknowledged_count: 0,
    construction_trigger_dismissed_count: 0,
    construction_trigger_labels: [],
    is_construction_trigger_only: false,
    source_file: "K1.xlsx",
    source_sheet: "Ledger",
    source_row: 120,
    ...overrides,
  };
}

describe("collection detail model", () => {
  it("returns contact number and email for the selected collection unit", () => {
    expect(collectionContactItems(row())).toEqual([
      { label: "Contact No.", value: "9873500000" },
      { label: "Email", value: "customer@example.com" },
    ]);
  });

  it("returns visible office remarks with the newest remarks first", () => {
    expect(visibleCollectionOfficeRemarks(row(), 1)).toEqual([
      {
        id: "remark-1",
        remark_text: "Customer requested callback after bank confirmation.",
        remark_source: "Office",
        print_date: "2026-07-09",
        source_row: 12,
      },
    ]);
  });

  it("handles rows from the older live worklist before office remarks migration is applied", () => {
    const legacyRow = {
      ...row(),
      office_remark_count: undefined,
      office_remarks: undefined,
    } as unknown as CollectionWorklistRow;

    expect(collectionOfficeRemarkCount(legacyRow)).toBe(0);
    expect(visibleCollectionOfficeRemarks(legacyRow)).toEqual([]);
  });
});
