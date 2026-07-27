import type { PageSize } from "../units/filtering";
import type { CollectionFilters, CollectionPriority, CollectionSort, CollectionWorklistRow, FollowUpBand } from "./types";

export function filterCollectionRows(
  rows: readonly CollectionWorklistRow[],
  filters: CollectionFilters,
  now = new Date(),
  currentUserId?: string | null,
) {
  return rows.filter((row) => {
    if (!matchesWorkScope(row, filters.workScope, currentUserId)) return false;
    if (filters.tower !== "all" && row.tower !== filters.tower) return false;
    if (filters.status !== "all" && normalize(row.status_bucket) !== normalize(filters.status)) return false;
    if (
      filters.funding !== "all" &&
      normalize(row.funding_bucket ?? row.funding_raw) !== normalize(filters.funding)
    ) {
      return false;
    }
    if (
      filters.fundingDetail !== "all" &&
      ![row.lender_raw, row.loan_branch_raw, row.funding_raw].some(
        (value) => normalize(value) === normalize(filters.fundingDetail),
      )
    ) return false;
    if (filters.collectionStatus !== "all" && row.collection_status !== filters.collectionStatus) return false;
    if (filters.priority !== "all" && row.priority !== filters.priority) return false;
    if (filters.ownerUserId !== "all" && row.owner_user_id !== filters.ownerUserId) return false;
    if (filters.assigneeUserId !== "all" && !row.assigned_user_ids.includes(filters.assigneeUserId)) return false;
    if (!matchesConstructionTriggerBand(row, filters.constructionTriggerBand)) return false;
    if (!matchesPendingBand(row, filters.pendingBand)) return false;
    if (!matchesAttentionBand(row, filters.attentionBand, now)) return false;
    if (!matchesFollowUpBand(row, filters.followUpBand, now)) return false;
    return matchesSearch(row, filters.search);
  });
}

export function sortCollectionRows(rows: readonly CollectionWorklistRow[], now = new Date(), sort: CollectionSort = "smart") {
  return [...rows].sort((left, right) => {
    if (sort === "pending_desc") return collectionPendingAmount(right) - collectionPendingAmount(left) || compareText(left.unit_id, right.unit_id);
    if (sort === "pending_asc") return collectionPendingAmount(left) - collectionPendingAmount(right) || compareText(left.unit_id, right.unit_id);
    if (sort === "balance_desc") return compareNullableNumber(left.ledger_balance_amount, right.ledger_balance_amount, "desc") || compareText(left.unit_id, right.unit_id);
    if (sort === "balance_asc") return compareNullableNumber(left.ledger_balance_amount, right.ledger_balance_amount, "asc") || compareText(left.unit_id, right.unit_id);
    if (sort === "status_asc") return compareText(left.status_bucket ?? left.current_status_raw, right.status_bucket ?? right.current_status_raw) || compareText(left.unit_id, right.unit_id);
    if (sort === "customer_asc") return compareText(left.customer_display_name ?? left.customer_name_masked, right.customer_display_name ?? right.customer_name_masked) || compareText(left.unit_id, right.unit_id);
    if (sort === "unit_asc") return compareText(left.unit_id, right.unit_id);
    const triggerDelta = Number(right.construction_trigger_pending_count > 0) - Number(left.construction_trigger_pending_count > 0);
    if (triggerDelta) return triggerDelta;

    const overdueDelta = Number(right.overdue_follow_up_count > 0) - Number(left.overdue_follow_up_count > 0);
    if (overdueDelta) return overdueDelta;

    const priorityDelta = priorityWeight(right.priority) - priorityWeight(left.priority);
    if (priorityDelta) return priorityDelta;

    const pendingDelta = collectionPendingAmount(right) - collectionPendingAmount(left);
    if (pendingDelta) return pendingDelta;

    const leftContact = left.last_contacted_at ? new Date(left.last_contacted_at).getTime() : 0;
    const rightContact = right.last_contacted_at ? new Date(right.last_contacted_at).getTime() : 0;
    if (leftContact !== rightContact) return leftContact - rightContact;

    const leftFollowUp = left.next_follow_up_at ? new Date(left.next_follow_up_at).getTime() : Number.MAX_SAFE_INTEGER;
    const rightFollowUp = right.next_follow_up_at ? new Date(right.next_follow_up_at).getTime() : Number.MAX_SAFE_INTEGER;
    if (leftFollowUp !== rightFollowUp) return leftFollowUp - rightFollowUp;

    if (isCollectionHot(right, now) !== isCollectionHot(left, now)) {
      return Number(isCollectionHot(right, now)) - Number(isCollectionHot(left, now));
    }

    return left.unit_id.localeCompare(right.unit_id, undefined, { numeric: true });
  });
}

export function collectionPendingAmount(row: CollectionWorklistRow) {
  const pending = numericValue(row.financial_pending_amount);
  const demand = numericValue(row.demand_total) ?? 0;
  const receipts = numericValue(row.receipt_credit_total) ?? 0;
  const balance = Math.max(numericValue(row.ledger_balance_amount) ?? 0, 0);
  const hasUsableLedgerSignal = demand > 0 && receipts <= demand;

  if (pending !== null && (pending > 0 || hasUsableLedgerSignal)) return Math.max(pending, 0);
  return balance;
}

export function isCollectionHot(row: CollectionWorklistRow, now = new Date()) {
  if (row.priority === "urgent" || row.priority === "high") return true;
  if (row.overdue_follow_up_count > 0) return true;
  if (!row.promised_date || collectionPendingAmount(row) <= 0) return false;
  const promiseTime = new Date(`${row.promised_date}T00:00:00`).getTime();
  const todayTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Number.isFinite(promiseTime) && promiseTime < todayTime;
}

export function matchesFollowUpBand(row: CollectionWorklistRow, band: FollowUpBand, now = new Date()) {
  if (band === "all") return true;
  if (band === "overdue") return row.overdue_follow_up_count > 0;
  if (band === "today") return row.today_follow_up_count > 0;
  if (band === "none") return row.active_follow_up_count === 0 || !row.next_follow_up_at;

  const dueAt = row.next_follow_up_at ? new Date(row.next_follow_up_at) : null;
  if (!dueAt || Number.isNaN(dueAt.getTime())) return false;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  end.setHours(23, 59, 59, 999);
  return dueAt >= start && dueAt <= end;
}

export function paginateCollectionRows<T>(rows: readonly T[], page: number, pageSize: PageSize) {
  if (pageSize === "all") return [...rows];
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}

function matchesPendingBand(row: CollectionWorklistRow, band: CollectionFilters["pendingBand"]) {
  if (band === "all") return true;
  if (band === "positive") return collectionPendingAmount(row) > 0;
  if (band === "cleared") return collectionPendingAmount(row) === 0;
  return Boolean(row.collection_case_id) && collectionPendingAmount(row) === 0;
}

function matchesAttentionBand(row: CollectionWorklistRow, band: CollectionFilters["attentionBand"], now = new Date()) {
  if (band === "all") return true;
  if (band === "hot") return row.is_hot;
  if (band === "overdue") return row.overdue_follow_up_count > 0;
  if (band === "today") return row.today_follow_up_count > 0;
  if (band === "next7") return matchesFollowUpBand(row, "next7", now);
  if (band === "noContact") return !row.last_contacted_at && row.interaction_count === 0;
  return isPromiseMissed(row, now);
}

function matchesWorkScope(row: CollectionWorklistRow, scope: CollectionFilters["workScope"], currentUserId?: string | null) {
  if (scope === "all") return true;
  if (scope === "unassigned") return !row.owner_user_id && row.assigned_user_ids.length === 0;
  if (!currentUserId) return false;
  return row.construction_trigger_count > 0 || row.owner_user_id === currentUserId || row.assigned_user_ids.includes(currentUserId);
}

function matchesConstructionTriggerBand(row: CollectionWorklistRow, band: CollectionFilters["constructionTriggerBand"]) {
  if (band === "all") return true;
  if (band === "pending") return row.construction_trigger_pending_count > 0;
  if (band === "acknowledged") return row.construction_trigger_acknowledged_count > 0;
  return row.construction_trigger_dismissed_count > 0;
}

function isPromiseMissed(row: CollectionWorklistRow, now = new Date()) {
  if (!row.promised_date || collectionPendingAmount(row) <= 0) return false;
  const promiseTime = new Date(`${row.promised_date}T00:00:00`).getTime();
  const todayTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Number.isFinite(promiseTime) && promiseTime < todayTime;
}

function matchesSearch(row: CollectionWorklistRow, searchValue: string) {
  const search = searchValue.trim().toLowerCase();
  if (!search) return true;

  return [
    row.unit_id,
    row.tower,
    row.floor_raw,
    row.customer_name_masked,
    row.customer_display_name,
    row.customer_mobile_raw,
    row.customer_email_raw,
    row.customer_city,
    row.current_status_raw,
    row.status_bucket,
    row.funding_raw,
    row.funding_bucket,
    row.lender_raw,
    row.loan_branch_raw,
    row.collection_status,
    row.collection_stage,
    row.priority,
    row.hot_reason,
    row.progress_note,
    collectionRemarksSearchText(row),
    row.latest_interaction_outcome,
    row.assigned_user_names.join(" "),
    row.construction_trigger_labels.join(" "),
    row.source_file,
    row.source_sheet,
  ].some((value) => includesSearch(value, search));
}

function priorityWeight(priority: CollectionPriority | null) {
  if (priority === "urgent") return 4;
  if (priority === "high") return 3;
  if (priority === "normal") return 2;
  if (priority === "low") return 1;
  return 0;
}

function normalize(value: string | null | undefined) {
  return value?.trim().toLowerCase().replace(/\s+/g, "_") ?? "";
}

function includesSearch(value: unknown, search: string) {
  return String(value ?? "").toLowerCase().includes(search);
}

function collectionRemarksSearchText(row: CollectionWorklistRow) {
  const remarks = Array.isArray(row.office_remarks) ? row.office_remarks : [];
  return remarks.map((remark) => `${remark.remark_text} ${remark.remark_source}`).join(" ");
}

function numericValue(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function compareNullableNumber(left: number | null, right: number | null, direction: "asc" | "desc") {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return direction === "asc" ? left - right : right - left;
}

function compareText(left: string | null | undefined, right: string | null | undefined) {
  const leftValue = (left ?? "").trim();
  const rightValue = (right ?? "").trim();
  if (!leftValue && rightValue) return 1;
  if (leftValue && !rightValue) return -1;
  return leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: "base" });
}
