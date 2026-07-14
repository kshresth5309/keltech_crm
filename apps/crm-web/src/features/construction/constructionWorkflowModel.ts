import type {
  ConstructionFilters,
  ConstructionProgressDraft,
  ConstructionSelection,
  ConstructionWorkspaceRow,
} from "./types";

export function nextConstructionSelection(
  current: ConstructionSelection,
  change: Partial<Pick<ConstructionSelection, "milestoneId" | "tower" | "floor">>,
): ConstructionSelection {
  if (change.milestoneId !== undefined && change.milestoneId !== current.milestoneId) {
    return { milestoneId: change.milestoneId, tower: "", floor: "", unitIds: [] };
  }
  if (change.tower !== undefined && change.tower !== current.tower) {
    return { milestoneId: current.milestoneId, tower: change.tower, floor: "", unitIds: [] };
  }
  if (change.floor !== undefined && change.floor !== current.floor) {
    return { milestoneId: current.milestoneId, tower: current.tower, floor: change.floor, unitIds: [] };
  }
  return { ...current, ...change };
}

export function filterConstructionRows(rows: ConstructionWorkspaceRow[], filters: ConstructionFilters) {
  const search = filters.search.trim().toLowerCase();
  return rows.filter((row) => {
    if (filters.tower && row.tower !== filters.tower) return false;
    if (filters.floor === "__missing__" && row.floor_raw?.trim()) return false;
    if (filters.floor && filters.floor !== "__missing__" && row.floor_raw !== filters.floor) return false;
    if (filters.status !== "all" && row.progress_status !== filters.status) return false;
    return !search || row.unit_id.toLowerCase().includes(search);
  });
}

export function selectAllVisibleUnits(_current: string[], visibleRows: ConstructionWorkspaceRow[]) {
  return Array.from(new Set(visibleRows.map((row) => row.unit_id))).sort(naturalCompare);
}

export function buildProgressPayload(draft: ConstructionProgressDraft) {
  return {
    action: draft.action,
    milestone_id: draft.milestoneId,
    tower: draft.tower,
    floor_raw: draft.floor || null,
    unit_ids: Array.from(new Set(draft.unitIds)),
    note: draft.note.trim() || null,
    reason: draft.reason.trim() || null,
    effective_at: draft.effectiveAt,
  };
}

export function naturalCompare(left: string, right: string) {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

export function floorOptions(rows: ConstructionWorkspaceRow[], tower: string) {
  const floors = new Set(rows.filter((row) => !tower || row.tower === tower).map((row) => row.floor_raw?.trim() || "__missing__"));
  return Array.from(floors).sort((left, right) => {
    if (left === "__missing__") return 1;
    if (right === "__missing__") return -1;
    return naturalCompare(left, right);
  });
}
