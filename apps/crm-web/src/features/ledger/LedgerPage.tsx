import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ChevronLeft, ChevronRight, Filter, Menu, Search } from "lucide-react";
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
} from "./filtering";
import { LedgerRowsTable } from "./LedgerRowsTable";
import { LedgerSummaryTable } from "./LedgerSummaryTable";
import { LedgerUnitPanel } from "./LedgerUnitPanel";
import type { LedgerFilters, LedgerRow, LedgerTab, LedgerUnitSummary } from "./types";

type ShellContext = {
  profile: AppProfile;
};

const tabs: LedgerTab[] = ["summary", "demands", "receipts", "paymentPlan"];
const pageSizeOptions: PageSize[] = [25, 50, 100, "all"];

export function LedgerPage() {
  const { profile } = useOutletContext<ShellContext>();
  const summaries = useLedgerSummaries();
  const [activeTab, setActiveTab] = useState<LedgerTab>("summary");
  const activeRows = useLedgerRows(activeTab);
  const [filters, setFilters] = useState<LedgerFilters>({
    search: "",
    tower: "all",
    status: "all",
    funding: "all",
    balanceBand: "all",
  });
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(50);

  const allSummaries = summaries.data ?? [];
  const filteredSummaries = useMemo(
    () => filterLedgerSummaries(allSummaries, filters),
    [allSummaries, filters],
  );
  const ledgerRows = (activeRows.data ?? []) as LedgerRow[];
  const filteredRows = useMemo(() => filterLedgerRows(ledgerRows, filters), [ledgerRows, filters]);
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
  }, [activeTab, filters, pageSize]);

  useEffect(() => {
    if (!selectedUnitId && filteredSummaries[0]) {
      setSelectedUnitId(filteredSummaries[0].unit_id);
    }
  }, [filteredSummaries, selectedUnitId]);

  const totals = useMemo(() => buildLedgerTotals(filteredSummaries), [filteredSummaries]);
  const towers = uniqueSorted(allSummaries.map((unit) => unit.tower));
  const statuses = uniqueSorted(allSummaries.map((unit) => unit.status_bucket));
  const fundings = uniqueSorted(allSummaries.map((unit) => unit.funding_bucket ?? unit.funding_raw));

  return (
    <main className="workspace">
      <header className="topbar">
        <button type="button" className="icon-button" title="Navigation">
          <Menu size={18} />
        </button>
        <div className="global-search">
          <Search size={17} />
          <input
            placeholder="Search unit, receipt, milestone, source, status, or funding"
            value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
          />
        </div>
      </header>

      <section className="ledger-workspace">
        <div className="ledger-main-pane">
          <div className="page-heading">
            <div>
              <h1>Ledger</h1>
              <p>
                {filteredSummaries.length} units / demand {formatCurrency(totals.demand)} / receipts{" "}
                {formatCurrency(totals.receipts)} / balance {formatCurrency(totals.balance)}
              </p>
            </div>
          </div>

          <div className="summary-strip">
            <SummaryStat label="Units" value={String(filteredSummaries.length)} />
            <SummaryStat label="Demand" value={formatCurrency(totals.demand)} />
            <SummaryStat label="Receipts" value={formatCurrency(totals.receipts)} />
            <SummaryStat label="Balance" value={formatCurrency(totals.balance)} />
            <SummaryStat label="Open Issues" value={String(totals.openIssues)} />
          </div>

          <div className="filters ledger-filters">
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
              label="Funding"
              value={filters.funding}
              options={fundings}
              onChange={(funding) => setFilters((current) => ({ ...current, funding }))}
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
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setFilters({
                  search: "",
                  tower: "all",
                  status: "all",
                  funding: "all",
                  balanceBand: "all",
                })
              }
            >
              Reset
            </button>
          </div>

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
            <div className="loading-block">Loading ledger</div>
          ) : summaries.error ? (
            <div className="form-error">{summaries.error.message}</div>
          ) : activeTab !== "summary" && activeRows.error ? (
            <div className="form-error">{activeRows.error.message}</div>
          ) : activeTab === "summary" ? (
            <LedgerSummaryTable
              rows={pagedSummaryRows}
              selectedUnitId={selectedUnit?.unit_id ?? null}
              onSelect={setSelectedUnitId}
            />
          ) : (
            <LedgerRowsTable
              tab={activeTab}
              rows={pagedLedgerRows}
              selectedUnitId={selectedUnit?.unit_id ?? null}
              onSelectUnit={setSelectedUnitId}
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

        <LedgerUnitPanel unit={selectedUnit} role={profile.role} />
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

function buildLedgerTotals(rows: LedgerUnitSummary[]) {
  return {
    demand: ledgerTotal(rows, "demand_total"),
    receipts: ledgerTotal(rows, "receipt_credit_total"),
    balance: ledgerTotal(rows, "balance_amount"),
    openIssues: ledgerTotal(rows, "open_issue_count"),
  };
}
