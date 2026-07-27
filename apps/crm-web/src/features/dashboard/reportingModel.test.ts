import { describe, expect, it } from "vitest";
import { aggregate, attentionUnits, buildConstructionHeatmap, buildManagementExceptions, buildReceiptTrend, buildStaffWorkload, buildTowerRisk, EMPTY_FILTERS, filterReportingData } from "./reportingModel";
import type { ConstructionReportRow, IssuedDemandReportRow, ReceiptReportRow, ReportingUnitRow } from "./types";

const unit = (overrides: Partial<ReportingUnitRow> = {}): ReportingUnitRow => ({
  unit_id: "K1-101", tower: "K1", floor_raw: "1", current_status_raw: "Booked", status_bucket: "booked",
  funding_raw: "Bank", funding_bucket: "bank", booking_date: "2026-01-01", latest_demand_date: "2026-07-01",
  latest_receipt_date: null, pending_amount: 100, ageing_band: "0_30", age_days: 10, collection_status: "open",
  collection_stage: "contacted", priority: "high", owner_user_id: "owner", assigned_user_ids: ["staff"],
  assigned_user_names: ["Collector"], promised_amount: 50, promised_date: "2026-07-20", next_follow_up_at: null,
  overdue_follow_up_count: 1, today_follow_up_count: 0, is_hot: true, open_issue_count: 0,
  attention_reasons: ["hot_collection", "overdue_follow_up"], ...overrides,
});

describe("management reporting model", () => {
  it("applies dimension and dataset-specific date filters", () => {
    const demand = { unit_id: "K1-101", tower: "K1", status_bucket: "booked", milestone_id: "m1", issued_at: "2026-07-02" } as IssuedDemandReportRow;
    const receipt = { unit_id: "K1-101", tower: "K1", status_bucket: "booked", receipt_date: "2026-06-30" } as ReceiptReportRow;
    const filters = { ...EMPTY_FILTERS, tower: "K1", dateFrom: "2026-07-01", dateTo: "2026-07-31" };
    const result = filterReportingData([unit()], [demand], [receipt], [], filters);
    expect(result.units).toHaveLength(1);
    expect(result.demands).toHaveLength(1);
    expect(result.receipts).toHaveLength(0);
  });

  it("reconciles exact amounts and staff attention workload", () => {
    const rows = [unit(), unit({ unit_id: "K1-102", pending_amount: "250", is_hot: false, attention_reasons: ["data_issue"], overdue_follow_up_count: 0, promised_date: "2026-07-01" })];
    expect(aggregate(rows, (row) => row.ageing_band, (row) => Number(row.pending_amount))[0]).toMatchObject({ amount: 350, count: 2 });
    expect(attentionUnits(rows)).toHaveLength(2);
    expect(buildStaffWorkload(rows, [{ id: "staff", name: "Collector" }], "2026-07-15")[0]).toMatchObject({ count: 2, amount: 350, hot: 1, overdueFollowUps: 1, promises: 1, missedPromises: 1 });
  });

  it("builds bounded trend, tower-risk, heatmap, and prioritized exception summaries", () => {
    const rows = [unit(), unit({ unit_id: "K1-102", pending_amount: 250, promised_date: "2026-07-01", age_days: 120, ageing_band: "91_plus" })];
    const receipts = [{ receipt_month: "2026-06-01", received_amount: 80 }, { receipt_month: "2026-07-01", received_amount: 120 }] as ReceiptReportRow[];
    expect(buildReceiptTrend(receipts, 3, new Date("2026-07-15"))).toEqual([
      expect.objectContaining({ key: "2026-05", amount: 0 }),
      expect.objectContaining({ key: "2026-06", amount: 80 }),
      expect.objectContaining({ key: "2026-07", amount: 120 }),
    ]);
    expect(buildTowerRisk(rows, "2026-07-15")[0]).toMatchObject({ tower: "K1", amount: 350, units: 2, missedPromises: 1 });
    const construction = [{ tower: "K1", milestone_id: "m1", milestone_label: "Foundation", display_order: 1, eligible_unit_count: 10, completed_unit_count: 7 }] as ConstructionReportRow[];
    expect(buildConstructionHeatmap(construction).rows[0].cells[0]).toMatchObject({ eligible: 10, completed: 7, percent: 70 });
    const demands = [{ unit_id: "K1-101", demand_stage: "final_escalation" }] as IssuedDemandReportRow[];
    expect(buildManagementExceptions(rows, demands, "2026-07-15")[0]).toMatchObject({ unit_id: "K1-101", reason: "Final escalation" });
  });
});
