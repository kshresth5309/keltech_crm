import { describe, expect, it } from "vitest";
import { compareHistoryFields, formatHistoryValue, humanizeHistoryToken } from "./historyModel";
import type { HistoryRow } from "./types";

const row: HistoryRow = {
  history_id: "source:1", source_id: "1", unit_id: "K1-101", module: "collection",
  entity_type: "collection_case", entity_id: "case-1", action: "update",
  occurred_at: "2026-07-26T10:00:00Z", actor_user_id: "user-1", actor_label: "User",
  source_kind: "operational_edit", source_label: "Operational edit", source_table: "collection_case_versions",
  summary: "Updated", before_values: { priority: "normal", note: null },
  after_values: { priority: "high", note: null }, changed_fields: ["priority"],
  related_path: "/collections?unit=K1-101", related_label: "Collection",
};

describe("history comparison model", () => {
  it("marks only values that actually changed", () => {
    expect(compareHistoryFields(row)).toEqual([
      { field: "note", before: null, after: null, changed: false },
      { field: "priority", before: "normal", after: "high", changed: true },
    ]);
  });

  it("formats tokens and structured values", () => {
    expect(humanizeHistoryToken("generated_document")).toBe("Generated Document");
    expect(formatHistoryValue({ safe: true })).toContain('"safe": true');
    expect(formatHistoryValue(null)).toBe("—");
  });
});
