import type { UnitFilters, UnitRow } from "./types";

export function filterUnits(units: UnitRow[], filters: UnitFilters) {
  const search = filters.search.trim().toLowerCase();
  const status = normalized(filters.status);

  return units.filter((unit) => {
    if (filters.tower !== "all" && unit.tower !== filters.tower) return false;
    if (filters.status !== "all" && normalized(unit.status_bucket) !== status) {
      return false;
    }
    if (filters.floor !== "all" && (unit.floor_raw ?? "") !== filters.floor) return false;
    if (!search) return true;

    return [
      unit.unit_id,
      unit.tower,
      unit.floor_raw,
      unit.unit_type_raw,
      unit.current_status_raw,
      unit.status_bucket,
      unit.funding_raw,
      unit.broker_raw,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(search));
  });
}

export type PageSize = number | "all";

export function paginateUnits(units: UnitRow[], page: number, pageSize: PageSize) {
  if (pageSize === "all") return units;

  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return units.slice(start, start + pageSize);
}

export function uniqueSorted(values: Array<string | number | null | undefined>) {
  return Array.from(new Set(values.filter((value): value is string | number => value !== null && value !== undefined)))
    .map(String)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function normalized(value: string | null | undefined) {
  return value?.trim().toLowerCase().replace(/\s+/g, "_") ?? "";
}
