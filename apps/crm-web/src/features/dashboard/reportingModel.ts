import type {
  AggregateRow,
  ConstructionReportRow,
  DashboardFilters,
  IssuedDemandReportRow,
  ReceiptReportRow,
  ReportingUnitRow,
  StaffOption,
  StaffWorkloadRow,
} from "./types";

export const EMPTY_FILTERS: DashboardFilters = { dateFrom: "", dateTo: "", tower: "", status: "", milestone: "", staffId: "" };

export function numberValue(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function inDateRange(value: string | null, filters: DashboardFilters) {
  if (!value) return !filters.dateFrom && !filters.dateTo;
  const day = value.slice(0, 10);
  return (!filters.dateFrom || day >= filters.dateFrom) && (!filters.dateTo || day <= filters.dateTo);
}

function common(row: { tower?: string | null; status_bucket?: string | null }, filters: DashboardFilters) {
  return (!filters.tower || row.tower === filters.tower) && (!filters.status || row.status_bucket === filters.status);
}

export function filterReportingData(
  units: ReportingUnitRow[], demands: IssuedDemandReportRow[], receipts: ReceiptReportRow[], construction: ConstructionReportRow[], filters: DashboardFilters,
) {
  const filteredUnits = units.filter((row) => {
    const staffIds = [row.owner_user_id, ...(row.assigned_user_ids ?? [])];
    const referenceDate = row.latest_demand_date ?? row.booking_date;
    return common(row, filters) && (!filters.staffId || staffIds.includes(filters.staffId)) && inDateRange(referenceDate, filters);
  });
  const filteredDemands = demands.filter((row) => common(row, filters) && (!filters.milestone || row.milestone_id === filters.milestone) && inDateRange(row.issued_at, filters));
  const filteredReceipts = receipts.filter((row) => common(row, filters) && inDateRange(row.receipt_date, filters));
  const filteredConstruction = construction.filter((row) => (!filters.tower || row.tower === filters.tower) && (!filters.milestone || row.milestone_id === filters.milestone));
  return { units: filteredUnits, demands: filteredDemands, receipts: filteredReceipts, construction: filteredConstruction };
}

export function aggregate<T>(rows: T[], key: (row: T) => string, amount: (row: T) => number): AggregateRow[] {
  const map = new Map<string, AggregateRow>();
  rows.forEach((row) => {
    const group = key(row) || "Unspecified";
    const current = map.get(group) ?? { key: group, amount: 0, count: 0 };
    current.amount += amount(row);
    current.count += 1;
    map.set(group, current);
  });
  return [...map.values()].sort((a, b) => b.amount - a.amount || b.count - a.count || a.key.localeCompare(b.key));
}

export function buildStaffOptions(units: ReportingUnitRow[]): StaffOption[] {
  const names = new Map<string, string>();
  units.forEach((row) => (row.assigned_user_ids ?? []).forEach((id, index) => names.set(id, row.assigned_user_names?.[index] || id)));
  units.forEach((row) => { if (row.owner_user_id && !names.has(row.owner_user_id)) names.set(row.owner_user_id, row.owner_user_id); });
  return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function buildStaffWorkload(units: ReportingUnitRow[], options: StaffOption[], today: string): StaffWorkloadRow[] {
  return options.map((staff) => {
    const rows = units.filter((row) => row.owner_user_id === staff.id || (row.assigned_user_ids ?? []).includes(staff.id));
    return {
      key: staff.name, count: rows.length, amount: rows.reduce((sum, row) => sum + numberValue(row.pending_amount), 0),
      hot: rows.filter((row) => row.is_hot).length,
      overdueFollowUps: rows.reduce((sum, row) => sum + row.overdue_follow_up_count, 0),
      promises: rows.filter((row) => row.promised_date && row.promised_date >= today && numberValue(row.pending_amount) > 0).length,
      missedPromises: rows.filter((row) => row.promised_date && row.promised_date < today && numberValue(row.pending_amount) > 0).length,
    };
  }).filter((row) => row.count > 0).sort((a, b) => b.overdueFollowUps - a.overdueFollowUps || b.amount - a.amount);
}

export function attentionUnits(rows: ReportingUnitRow[]) {
  return rows.filter((row) => row.attention_reasons.length > 0).sort((a, b) => b.attention_reasons.length - a.attention_reasons.length || numberValue(b.pending_amount) - numberValue(a.pending_amount));
}
