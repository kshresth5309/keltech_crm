import type { PageSize } from "../units/filtering";
import { normalizePaymentPlan } from "../units/ledger";
import type { LedgerFilters, LedgerRow, LedgerSort, LedgerTab, LedgerUnitSummary } from "./types";

type FilterableLedgerRow = {
  tower: string;
  status_bucket: string | null;
  funding_bucket: string | null;
  funding_raw: string | null;
  balance_amount: number | null;
  lender_raw?: string | null;
  loan_branch_raw?: string | null;
  customer_name_search?: string | null;
};

export function filterLedgerSummaries<T extends LedgerUnitSummary>(
  rows: readonly T[],
  filters: LedgerFilters,
) {
  return rows.filter((row) => matchesCommonFilters(row, filters) && matchesSummarySearch(row, filters.search));
}

export function filterLedgerRows<T extends LedgerRow>(rows: readonly T[], filters: LedgerFilters) {
  return rows.filter((row) => matchesCommonFilters(row, filters) && matchesRowSearch(row, filters.search));
}

export function sortLedgerRows<T extends FilterableLedgerRow & { unit_id: string }>(rows: readonly T[], sort: LedgerSort) {
  return [...rows].sort((left, right) => {
    if (sort === "balance_desc") return compareNullableNumber(left.balance_amount, right.balance_amount, "desc") || compareText(left.unit_id, right.unit_id);
    if (sort === "balance_asc") return compareNullableNumber(left.balance_amount, right.balance_amount, "asc") || compareText(left.unit_id, right.unit_id);
    if (sort === "status_asc") return compareText(left.status_bucket, right.status_bucket) || compareText(left.unit_id, right.unit_id);
    if (sort === "funding_asc") return compareText(left.funding_bucket ?? left.funding_raw, right.funding_bucket ?? right.funding_raw) || compareText(left.unit_id, right.unit_id);
    if (sort === "customer_asc") return compareText(left.customer_name_search, right.customer_name_search) || compareText(left.unit_id, right.unit_id);
    return compareText(left.unit_id, right.unit_id);
  });
}

export function paginateLedgerRows<T>(rows: readonly T[], page: number, pageSize: PageSize) {
  if (pageSize === "all") return [...rows];
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}

export function ledgerTabLabel(tab: LedgerTab) {
  if (tab === "paymentPlan") return "Payment Plan";
  return tab.charAt(0).toUpperCase() + tab.slice(1);
}

function matchesCommonFilters(row: FilterableLedgerRow, filters: LedgerFilters) {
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
  if (!matchesBalanceBand(row.balance_amount, filters.balanceBand)) return false;
  return true;
}

function matchesSummarySearch(row: LedgerUnitSummary, searchValue: string) {
  const search = searchValue.trim().toLowerCase();
  if (!search) return true;

  return [
    row.unit_id,
    row.tower,
    row.floor_raw,
    row.unit_type_raw,
    row.current_status_raw,
    row.status_bucket,
    row.funding_raw,
    row.funding_bucket,
    row.lender_raw,
    row.loan_branch_raw,
    row.customer_name_search,
    row.customer_mobile_search,
    row.customer_email_search,
    row.customer_city_search,
    row.source_file,
    row.source_sheet,
  ].some((value) => includesSearch(value, search));
}

function matchesRowSearch(row: LedgerRow, searchValue: string) {
  const search = searchValue.trim().toLowerCase();
  if (!search) return true;

  const commonValues: unknown[] = [
    row.unit_id,
    row.tower,
    row.floor_raw,
    row.current_status_raw,
    row.status_bucket,
    row.funding_raw,
    row.funding_bucket,
    row.lender_raw,
    row.loan_branch_raw,
    row.customer_name_search,
    row.customer_mobile_search,
    row.customer_email_search,
    row.customer_city_search,
    "source_kind" in row ? row.source_kind : null,
    row.source_file,
    row.source_sheet,
    JSON.stringify(row.raw_values ?? {}),
  ];

  if ("section_raw" in row) commonValues.push(row.section_raw, row.demand_date);
  if ("receipt_no_raw" in row) {
    commonValues.push(
      row.receipt_no_raw,
      row.receipt_date,
      row.mode_of_payment_raw,
      row.total_received_amount,
      row.receipt_note,
    );
  }
  if ("milestone_raw" in row) {
    const normalized = normalizePaymentPlan(row);
    commonValues.push(
      row.milestone_raw,
      row.milestone_bucket,
      row.due_date,
      row.basis_raw,
      row.base_amount,
      row.service_tax_amount,
      row.gst_percent,
      row.gst_amount,
      row.total_amount,
      normalized.originalMilestone,
      normalized.normalizedBucket,
      normalized.constructionStage,
      normalized.basis,
      normalized.confidence,
      normalized.reviewReason,
    );
  }

  return commonValues.some((value) => includesSearch(value, search));
}

function matchesBalanceBand(balance: number | null, band: LedgerFilters["balanceBand"]) {
  if (band === "all") return true;
  if (band === "positive") return Number(balance ?? 0) > 0;
  if (band === "negative") return Number(balance ?? 0) < 0;
  return balance === null || Number(balance) === 0;
}

function normalize(value: string | null | undefined) {
  return value?.trim().toLowerCase().replace(/\s+/g, "_") ?? "";
}

function includesSearch(value: unknown, search: string) {
  return String(value ?? "").toLowerCase().includes(search);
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
