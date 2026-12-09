import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Download, Filter, Search } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { ViewToolbar } from "../../components/ui/ViewToolbar";
import type { AppProfile } from "../auth/profile";
import { formatCurrency } from "../../lib/format";
import { canViewPii } from "../../lib/roles";
import { filterUnits, fundingDetails, paginateUnits, sortUnits, uniqueSorted, unitTypeFilterValue, type PageSize } from "./filtering";
import { pageCountForSize, pageSizeLabel } from "./ledger";
import { useUnitInvestorDetails, useUnits } from "./api";
import { emptyInvestorFilters, investorNameOptions, investorStatusParts, matchesInvestorFilters } from "./investorDetails";
import { UnitDetail } from "./UnitDetail";
import { UnitTable } from "./UnitTable";
import type { UnitFilters, UnitRow, UnitSort } from "./types";

type ShellContext = {
  profile: AppProfile;
};

const pageSizeOptions: PageSize[] = [15, 25, 50, 100, "all"];

export function UnitsPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [searchParams] = useSearchParams();
  const requestedUnitId = searchParams.get("unit");
  const appliedRequestedUnitId = useRef<string | null>(null);
  const units = useUnits(profile.role);
  const investorAccess = profile.is_active && canViewPii(profile.role);
  const investors = useUnitInvestorDetails(profile.user_id, profile.role, profile.is_active);
  const [investorFilters, setInvestorFilters] = useState(emptyInvestorFilters);
  const investorRows = investorAccess && investors.isSuccess ? investors.data : undefined;
  const investorsByUnit = useMemo(() => new Map(investorRows?.map((row) => [row.unit_id, row])), [investorRows]);
  const [filters, setFilters] = useState<UnitFilters>({
    search: "",
    tower: "all",
    status: "all",
    floor: "all",
    funding: "all",
    fundingDetail: "all",
    unitType: "all",
    balanceBand: "all",
  });
  const [sort, setSort] = useState<UnitSort>("unit_asc");
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);

  const filteredUnits = useMemo(() => {
    const result = filterUnits(units.data ?? [], filters);
    return sortUnits(
      investorRows ? result.filter((unit) => matchesInvestorFilters(investorsByUnit.get(unit.unit_id), investorFilters)) : result,
      sort,
    );
  }, [units.data, filters, sort, investorRows, investorsByUnit, investorFilters]);
  const pageCount = pageCountForSize(filteredUnits.length, pageSize);
  const activePage = pageSize === "all" ? 1 : Math.min(Math.max(1, page), pageCount);
  const pagedUnits = useMemo(() => paginateUnits(filteredUnits, activePage, pageSize), [filteredUnits, activePage, pageSize]);
  const visibleSelectedUnit = pagedUnits.find((unit) => unit.unit_id === selectedUnitId) ?? pagedUnits[0] ?? null;

  useEffect(() => {
    if (page !== activePage) {
      setPage(activePage);
    }
  }, [activePage, page]);

  useEffect(() => {
    setPage(1);
  }, [filters, investorFilters, pageSize, sort]);

  useEffect(() => {
    const nextSelectedUnitId = visibleSelectedUnit?.unit_id ?? null;
    setSelectedUnitId((current) => (current === nextSelectedUnitId ? current : nextSelectedUnitId));
  }, [visibleSelectedUnit?.unit_id]);

  useEffect(() => {
    if (!requestedUnitId || appliedRequestedUnitId.current === requestedUnitId) return;
    const requestedUnitExists = units.data?.some((unit) => unit.unit_id === requestedUnitId);
    if (!requestedUnitExists) return;

    appliedRequestedUnitId.current = requestedUnitId;
    setFilters((current) => ({ ...current, search: requestedUnitId }));
    setSelectedUnitId(requestedUnitId);
    setPage(1);
  }, [requestedUnitId, units.data]);

  const stats = useMemo(() => buildStats(units.data ?? []), [units.data]);
  const towers = uniqueSorted((units.data ?? []).map((unit) => unit.tower));
  const statuses = uniqueSorted((units.data ?? []).map((unit) => unit.status_bucket));
  const floors = uniqueSorted((units.data ?? []).map((unit) => unit.floor_raw));
  const fundings = uniqueSorted((units.data ?? []).map((unit) => unit.funding_bucket ?? unit.funding_raw));
  const fundingDetailOptions = uniqueSorted(
    (units.data ?? [])
      .filter((unit) => filters.funding === "all" || (unit.funding_bucket ?? unit.funding_raw) === filters.funding)
      .flatMap(fundingDetails),
  );
  const unitTypes = uniqueSorted((units.data ?? []).map((unit) => unitTypeFilterValue(unit.unit_type_raw)));

  return (
    <main className="workspace units-page">
      <section className="dashboard">
        <div className="unit-list-pane">
          <PageHeader
            eyebrow="Inventory"
            title="Units"
            description={`${filteredUnits.length} of ${units.data?.length ?? 0} units · balance ${formatCurrency(stats.balance)}`}
            actions={(
              <button type="button" className="secondary-button compact">
                <Download size={15} /> Export
              </button>
            )}
          />

          <ViewToolbar
            ariaLabel="Unit view controls"
            search={(
              <div className="global-search">
                <Search size={17} aria-hidden="true" />
                <input
                  aria-label="Search units"
                  placeholder="Search unit, customer, phone, status, funding, lender, or broker"
                  value={filters.search}
                  onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
                />
              </div>
            )}
            actions={(
              <div className="batch-pill" aria-label="Latest import batch">
                <span>Imported</span>
                <strong>{units.data?.[0]?.import_batch_id?.slice(0, 8) ?? "—"}</strong>
              </div>
            )}
            filters={(

          <>
          <div className="filters units-filters">
            <Filter size={15} aria-hidden="true" />
            <Select label="Tower" value={filters.tower} onChange={(tower) => setFilters((current) => ({ ...current, tower }))} options={towers} />
            <Select label="Status" value={filters.status} onChange={(status) => setFilters((current) => ({ ...current, status }))} options={statuses} />
            <Select label="Floor" value={filters.floor} onChange={(floor) => setFilters((current) => ({ ...current, floor }))} options={floors} />
            <Select label="Funding type" value={filters.funding} onChange={(funding) => setFilters((current) => ({ ...current, funding }))} options={fundings} />
            <Select label="Lender / branch" value={filters.fundingDetail} onChange={(fundingDetail) => setFilters((current) => ({ ...current, fundingDetail }))} options={fundingDetailOptions} />
            <Select label="Unit type" value={filters.unitType} onChange={(unitType) => setFilters((current) => ({ ...current, unitType }))} options={unitTypes} />
            <label className="filter-field">
              <span>Balance</span>
              <select value={filters.balanceBand} onChange={(event) => setFilters((current) => ({ ...current, balanceBand: event.target.value as UnitFilters["balanceBand"] }))}>
                <option value="all">All balances</option>
                <option value="positive">Positive balance</option>
                <option value="negative">Negative balance</option>
                <option value="zeroOrBlank">Zero or blank</option>
              </select>
            </label>
            <label className="filter-field">
              <span>Sort</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as UnitSort)}>
                <option value="unit_asc">Unit A-Z</option>
                <option value="balance_desc">Highest balance</option>
                <option value="balance_asc">Lowest balance</option>
                <option value="status_asc">Status</option>
                <option value="funding_asc">Funding</option>
                <option value="customer_asc">Customer name</option>
              </select>
            </label>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setFilters({ search: "", tower: "all", status: "all", floor: "all", funding: "all", fundingDetail: "all", unitType: "all", balanceBand: "all" });
                setInvestorFilters(emptyInvestorFilters);
                setSort("unit_asc");
              }}
            >
              Reset
            </button>
          </div>
          {investorRows && investorRows.length > 0 && (
            <div className="filters unit-investor-filters" role="group" aria-label="Investor and payable filters">
              <label className="filter-field">
                <span>Investor name</span>
                <select value={investorFilters.name} onChange={(event) => setInvestorFilters((current) => ({ ...current, name: event.target.value }))}>
                  <option value="">All investors</option>
                  {investorNameOptions(investorRows).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label className="filter-field">
                <span>Investor status</span>
                <select value={investorFilters.status} onChange={(event) => setInvestorFilters((current) => ({ ...current, status: event.target.value }))}>
                  <option value="">All investor statuses</option>
                  {uniqueSorted(investorRows.flatMap((row) => investorStatusParts(row.investor_status_raw))).map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label className="filter-field">
                <span>Net payable</span>
                <select value={investorFilters.payable} onChange={(event) => setInvestorFilters((current) => ({ ...current, payable: event.target.value as typeof current.payable }))}>
                  <option value="all">All payables</option>
                  <option value="recorded">Amount recorded</option>
                  <option value="blank">Amount not specified</option>
                </select>
              </label>
              {(["min", "max"] as const).map((bound) => (
                <label className="filter-field" key={bound}>
                  <span>{bound === "min" ? "Min payable (INR)" : "Max payable (INR)"}</span>
                  <input
                    type="number"
                    step="0.01"
                    value={investorFilters[bound]}
                    disabled={investorFilters.payable === "blank"}
                    onChange={(event) => setInvestorFilters((current) => ({ ...current, [bound]: event.target.value }))}
                  />
                </label>
              ))}
            </div>
          )}
          </>
            )}
            summary={(

          <div className="summary-strip">
            <SummaryStat label="Total" value={String(units.data?.length ?? 0)} />
            <SummaryStat label="Active" value={String(stats.active)} />
            <SummaryStat label="Unsold" value={String(stats.unsold)} />
            <SummaryStat label="Review" value={String(stats.review)} />
            <SummaryStat label="Legal/Cancelled" value={String(stats.legal)} />
          </div>
            )}
          />

          {units.isLoading ? (
            <LoadingState label="Loading units" />
          ) : units.error ? (
            <div className="form-error" role="alert">{units.error.message}</div>
          ) : !pagedUnits.length ? (
            <EmptyState title="No units match this view" description="Adjust the filters or reset the view to see the unit inventory." compact />
          ) : (
            <>
              <UnitTable
                units={pagedUnits}
                selectedUnitId={visibleSelectedUnit?.unit_id ?? null}
                onSelect={setSelectedUnitId}
              />
              <div className="pagination">
                <label>
                  Rows
                  <select
                    value={String(pageSize)}
                    onChange={(event) => {
                      const value = event.target.value;
                      setPageSize(value === "all" ? "all" : Number(value));
                    }}
                  >
                    {pageSizeOptions.map((option) => (
                      <option key={String(option)} value={String(option)}>
                        {pageSizeLabel(option)}
                      </option>
                    ))}
                  </select>
                </label>
                {pageSize === "all" ? (
                  <span>
                    Showing all {filteredUnits.length} {filteredUnits.length === 1 ? "row" : "rows"}
                  </span>
                ) : (
                  <>
                    <span>
                      Page {activePage} of {pageCount}
                    </span>
                    <button type="button" className="icon-button" disabled={activePage === 1} onClick={() => setPage((current) => current - 1)}>
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={activePage >= pageCount}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        <UnitDetail
          unit={visibleSelectedUnit}
          profile={profile}
          investor={investorAccess ? {
            row: investorsByUnit.get(visibleSelectedUnit?.unit_id ?? ""),
            loading: investors.isLoading,
            unavailable: investors.isError,
          } : undefined}
        />
      </section>
    </main>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="all">{allOptionLabel(label)}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option.replace(/_/g, " ")}
          </option>
        ))}
      </select>
    </label>
  );
}

function allOptionLabel(label: string) {
  if (label === "Status") return "All Statuses";
  if (label === "Lender / branch") return "All Lenders / branches";
  if (label === "Funding type") return "All Funding types";
  if (label === "Unit type") return "All Unit types";
  return `All ${label}s`;
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="summary-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function buildStats(units: UnitRow[]) {
  return units.reduce(
    (stats, unit) => {
      const status = (unit.status_bucket ?? unit.current_status_raw ?? "").toLowerCase();
      stats.balance += Number(unit.balance_amount ?? 0);
      if (status.includes("active") || status.includes("booked")) stats.active += 1;
      else if (status.includes("unsold")) stats.unsold += 1;
      else if (status.includes("legal") || status.includes("cancel")) stats.legal += 1;
      else stats.review += 1;
      return stats;
    },
    { active: 0, unsold: 0, legal: 0, review: 0, balance: 0 },
  );
}
