import { describe, expect, it } from "vitest";
import { filterUnits, paginateUnits } from "./filtering";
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
    });

    expect(result.map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
  });

  it("matches title-cased status filter values", () => {
    const result = filterUnits([{ ...units[0], status_bucket: "Active" }], {
      search: "",
      tower: "all",
      status: "Active",
      floor: "all",
    });

    expect(result.map((unit) => unit.unit_id)).toEqual(["K2-1203A"]);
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
