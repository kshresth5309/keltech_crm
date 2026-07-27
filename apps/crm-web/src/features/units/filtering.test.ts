import { describe, expect, it } from "vitest";
import { filterUnits, fundingDetails, paginateUnits, sortUnits, unitTypeFilterValue } from "./filtering";
import type { UnitRow } from "./types";

const units: UnitRow[] = [
  {
    id: "1",
    unit_id: "K2-1203A",
    tower: "K2",
    floor_raw: "12",
    raw_flat_no: "1203A",
    unit_type_raw: "3 BHK",
    current_status_raw: "Booked (Active)",
    status_bucket: "active",
    funding_raw: "Home Loan",
    funding_bucket: "loan",
    lender_raw: "HDFC Bank",
    loan_branch_raw: "Noida Sector 18",
    customer_name_search: "Sanjay Buyer",
    customer_mobile_search: "9999999999",
    customer_email_search: "sanjay@example.com",
    customer_city_search: "Noida",
    area_bba_sq_ft: 958,
    diff_area_sq_ft: null,
    super_area_sq_ft: null,
    price_psf: null,
    total_due_with_tax: 3280560,
    amount_received_with_tax: 2635330,
    balance_amount: 645230,
    bsp_due_pct: null,
    total_received_pct: 19.67,
    broker_raw: "Internal",
    unit_correction_note: null,
    unit_corrected_at: null,
    source_file: "ledger.xlsm",
    source_sheet: "K2-1203A",
    source_row: 42,
    imported_at: "2026-07-01T00:00:00Z",
    import_batch_id: "batch",
  },
  {
    id: "2",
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
    area_bba_sq_ft: 731,
    diff_area_sq_ft: null,
    super_area_sq_ft: null,
    price_psf: null,
    total_due_with_tax: null,
    amount_received_with_tax: null,
    balance_amount: 0,
    bsp_due_pct: null,
    total_received_pct: null,
    broker_raw: null,
    unit_correction_note: null,
    unit_corrected_at: null,
    source_file: "ledger.xlsm",
    source_sheet: "K5-0202",
    source_row: 18,
    imported_at: "2026-07-01T00:00:00Z",
    import_batch_id: "batch",
  },
];

describe("unit filtering", () => {
  it("filters by search, tower, status, and floor", () => {
    const result = filterUnits(units, {
      search: "1203",
      tower: "K2",
      status: "active",
      floor: "12",
      funding: "all",
      fundingDetail: "all",
      unitType: "all",
      balanceBand: "all",
    });

    expect(result.map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
  });

  it("matches title-cased status filter values", () => {
    const result = filterUnits([{ ...units[0], status_bucket: "Active" }], {
      search: "",
      tower: "all",
      status: "Active",
      floor: "all",
      funding: "all",
      fundingDetail: "all",
      unitType: "all",
      balanceBand: "all",
    });

    expect(result.map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
  });

  it("searches customer name and phone while filtering funding type and lender detail", () => {
    const base = {
      search: "",
      tower: "all",
      status: "all",
      floor: "all",
      funding: "all",
      fundingDetail: "all",
      unitType: "all",
      balanceBand: "all" as const,
    };

    expect(filterUnits(units, { ...base, search: "Sanjay" }).map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
    expect(filterUnits(units, { ...base, search: "999999" }).map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
    expect(filterUnits(units, { ...base, funding: "loan", fundingDetail: "HDFC Bank - Noida Sector 18" }).map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
  });

  it("combines lender and branch into one precise filter option", () => {
    expect(fundingDetails(units[0])).toEqual(["HDFC Bank - Noida Sector 18"]);
    expect(fundingDetails({ funding_raw: "Self Funding", lender_raw: null, loan_branch_raw: null })).toEqual([]);
  });

  it("canonicalizes workbook unit types and retains source blanks", () => {
    expect(unitTypeFilterValue("3BHK - Type 2")).toBe("3 BHK - Type 2");
    expect(unitTypeFilterValue("3 BHK+ Servent")).toBe("3 BHK + Servant");
    expect(unitTypeFilterValue(null)).toBe("Not specified");
  });

  it("sorts by balance, status, and customer", () => {
    expect(sortUnits(units, "balance_desc").map((unit) => unit.unit_id)).toEqual(["K2-1203A", "K5-0202"]);
    expect(sortUnits(units, "balance_asc").map((unit) => unit.unit_id)).toEqual(["K5-0202", "K2-1203A"]);
    expect(sortUnits(units, "customer_asc").map((unit) => unit.unit_id)).toEqual(["K5-0202", "K2-1203A"]);
  });

  it("paginates without changing row order", () => {
    expect(paginateUnits(units, 1, 1).map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
    expect(paginateUnits(units, 2, 1).map((unit) => unit.unit_id)).toEqual(["K5-0202"]);
  });

  it("returns every row when page size is all", () => {
    expect(paginateUnits(units, 1, "all").map((unit) => unit.unit_id)).toEqual([
      "K2-1203A",
      "K5-0202",
    ]);
    expect(paginateUnits(units, 3, "all").map((unit) => unit.unit_id)).toEqual([
      "K2-1203A",
      "K5-0202",
    ]);
  });
});
