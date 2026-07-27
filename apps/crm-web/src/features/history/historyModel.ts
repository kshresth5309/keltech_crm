import type { HistoryRow } from "./types";

export type FieldComparison = {
  field: string;
  before: unknown;
  after: unknown;
  changed: boolean;
};

export function compareHistoryFields(row: HistoryRow): FieldComparison[] {
  const fields = new Set([
    ...row.changed_fields,
    ...Object.keys(row.before_values ?? {}),
    ...Object.keys(row.after_values ?? {}),
  ]);

  return [...fields].sort().map((field) => {
    const before = row.before_values?.[field];
    const after = row.after_values?.[field];
    return { field, before, after, changed: stableValue(before) !== stableValue(after) };
  });
}

export function formatHistoryValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

export function humanizeHistoryToken(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function stableValue(value: unknown) {
  if (value === undefined) return "__undefined__";
  return JSON.stringify(value, Object.keys(value && typeof value === "object" && !Array.isArray(value) ? value : {}).sort());
}
