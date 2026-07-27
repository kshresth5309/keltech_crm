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

export function buildReceiptTrend(rows: ReceiptReportRow[], monthCount: number, now = new Date()) {
  const months = Array.from({ length: monthCount }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (monthCount - index - 1), 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { key, label: date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), amount: 0, count: 0 };
  });
  const byMonth = new Map(months.map((month) => [month.key, month]));
  rows.forEach((row) => {
    const key = row.receipt_month?.slice(0, 7) ?? row.receipt_date?.slice(0, 7);
    const month = key ? byMonth.get(key) : undefined;
    if (month) {
      month.amount += numberValue(row.received_amount);
      month.count += 1;
    }
  });
  return months;
}

export function buildTowerRisk(rows: ReportingUnitRow[], today: string) {
  const map = new Map<string, { tower: string; amount: number; units: number; overdue: number; missedPromises: number; hot: number }>();
  rows.forEach((row) => {
    const tower = row.tower || "Unassigned";
    const current = map.get(tower) ?? { tower, amount: 0, units: 0, overdue: 0, missedPromises: 0, hot: 0 };
    const pending = numberValue(row.pending_amount);
    if (pending <= 0) return;
    current.amount += pending;
    current.units += 1;
    current.overdue += row.overdue_follow_up_count;
    if (row.promised_date && row.promised_date < today && pending > 0) current.missedPromises += 1;
    if (row.is_hot) current.hot += 1;
    map.set(tower, current);
  });
  return [...map.values()].filter((row) => row.amount > 0 || row.overdue > 0 || row.hot > 0)
    .sort((left, right) => right.amount - left.amount || right.overdue - left.overdue);
}

export function buildConstructionHeatmap(rows: ConstructionReportRow[]) {
  const milestoneMap = new Map<string, { id: string; label: string; order: number }>();
  rows.forEach((row) => milestoneMap.set(row.milestone_id, { id: row.milestone_id, label: row.milestone_label, order: row.display_order }));
  const milestones = [...milestoneMap.values()].sort((left, right) => left.order - right.order);
  const towers = [...new Set(rows.map((row) => row.tower || "Unassigned"))].sort();
  return {
    milestones,
    rows: towers.map((tower) => ({
      tower,
      cells: milestones.map((milestone) => {
        const matches = rows.filter((row) => (row.tower || "Unassigned") === tower && row.milestone_id === milestone.id);
        const eligible = matches.reduce((sum, row) => sum + row.eligible_unit_count, 0);
        const completed = matches.reduce((sum, row) => sum + row.completed_unit_count, 0);
        return { milestoneId: milestone.id, eligible, completed, percent: eligible ? Math.round(1000 * completed / eligible) / 10 : null };
      }),
    })),
  };
}

export function buildManagementExceptions(units: ReportingUnitRow[], demands: IssuedDemandReportRow[], today: string) {
  const demandStage = new Map<string, IssuedDemandReportRow["demand_stage"]>();
  const stageRank = { current: 0, overdue: 1, reminder_due: 2, final_escalation: 3 } as const;
  demands.forEach((row) => {
    const current = demandStage.get(row.unit_id);
    if (!current || stageRank[row.demand_stage] > stageRank[current]) demandStage.set(row.unit_id, row.demand_stage);
  });
  return units.map((row) => {
    const stage = demandStage.get(row.unit_id);
    const pending = numberValue(row.pending_amount);
    const missedPromise = Boolean(row.promised_date && row.promised_date < today && pending > 0);
    let score = Math.min(pending / 100000, 50);
    if (stage === "final_escalation") score += 1000;
    else if (stage === "reminder_due") score += 700;
    else if (stage === "overdue") score += 500;
    if (missedPromise) score += 400;
    if (row.overdue_follow_up_count > 0) score += 250 + row.overdue_follow_up_count;
    if ((row.age_days ?? 0) > 90) score += 180;
    if (row.is_hot) score += 120;
    if (row.open_issue_count > 0) score += 60;
    const reason = stage === "final_escalation" ? "Final escalation"
      : stage === "reminder_due" ? "Reminder due"
        : stage === "overdue" ? "Overdue demand"
          : missedPromise ? "Missed promise"
            : row.overdue_follow_up_count > 0 ? "Overdue follow-up"
              : (row.age_days ?? 0) > 90 ? "91+ day balance"
                : row.is_hot ? "Hot collection" : row.open_issue_count > 0 ? "Data issue" : null;
    return { ...row, demandStage: stage, score, reason };
  }).filter((row) => row.reason).sort((left, right) => right.score - left.score || numberValue(right.pending_amount) - numberValue(left.pending_amount));
}
