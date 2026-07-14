import { describe, expect, it } from "vitest";
import { mergeConstructionTriggers } from "./constructionTriggerModel";
import type { CollectionConstructionTriggerRow, CollectionWorklistRow } from "./types";

function trigger(overrides: Partial<CollectionConstructionTriggerRow> = {}): CollectionConstructionTriggerRow {
  return {
    trigger_key: "trigger-1",
    unit_id: "K1-1401",
    tower: "K1",
    floor_raw: "14",
    milestone_id: "milestone-1",
    milestone_code: "floor_slab",
    milestone_label: "Floor slab",
    payment_plan_source_kind: "imported_excel",
    payment_plan_row_id: "plan-row-1",
    payment_plan_milestone_raw: "On casting of 14th floor slab",
    due_percent: 10,
    due_amount: 500000,
    construction_progress_version_id: "progress-version-1",
    construction_completed_at: "2026-07-13T10:00:00Z",
    became_eligible_at: "2026-07-13T10:00:00Z",
    disposition_status: "pending",
    disposition_note: null,
    disposition_version_no: null,
    disposition_at: null,
    disposition_by: null,
    disposition_by_name: null,
    payment_plan_raw_values: { c1: "On completion of Super Structure", c5: 0.15, c7: 500000 },
    current_status_raw: "Booked",
    status_bucket: "sold",
    funding_raw: "Bank",
    funding_bucket: "bank",
    customer_display_name: "Customer",
    customer_name_masked: "C******",
    customer_city: "Noida",
    customer_mobile_raw: "9999999999",
    customer_email_raw: "customer@example.com",
    demand_total: 0,
    receipt_debit_total: 0,
    receipt_credit_total: 0,
    latest_receipt_date: null,
    ledger_balance_amount: 0,
    financial_pending_amount: 0,
    payment_plan_due_total: 500000,
    payment_plan_row_count: 1,
    open_issue_count: 0,
    source_file: "K1.xlsx",
    source_sheet: "Payment Plan",
    source_row: 14,
    ...overrides,
  };
}

describe("construction trigger collection merge", () => {
  it("creates a practical worklist row when a trigger unit has no existing collection case or pending ledger row", () => {
    const [row] = mergeConstructionTriggers([], [trigger()]);
    expect(row.unit_id).toBe("K1-1401");
    expect(row.collection_case_id).toBeNull();
    expect(row.construction_trigger_pending_count).toBe(1);
    expect(row.is_construction_trigger_only).toBe(true);
  });

  it("adds trigger counts to an existing worklist row without replacing collection state", () => {
    const existing = { unit_id: "K1-1401", collection_case_id: "case-1" } as CollectionWorklistRow;
    const [row] = mergeConstructionTriggers([existing], [trigger(), trigger({ trigger_key: "trigger-2", disposition_status: "acknowledged" })]);
    expect(row.collection_case_id).toBe("case-1");
    expect(row.construction_trigger_count).toBe(2);
    expect(row.construction_trigger_pending_count).toBe(1);
    expect(row.construction_trigger_acknowledged_count).toBe(1);
  });
});
