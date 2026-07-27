import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ChevronLeft, ChevronRight, Filter, Search } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { ViewToolbar } from "../../components/ui/ViewToolbar";
import type { AppProfile } from "../auth/profile";
import { formatCurrency } from "../../lib/format";
import { pageCountForSize, pageSizeLabel, ledgerTotal } from "../units/ledger";
import { uniqueSorted, type PageSize } from "../units/filtering";
import { useLedgerRows, useLedgerSummaries } from "./api";
import {
  filterLedgerRows,
  filterLedgerSummaries,
  ledgerTabLabel,
  paginateLedgerRows,
  sortLedgerRows,
} from "./filtering";
import { LedgerRowsTable } from "./LedgerRowsTable";
import { LedgerSummaryTable } from "./LedgerSummaryTable";
import { LedgerUnitPanel } from "./LedgerUnitPanel";
import type { LedgerFilters, LedgerRow, LedgerSort, LedgerTab, LedgerUnitSummary } from "./types";

type ShellContext = {
  profile: AppProfile;
};

const tabs: LedgerTab[] = ["summary", "demands", "receipts", "paymentPlan"];
const pageSizeOptions: PageSize[] = [25, 50, 100, "all"];

export function LedgerPage() {
  const { profile } = useOutletContext<ShellContext>();
  const summaries = useLedgerSummaries(profile.role);
  const [activeTab, setActiveTab] = useState<LedgerTab>("summary");
  const activeRows = useLedgerRows(activeTab, profile.role);
  const [filters, setFilters] = useState<LedgerFilters>({
    search: "",
    tower: "all",
    status: "all",
    funding: "all",
    fundingDetail: "all",
    balanceBand: "all",
  });
  const [sort, setSort] = useState<LedgerSort>("unit_asc");
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(50);
  const [mobilePane, setMobilePane] = useState<"list" | "detail">("list");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const allSummaries = summaries.data ?? [];
  const filteredSummaries = useMemo(
    () => sortLedgerRows(filterLedgerSummaries(allSummaries, filters), sort),
    [allSummaries, filters, sort],
  );
  const ledgerRows = (activeRows.data ?? []) as LedgerRow[];
  const filteredRows = useMemo(() => sortLedgerRows(filterLedgerRows(ledgerRows, filters), sort), [ledgerRows, filters, sort]);
  const activeRowCount = activeTab === "summary" ? filteredSummaries.length : filteredRows.length;
  const pageCount = pageCountForSize(activeRowCount, pageSize);
  const activePage = pageSize === "all" ? 1 : Math.min(Math.max(1, page), pageCount);
  const pagedSummaryRows = useMemo(
    () => paginateLedgerRows(filteredSummaries, activePage, pageSize),
    [filteredSummaries, activePage, pageSize],
  );
  const pagedLedgerRows = useMemo(
    () => paginateLedgerRows(filteredRows, activePage, pageSize),
    [filteredRows, activePage, pageSize],
  );

  const selectedUnit = useMemo(
    () =>
      filteredSummaries.find((unit) => unit.unit_id === selectedUnitId) ??
      allSummaries.find((unit) => unit.unit_id === selectedUnitId) ??
      filteredSummaries[0] ??
      null,
    [allSummaries, filteredSummaries, selectedUnitId],
  );

  useEffect(() => {
    if (page !== activePage) setPage(activePage);
  }, [activePage, page]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, filters, pageSize, sort]);

  useEffect(() => {
    if (!selectedUnitId && filteredSummaries[0]) {
      setSelectedUnitId(filteredSummaries[0].unit_id);
    }
  }, [filteredSummaries, selectedUnitId]);

  const totals = useMemo(() => buildLedgerTotals(filteredSummaries), [filteredSummaries]);
  const towers = uniqueSorted(allSummaries.map((unit) => unit.tower));
  const statuses = uniqueSorted(allSummaries.map((unit) => unit.status_bucket));
  const fundings = uniqueSorted(allSummaries.map((unit) => unit.funding_bucket ?? unit.funding_raw));
  const fundingDetails = uniqueSorted(allSummaries.flatMap((unit) => [unit.lender_raw, unit.loan_branch_raw, unit.funding_raw]));

  return (
    <main className="workspace normalized-module-page ledger-page-normalized">
      <section className={`ledger-workspace${mobilePane === "detail" ? " is-mobile-detail" : ""}`}>
        <div className="ledger-main-pane">
          <PageHeader
            eyebrow="Finance"
            title="Ledger"
            description={`${filteredSummaries.length} units / demand ${formatCurrency(totals.demand)} / receipts ${formatCurrency(totals.receipts)} / balance ${formatCurrency(totals.balance)}`}
          />

          <ViewToolbar
            ariaLabel="Ledger view controls"
            search={(
              <div className="global-search">
                <Search size={17} aria-hidden="true" />
                <input
                  aria-label="Search ledger"
                  placeholder="Search unit, customer, receipt, milestone, lender, status, or funding"
                  value={filters.search}
                  onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
                />
              </div>
            )}
            actions={(
              <button type="button" className="secondary-button compact mobile-filter-toggle" aria-expanded={mobileFiltersOpen} onClick={() => setMobileFiltersOpen((open) => !open)}>
                <Filter size={15} /> Filters
              </button>
            )}
            filters={<div className={`filters ledger-filters module-filter-content${mobileFiltersOpen ? " is-open" : ""}`} data-view-filters="ledger">
            <Filter size={15} />
            <Select
              label="Tower"
              value={filters.tower}
              options={towers}
              onChange={(tower) => setFilters((current) => ({ ...current, tower }))}
            />
            <Select
              label="Status"
              value={filters.status}
              options={statuses}
              onChange={(status) => setFilters((current) => ({ ...current, status }))}
            />
            <Select
              label="Funding type"
              value={filters.funding}
              options={fundings}
              onChange={(funding) => setFilters((current) => ({ ...current, funding }))}
            />
            <Select
              label="Lender / branch"
              value={filters.fundingDetail}
              options={fundingDetails}
              onChange={(fundingDetail) => setFilters((current) => ({ ...current, fundingDetail }))}
            />
            <label className="filter-field">
              <span>Balance</span>
              <select
                value={filters.balanceBand}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    balanceBand: event.target.value as LedgerFilters["balanceBand"],
                  }))
                }
              >
                <option value="all">All balances</option>
                <option value="positive">Positive balance</option>
                <option value="negative">Negative balance</option>
                <option value="zeroOrBlank">Zero or blank balance</option>
              </select>
            </label>
            <label className="filter-field">
              <span>Sort</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as LedgerSort)}>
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
                setFilters({
                  search: "",
                  tower: "all",
                  status: "all",
                  funding: "all",
                  fundingDetail: "all",
                  balanceBand: "all",
                });
                setSort("unit_asc");
              }}
            >
              Reset
            </button>
            </div>}
            summary={(
              <div className="summary-strip">
                <SummaryStat label="Units" value={String(filteredSummaries.length)} />
                <SummaryStat label="Demand" value={formatCurrency(totals.demand)} />
                <SummaryStat label="Receipts" value={formatCurrency(totals.receipts)} />
                <SummaryStat label="Balance" value={formatCurrency(totals.balance)} />
                <SummaryStat label="Open Issues" value={String(totals.openIssues)} />
              </div>
            )}
          />

          <div className="ledger-tabs" role="tablist" aria-label="Ledger views">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                className={tab === activeTab ? "ledger-tab active" : "ledger-tab"}
                onClick={() => setActiveTab(tab)}
              >
                {ledgerTabLabel(tab)}
              </button>
            ))}
          </div>

          {summaries.isLoading || (activeTab !== "summary" && activeRows.isLoading) ? (
            <LoadingState label="Loading ledger" compact />
          ) : summaries.error ? (
            <div className="form-error" role="alert">{summaries.error.message}</div>
          ) : activeTab !== "summary" && activeRows.error ? (
            <div className="form-error" role="alert">{activeRows.error.message}</div>
          ) : activeRowCount === 0 ? (
            <EmptyState compact title="No ledger rows" description="No ledger rows match the current view filters." />
          ) : activeTab === "summary" ? (
            <LedgerSummaryTable
              rows={pagedSummaryRows}
              selectedUnitId={selectedUnit?.unit_id ?? null}
              onSelect={(unitId) => {
                setSelectedUnitId(unitId);
                setMobilePane("detail");
                window.scrollTo({ top: 0 });
              }}
            />
          ) : (
            <LedgerRowsTable
              tab={activeTab}
              rows={pagedLedgerRows}
              selectedUnitId={selectedUnit?.unit_id ?? null}
              onSelectUnit={(unitId) => {
                setSelectedUnitId(unitId);
                setMobilePane("detail");
                window.scrollTo({ top: 0 });
              }}
            />
          )}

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
                Showing all {activeRowCount} {activeRowCount === 1 ? "row" : "rows"}
              </span>
            ) : (
              <>
                <span>
                  Page {activePage} of {pageCount}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  disabled={activePage === 1}
                  onClick={() => setPage((current) => current - 1)}
                >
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
        </div>

        <LedgerUnitPanel unit={selectedUnit} role={profile.role} onBack={() => {
          setMobilePane("list");
          window.scrollTo({ top: 0 });
        }} />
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
  if (label === "Status") return "All statuses";
  if (label === "Lender / branch") return "All lenders / branches";
  return `All ${label.toLowerCase()}s`;
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="summary-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function buildLedgerTotals(rows: LedgerUnitSummary[]) {
  return {
    demand: ledgerTotal(rows, "demand_total"),
    receipts: ledgerTotal(rows, "receipt_credit_total"),
    balance: ledgerTotal(rows, "balance_amount"),
    openIssues: ledgerTotal(rows, "open_issue_count"),
  };
}
