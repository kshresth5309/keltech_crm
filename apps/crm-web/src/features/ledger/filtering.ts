import type { PageSize } from "../units/filtering";
import { normalizePaymentPlan } from "../units/ledger";
import type { LedgerFilters, LedgerRow, LedgerTab, LedgerUnitSummary } from "./types";

type FilterableLedgerRow = {
  tower: string;
  status_bucket: string | null;
  funding_bucket: string | null;
  funding_raw: string | null;
  balance_amount: number | null;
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
