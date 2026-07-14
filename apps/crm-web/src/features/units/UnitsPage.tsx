import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Filter, Menu, Search } from "lucide-react";
import type { AppProfile } from "../auth/profile";
import { formatCurrency } from "../../lib/format";
import { filterUnits, paginateUnits, uniqueSorted, type PageSize } from "./filtering";
import { pageCountForSize, pageSizeLabel } from "./ledger";
import { useUnits } from "./api";
import { UnitDetail } from "./UnitDetail";
import { UnitTable } from "./UnitTable";
import type { UnitFilters, UnitRow } from "./types";

type ShellContext = {
  profile: AppProfile;
};

const pageSizeOptions: PageSize[] = [15, 25, 50, 100, "all"];

export function UnitsPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [searchParams] = useSearchParams();
  const requestedUnitId = searchParams.get("unit");
  const appliedRequestedUnitId = useRef<string | null>(null);
  const units = useUnits();
  const [filters, setFilters] = useState<UnitFilters>({
    search: "",
    tower: "all",
    status: "all",
    floor: "all",
  });
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);

  const filteredUnits = useMemo(() => filterUnits(units.data ?? [], filters), [units.data, filters]);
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
  }, [filters, pageSize]);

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

  return (
    <main className="workspace">
      <header className="topbar">
        <button type="button" className="icon-button" title="Navigation">
          <Menu size={18} />
        </button>
        <div className="global-search">
          <Search size={17} />
          <input
            placeholder="Search by unit ID, tower, status, funding, or broker"
            value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
          />
        </div>
        <div className="batch-pill">
          <span>Imported</span>
          <strong>{units.data?.[0]?.import_batch_id?.slice(0, 8) ?? "—"}</strong>
        </div>
      </header>

      <section className="dashboard">
        <div className="unit-list-pane">
          <div className="page-heading">
            <div>
              <h1>Units</h1>
              <p>
                {filteredUnits.length} of {units.data?.length ?? 0} units · balance{" "}
                {formatCurrency(stats.balance)}
              </p>
            </div>
            <button type="button" className="secondary-button compact">
              Export
            </button>
          </div>

          <div className="filters">
            <Select label="Tower" value={filters.tower} onChange={(tower) => setFilters((current) => ({ ...current, tower }))} options={towers} />
            <Select label="Status" value={filters.status} onChange={(status) => setFilters((current) => ({ ...current, status }))} options={statuses} />
            <Select label="Floor" value={filters.floor} onChange={(floor) => setFilters((current) => ({ ...current, floor }))} options={floors} />
            <button type="button" className="secondary-button compact">
              <Filter size={15} />
              More
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => setFilters({ search: "", tower: "all", status: "all", floor: "all" })}
            >
              Reset
            </button>
          </div>

          <div className="summary-strip">
            <SummaryStat label="Total" value={String(units.data?.length ?? 0)} />
            <SummaryStat label="Active" value={String(stats.active)} />
            <SummaryStat label="Unsold" value={String(stats.unsold)} />
            <SummaryStat label="Review" value={String(stats.review)} />
            <SummaryStat label="Legal/Cancelled" value={String(stats.legal)} />
          </div>

          {units.isLoading ? (
            <div className="loading-block">Loading units</div>
          ) : units.error ? (
            <div className="form-error">{units.error.message}</div>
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

        <UnitDetail unit={visibleSelectedUnit} profile={profile} />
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
        <option value="all">All {label}s</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option.replace(/_/g, " ")}
          </option>
        ))}
      </select>
    </label>
  );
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
