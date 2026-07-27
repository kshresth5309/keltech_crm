import { describe, expect, it } from "vitest";
import {
  collectionPendingAmount,
  filterCollectionRows,
  isCollectionHot,
  sortCollectionRows,
} from "./filtering";
import type { CollectionFilters, CollectionWorklistRow } from "./types";

const baseFilters: CollectionFilters = {
  search: "",
  tower: "all",
  status: "all",
  funding: "all",
  fundingDetail: "all",
  collectionStatus: "all",
  priority: "all",
  followUpBand: "all",
  pendingBand: "all",
  workScope: "all",
  attentionBand: "all",
  constructionTriggerBand: "all",
  ownerUserId: "all",
  assigneeUserId: "all",
};

function row(overrides: Partial<CollectionWorklistRow>): CollectionWorklistRow {
  return {
    unit_id: "K1-1001",
    tower: "K1",
    floor_raw: "10",
    current_status_raw: "Booked",
    status_bucket: "sold",
    funding_raw: "Bank",
    funding_bucket: "bank",
    lender_raw: "HDFC Bank",
    loan_branch_raw: "Noida Sector 18",
    customer_display_name: "Sanjay Buyer",
    customer_name_masked: "S*****",
    customer_mobile_raw: "9999999999",
    customer_email_raw: "buyer@example.com",
    customer_city: "Noida",
    demand_total: 300000,
    receipt_credit_total: 100000,
    receipt_debit_total: 0,
    latest_receipt_date: "2026-07-01",
    ledger_balance_amount: 250000,
    financial_pending_amount: 200000,
    payment_plan_due_total: 400000,
    payment_plan_row_count: 3,
    open_issue_count: 0,
    collection_case_id: "case-1",
    collection_version_id: "version-1",
    collection_status: "open",
    collection_stage: "contacted",
    priority: "normal",
    owner_user_id: "user-1",
    assigned_user_ids: [],
    assigned_user_names: [],
    promised_amount: null,
    promised_date: null,
    hot_reason: null,
    progress_note: "Initial call done",
    last_contacted_at: "2026-07-04T09:00:00Z",
    latest_interaction_outcome: "connected",
    interaction_count: 1,
    next_follow_up_at: "2026-07-07T09:00:00Z",
    active_follow_up_count: 1,
    overdue_follow_up_count: 0,
    today_follow_up_count: 0,
    is_pending_collection: true,
    is_hot: false,
    office_remark_count: 0,
    office_remarks: [],
    construction_trigger_count: 0,
    construction_trigger_pending_count: 0,
    construction_trigger_acknowledged_count: 0,
    construction_trigger_dismissed_count: 0,
    construction_trigger_labels: [],
    is_construction_trigger_only: false,
    source_file: "manual_collection",
    source_sheet: "collection_worklist",
    source_row: null,
    ...overrides,
  };
}

describe("collection filtering", () => {
  it("uses financial pending when the demand and receipt signal is valid", () => {
    expect(collectionPendingAmount(row({ financial_pending_amount: 125000, ledger_balance_amount: 300000 }))).toBe(125000);
    expect(collectionPendingAmount(row({ demand_total: 100000, receipt_credit_total: 100000, financial_pending_amount: 0, ledger_balance_amount: 300000 }))).toBe(0);
  });

  it("falls back to ledger balance when demand and receipt totals are missing or overpaid", () => {
    expect(collectionPendingAmount(row({ financial_pending_amount: null, ledger_balance_amount: 300000 }))).toBe(300000);
    expect(collectionPendingAmount(row({ demand_total: 0, receipt_credit_total: 0, financial_pending_amount: 0, ledger_balance_amount: 300000 }))).toBe(300000);
    expect(collectionPendingAmount(row({ demand_total: 100000, receipt_credit_total: 125000, financial_pending_amount: 0, ledger_balance_amount: 300000 }))).toBe(300000);
    expect(collectionPendingAmount(row({ financial_pending_amount: null, ledger_balance_amount: -1 }))).toBe(0);
  });

  it("searches unit, customer, notes, and outcome", () => {
    const rows = [
      row({ unit_id: "K1-1001", customer_display_name: "Sanjay Buyer", customer_name_masked: "S*****", progress_note: "Initial call done" }),
      row({ unit_id: "K2-201", customer_display_name: "Asha Buyer", customer_name_masked: "A*****", customer_mobile_raw: "8888888888", progress_note: "Needs escalation", latest_interaction_outcome: "dispute" }),
      row({
        unit_id: "K3-301",
        customer_display_name: "Neha Buyer",
        customer_mobile_raw: "7777777777",
        office_remark_count: 1,
        office_remarks: [
          {
            id: "remark-1",
            remark_text: "Bank confirmation pending from customer.",
            remark_source: "Office",
            print_date: "2026-07-09",
            source_row: 44,
          },
        ],
      }),
    ];

    expect(filterCollectionRows(rows, { ...baseFilters, search: "K2" })).toHaveLength(1);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "Asha" })).toHaveLength(1);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "A*****" })).toHaveLength(1);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "escalation" })).toHaveLength(1);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "dispute" })).toHaveLength(1);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "bank confirmation" }).map((item) => item.unit_id)).toEqual(["K3-301"]);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "999999" }).map((item) => item.unit_id)).toEqual(["K1-1001"]);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "HDFC" }).map((item) => item.unit_id)).toEqual(["K1-1001", "K2-201", "K3-301"]);
  });

  it("filters by funding type and lender or branch detail", () => {
    const rows = [
      row({ unit_id: "K1-hdfc", funding_bucket: "bank", lender_raw: "HDFC Bank", loan_branch_raw: "Noida" }),
      row({ unit_id: "K1-bom", funding_bucket: "bank", lender_raw: "Bank of Maharashtra", loan_branch_raw: "Pune" }),
      row({ unit_id: "K1-cash", funding_bucket: "cash", lender_raw: null, loan_branch_raw: null }),
    ];

    expect(filterCollectionRows(rows, { ...baseFilters, funding: "bank", fundingDetail: "Bank of Maharashtra" }).map((item) => item.unit_id)).toEqual(["K1-bom"]);
  });

  it("does not crash when searching rows from the older live worklist shape", () => {
    const legacyRow = {
      ...row({ unit_id: "K1-legacy" }),
      office_remark_count: undefined,
      office_remarks: undefined,
    } as unknown as CollectionWorklistRow;

    expect(filterCollectionRows([legacyRow], { ...baseFilters, search: "legacy" }).map((item) => item.unit_id)).toEqual(["K1-legacy"]);
  });

  it("filters by tower, status, funding, collection status, priority, and pending band", () => {
    const rows = [
      row({ unit_id: "K1-1001", tower: "K1", status_bucket: "sold", funding_bucket: "bank", collection_status: "open", priority: "urgent", financial_pending_amount: 200000 }),
      row({ unit_id: "K2-201", tower: "K2", status_bucket: "available", funding_bucket: "cash", collection_status: "closed", priority: "low", financial_pending_amount: 0 }),
    ];

    expect(filterCollectionRows(rows, { ...baseFilters, tower: "K1" }).map((item) => item.unit_id)).toEqual(["K1-1001"]);
    expect(filterCollectionRows(rows, { ...baseFilters, status: "available" }).map((item) => item.unit_id)).toEqual(["K2-201"]);
    expect(filterCollectionRows(rows, { ...baseFilters, funding: "cash" }).map((item) => item.unit_id)).toEqual(["K2-201"]);
    expect(filterCollectionRows(rows, { ...baseFilters, collectionStatus: "closed" }).map((item) => item.unit_id)).toEqual(["K2-201"]);
    expect(filterCollectionRows(rows, { ...baseFilters, priority: "urgent" }).map((item) => item.unit_id)).toEqual(["K1-1001"]);
    expect(filterCollectionRows(rows, { ...baseFilters, pendingBand: "cleared" }).map((item) => item.unit_id)).toEqual(["K2-201"]);
  });

  it("filters follow-up bands", () => {
    const rows = [
      row({ unit_id: "K1-1001", next_follow_up_at: "2026-07-05T10:00:00Z", overdue_follow_up_count: 1, today_follow_up_count: 0 }),
      row({ unit_id: "K1-1002", next_follow_up_at: "2026-07-06T10:00:00Z", overdue_follow_up_count: 0, today_follow_up_count: 1 }),
      row({ unit_id: "K1-1003", next_follow_up_at: "2026-07-10T10:00:00Z", overdue_follow_up_count: 0, today_follow_up_count: 0 }),
      row({ unit_id: "K1-1004", next_follow_up_at: null, active_follow_up_count: 0, overdue_follow_up_count: 0, today_follow_up_count: 0 }),
    ];
    const now = new Date("2026-07-06T09:00:00Z");

    expect(filterCollectionRows(rows, { ...baseFilters, followUpBand: "overdue" }, now).map((item) => item.unit_id)).toEqual(["K1-1001"]);
    expect(filterCollectionRows(rows, { ...baseFilters, followUpBand: "today" }, now).map((item) => item.unit_id)).toEqual(["K1-1002"]);
    expect(filterCollectionRows(rows, { ...baseFilters, followUpBand: "next7" }, now).map((item) => item.unit_id)).toEqual(["K1-1002", "K1-1003"]);
    expect(filterCollectionRows(rows, { ...baseFilters, followUpBand: "none" }, now).map((item) => item.unit_id)).toEqual(["K1-1004"]);
  });

  it("filters collection rows by work scope", () => {
    const rows = [
      row({ unit_id: "K1-owned", owner_user_id: "user-1", assigned_user_ids: [] }),
      row({ unit_id: "K1-followup", owner_user_id: "user-2", assigned_user_ids: ["user-1"] }),
      row({ unit_id: "K1-unassigned", owner_user_id: null, assigned_user_ids: [] }),
      row({ unit_id: "K1-other", owner_user_id: "user-2", assigned_user_ids: ["user-3"] }),
    ];

    expect(filterCollectionRows(rows, { ...baseFilters, workScope: "mine" }, new Date(), "user-1").map((item) => item.unit_id)).toEqual(["K1-owned", "K1-followup"]);
    expect(filterCollectionRows(rows, { ...baseFilters, workScope: "unassigned" }, new Date(), "user-1").map((item) => item.unit_id)).toEqual(["K1-unassigned"]);
    expect(filterCollectionRows(rows, { ...baseFilters, workScope: "all" }, new Date(), "user-1").map((item) => item.unit_id)).toEqual(["K1-owned", "K1-followup", "K1-unassigned", "K1-other"]);
  });

  it("filters collection rows by owner and assignee", () => {
    const rows = [
      row({ unit_id: "K1-owned", owner_user_id: "user-1", assigned_user_ids: [] }),
      row({ unit_id: "K1-assigned", owner_user_id: "user-2", assigned_user_ids: ["user-1"] }),
      row({ unit_id: "K1-other", owner_user_id: "user-2", assigned_user_ids: ["user-3"] }),
    ];

    expect(filterCollectionRows(rows, { ...baseFilters, ownerUserId: "user-1" }).map((item) => item.unit_id)).toEqual(["K1-owned"]);
    expect(filterCollectionRows(rows, { ...baseFilters, assigneeUserId: "user-1" }).map((item) => item.unit_id)).toEqual(["K1-assigned"]);
  });

  it("surfaces and filters construction triggers in the shared CRM inbox", () => {
    const rows = [
      row({ unit_id: "K1-pending", construction_trigger_count: 1, construction_trigger_pending_count: 1, construction_trigger_labels: ["Floor slab"] }),
      row({ unit_id: "K1-ack", construction_trigger_count: 1, construction_trigger_acknowledged_count: 1 }),
      row({ unit_id: "K1-dismissed", construction_trigger_count: 1, construction_trigger_dismissed_count: 1 }),
    ];

    expect(filterCollectionRows(rows, { ...baseFilters, constructionTriggerBand: "pending" }).map((item) => item.unit_id)).toEqual(["K1-pending"]);
    expect(filterCollectionRows(rows, { ...baseFilters, constructionTriggerBand: "acknowledged" }).map((item) => item.unit_id)).toEqual(["K1-ack"]);
    expect(filterCollectionRows(rows, { ...baseFilters, search: "floor slab" }).map((item) => item.unit_id)).toEqual(["K1-pending"]);
    expect(filterCollectionRows(rows, { ...baseFilters, workScope: "mine" }, new Date(), "crm-user")).toHaveLength(3);
  });

  it("filters collection rows by attention band", () => {
    const rows = [
      row({ unit_id: "K1-hot", is_hot: true, next_follow_up_at: null }),
      row({ unit_id: "K1-overdue", overdue_follow_up_count: 1, next_follow_up_at: null }),
      row({ unit_id: "K1-today", today_follow_up_count: 1, next_follow_up_at: "2026-07-06T10:00:00Z" }),
      row({ unit_id: "K1-next7", next_follow_up_at: "2026-07-10T10:00:00Z" }),
      row({ unit_id: "K1-no-contact", last_contacted_at: null, interaction_count: 0, next_follow_up_at: null }),
      row({ unit_id: "K1-promise-missed", promised_date: "2026-07-05", financial_pending_amount: 100, next_follow_up_at: null }),
    ];
    const now = new Date("2026-07-06T09:00:00Z");

    expect(filterCollectionRows(rows, { ...baseFilters, attentionBand: "hot" }, now).map((item) => item.unit_id)).toEqual(["K1-hot"]);
    expect(filterCollectionRows(rows, { ...baseFilters, attentionBand: "overdue" }, now).map((item) => item.unit_id)).toEqual(["K1-overdue"]);
    expect(filterCollectionRows(rows, { ...baseFilters, attentionBand: "today" }, now).map((item) => item.unit_id)).toEqual(["K1-today"]);
    expect(filterCollectionRows(rows, { ...baseFilters, attentionBand: "next7" }, now).map((item) => item.unit_id)).toEqual(["K1-today", "K1-next7"]);
    expect(filterCollectionRows(rows, { ...baseFilters, attentionBand: "noContact" }, now).map((item) => item.unit_id)).toEqual(["K1-no-contact"]);
    expect(filterCollectionRows(rows, { ...baseFilters, attentionBand: "promiseMissed" }, now).map((item) => item.unit_id)).toEqual(["K1-promise-missed"]);
  });

  it("marks hot rows from priority, overdue follow-up, or missed promise", () => {
    const now = new Date("2026-07-06T09:00:00Z");

    expect(isCollectionHot(row({ priority: "high" }), now)).toBe(true);
    expect(isCollectionHot(row({ priority: "normal", overdue_follow_up_count: 1 }), now)).toBe(true);
    expect(isCollectionHot(row({ priority: "normal", promised_date: "2026-07-05", financial_pending_amount: 100 }), now)).toBe(true);
    expect(isCollectionHot(row({ priority: "normal", promised_date: "2026-07-05", financial_pending_amount: 0 }), now)).toBe(false);
  });

  it("sorts overdue urgent high-value work before quiet rows", () => {
    const sorted = sortCollectionRows([
      row({ unit_id: "K1-quiet", priority: "normal", financial_pending_amount: 300000, overdue_follow_up_count: 0, last_contacted_at: "2026-07-05T09:00:00Z" }),
      row({ unit_id: "K1-urgent", priority: "urgent", financial_pending_amount: 150000, overdue_follow_up_count: 0, last_contacted_at: "2026-07-05T09:00:00Z" }),
      row({ unit_id: "K1-overdue", priority: "normal", financial_pending_amount: 100000, overdue_follow_up_count: 1, last_contacted_at: "2026-07-05T09:00:00Z" }),
    ]);

    expect(sorted.map((item) => item.unit_id)).toEqual(["K1-overdue", "K1-urgent", "K1-quiet"]);
  });

  it("supports explicit lowest and highest balance sorts", () => {
    const rows = [
      row({ unit_id: "K1-low", ledger_balance_amount: 100 }),
      row({ unit_id: "K1-high", ledger_balance_amount: 500 }),
    ];

    expect(sortCollectionRows(rows, new Date(), "balance_asc").map((item) => item.unit_id)).toEqual(["K1-low", "K1-high"]);
    expect(sortCollectionRows(rows, new Date(), "balance_desc").map((item) => item.unit_id)).toEqual(["K1-high", "K1-low"]);
  });
});
