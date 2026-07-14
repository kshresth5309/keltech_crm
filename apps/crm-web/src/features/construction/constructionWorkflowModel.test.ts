import { describe, expect, it } from "vitest";
import {
  buildProgressPayload,
  filterConstructionRows,
  nextConstructionSelection,
  selectAllVisibleUnits,
} from "./constructionWorkflowModel";
import type { ConstructionWorkspaceRow } from "./types";

const rows: ConstructionWorkspaceRow[] = [
  row({ unit_id: "K1-1401", tower: "K1", floor_raw: "14", progress_status: "not_started" }),
  row({ unit_id: "K1-1402", tower: "K1", floor_raw: "14", progress_status: "completed" }),
  row({ unit_id: "K1-1501", tower: "K1", floor_raw: "15", progress_status: "reopened" }),
  row({ unit_id: "K2-101", tower: "K2", floor_raw: null, progress_status: "not_started" }),
];

describe("construction workflow model", () => {
  it("clears downstream values when an upstream selection changes", () => {
    const initial = { milestoneId: "m1", tower: "K1", floor: "14", unitIds: ["K1-1401"] };
    expect(nextConstructionSelection(initial, { milestoneId: "m2" })).toEqual({
      milestoneId: "m2",
      tower: "",
      floor: "",
      unitIds: [],
    });
    expect(nextConstructionSelection(initial, { tower: "K2" })).toEqual({
      milestoneId: "m1",
      tower: "K2",
      floor: "",
      unitIds: [],
    });
    expect(nextConstructionSelection(initial, { floor: "15" })).toEqual({
      milestoneId: "m1",
      tower: "K1",
      floor: "15",
      unitIds: [],
    });
  });

  it("filters by tower, raw floor bucket, status, and search", () => {
    expect(filterConstructionRows(rows, { tower: "K1", floor: "14", status: "all", search: "" })).toHaveLength(2);
    expect(filterConstructionRows(rows, { tower: "K1", floor: "", status: "reopened", search: "" }).map((item) => item.unit_id)).toEqual(["K1-1501"]);
    expect(filterConstructionRows(rows, { tower: "K2", floor: "__missing__", status: "all", search: "101" }).map((item) => item.unit_id)).toEqual(["K2-101"]);
  });

  it("selects only visible units and creates a duplicate-free payload", () => {
    const visible = filterConstructionRows(rows, { tower: "K1", floor: "14", status: "all", search: "" });
    expect(selectAllVisibleUnits(["K1-1501"], visible)).toEqual(["K1-1401", "K1-1402"]);
    expect(buildProgressPayload({
      action: "complete",
      milestoneId: "m1",
      tower: "K1",
      floor: "14",
      unitIds: ["K1-1401", "K1-1401", "K1-1402"],
      note: "Floor inspection complete",
      reason: "",
      effectiveAt: "2026-07-13T10:00:00.000Z",
    })).toEqual({
      action: "complete",
      milestone_id: "m1",
      tower: "K1",
      floor_raw: "14",
      unit_ids: ["K1-1401", "K1-1402"],
      note: "Floor inspection complete",
      reason: null,
      effective_at: "2026-07-13T10:00:00.000Z",
    });
  });
});

function row(overrides: Partial<ConstructionWorkspaceRow>): ConstructionWorkspaceRow {
  return {
    milestone_id: "m1",
    milestone_version_id: "mv1",
    milestone_code: "internal_painting",
    milestone_label: "Internal Painting Done",
    display_order: 40,
    collection_relevant: false,
    unit_id: "K1-1401",
    tower: "K1",
    floor_raw: "14",
    unit_status_raw: "Active",
    progress_id: null,
    progress_version_id: null,
    progress_version_no: null,
    progress_status: "not_started",
    effective_at: null,
    progress_note: null,
    correction_reason: null,
    actor_user_id: null,
    actor_display_name: null,
    batch_id: null,
    payment_link_status: "no_link",
    approved_payment_link_count: 0,
    suggested_payment_link_count: 0,
    collection_trigger_count: 0,
    ...overrides,
  };
}
