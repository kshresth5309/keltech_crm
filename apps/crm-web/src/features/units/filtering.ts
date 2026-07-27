import type { UnitFilters, UnitRow, UnitSort } from "./types";

export function filterUnits(units: UnitRow[], filters: UnitFilters) {
  const search = filters.search.trim().toLowerCase();
  const status = normalized(filters.status);

  return units.filter((unit) => {
    if (filters.tower !== "all" && unit.tower !== filters.tower) return false;
    if (filters.status !== "all" && normalized(unit.status_bucket) !== status) return false;
    if (filters.floor !== "all" && (unit.floor_raw ?? "") !== filters.floor) return false;
    if (filters.funding !== "all" && normalized(unit.funding_bucket ?? unit.funding_raw) !== normalized(filters.funding)) return false;
    if (filters.fundingDetail !== "all" && !fundingDetails(unit).some((value) => normalized(value) === normalized(filters.fundingDetail))) return false;
    if (filters.unitType !== "all" && normalized(unitTypeFilterValue(unit.unit_type_raw)) !== normalized(filters.unitType)) return false;
    if (!matchesBalanceBand(unit.balance_amount, filters.balanceBand)) return false;
    if (!search) return true;

    return [
      unit.unit_id,
      unit.tower,
      unit.floor_raw,
      unit.unit_type_raw,
      unit.current_status_raw,
      unit.status_bucket,
      unit.funding_raw,
      unit.funding_bucket,
      unit.lender_raw,
      unit.loan_branch_raw,
      unit.broker_raw,
      unit.customer_name_search,
      unit.customer_mobile_search,
      unit.customer_email_search,
      unit.customer_city_search,
    ].some((value) => String(value ?? "").toLowerCase().includes(search));
  });
}

export function sortUnits(units: readonly UnitRow[], sort: UnitSort) {
  return [...units].sort((left, right) => {
    if (sort === "balance_desc") return compareNullableNumber(left.balance_amount, right.balance_amount, "desc") || compareText(left.unit_id, right.unit_id);
    if (sort === "balance_asc") return compareNullableNumber(left.balance_amount, right.balance_amount, "asc") || compareText(left.unit_id, right.unit_id);
    if (sort === "status_asc") return compareText(left.status_bucket ?? left.current_status_raw, right.status_bucket ?? right.current_status_raw) || compareText(left.unit_id, right.unit_id);
    if (sort === "funding_asc") return compareText(left.funding_bucket ?? left.funding_raw, right.funding_bucket ?? right.funding_raw) || compareText(left.unit_id, right.unit_id);
    if (sort === "customer_asc") return compareText(left.customer_name_search, right.customer_name_search) || compareText(left.unit_id, right.unit_id);
    return compareText(left.unit_id, right.unit_id);
  });
}

export function fundingDetails(row: Pick<UnitRow, "funding_raw" | "lender_raw" | "loan_branch_raw">) {
  const funding = row.funding_raw?.trim();
  const lender = row.lender_raw?.trim() || (funding && !isGenericFundingValue(funding) ? funding : undefined);
  const branch = row.loan_branch_raw?.trim();
  if (lender && branch) return [`${lender} - ${branch}`];
  if (lender) return [lender];
  if (branch) return [branch];
  return [];
}

function isGenericFundingValue(value: string) {
  return /^(self|self funding|self finding|sealf funding|home loan|under loan|loan applied|loan to be applied)$/i.test(value.trim());
}

export function unitTypeFilterValue(value: string | null | undefined) {
  const raw = value?.trim();
  if (!raw) return "Not specified";

  const compact = raw.replace(/\s+/g, " ");
  const typed = compact.match(/(\d+)\s*BHK\s*-?\s*Type\s*(\d+)/i);
  if (typed) return `${typed[1]} BHK - Type ${typed[2]}`;
  const bhk = compact.match(/(\d+)\s*BHK/i);
  if (bhk && /servent|servant/i.test(compact)) return `${bhk[1]} BHK + Servant`;
  if (bhk) return `${bhk[1]} BHK`;
  return compact;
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

function matchesBalanceBand(balance: number | null, band: UnitFilters["balanceBand"]) {
  if (band === "all") return true;
  if (band === "positive") return Number(balance ?? 0) > 0;
  if (band === "negative") return Number(balance ?? 0) < 0;
  return balance === null || Number(balance) === 0;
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

function normalized(value: string | null | undefined) {
  return value?.trim().toLowerCase().replace(/[\s-]+/g, "_") ?? "";
}
