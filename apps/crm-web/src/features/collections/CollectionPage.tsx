import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Filter, Menu, Search } from "lucide-react";
import type { AppProfile } from "../auth/profile";
import { canViewAllCollections, canViewCollections, type AppRole } from "../../lib/roles";
import { formatCurrency } from "../../lib/format";
import { pageCountForSize, pageSizeLabel } from "../units/ledger";
import { uniqueSorted, type PageSize } from "../units/filtering";
import { CollectionUnitPanel } from "./CollectionUnitPanel";
import { CollectionWorklistTable } from "./CollectionWorklistTable";
import { collectionPendingAmount, filterCollectionRows, sortCollectionRows } from "./filtering";
import { useCollectionAssignableUsers, useCollectionWorklist } from "./api";
import type { CollectionAssignableUser, CollectionFilters, CollectionWorklistRow } from "./types";

type ShellContext = {
  profile: AppProfile;
};

const pageSizeOptions: PageSize[] = [25, 50, 100, "all"];

export function CollectionPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [searchParams] = useSearchParams();
  const requestedUnitId = searchParams.get("unit");
  const worklist = useCollectionWorklist();
  const users = useCollectionAssignableUsers();
  const defaultFilters = useMemo(() => createDefaultFilters(profile.role), [profile.role]);
  const canUseAllWork = canViewAllCollections(profile.role);
  const [filters, setFilters] = useState<CollectionFilters>(() => createDefaultFilters(profile.role));
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(50);
  const appliedRequestedUnitId = useRef<string | null>(null);
  const now = useMemo(() => new Date(), []);

  const allRows = worklist.data ?? [];
  const filteredRows = useMemo(
    () => sortCollectionRows(filterCollectionRows(allRows, filters, now, profile.user_id), now),
    [allRows, filters, now, profile.user_id],
  );
  const pageCount = pageCountForSize(filteredRows.length, pageSize);
  const activePage = pageSize === "all" ? 1 : Math.min(Math.max(1, page), pageCount);
  const pagedRows = useMemo(
    () => (pageSize === "all" ? filteredRows : filteredRows.slice((activePage - 1) * pageSize, activePage * pageSize)),
    [activePage, filteredRows, pageSize],
  );
  const selectedUnit = useMemo(
    () =>
      filteredRows.find((row) => row.unit_id === selectedUnitId) ??
      allRows.find((row) => row.unit_id === selectedUnitId) ??
      filteredRows[0] ??
      null,
    [allRows, filteredRows, selectedUnitId],
  );

  useEffect(() => {
    if (page !== activePage) setPage(activePage);
  }, [activePage, page]);

  useEffect(() => {
    setPage(1);
  }, [filters, pageSize]);

  useEffect(() => {
    if (!selectedUnitId && filteredRows[0]) setSelectedUnitId(filteredRows[0].unit_id);
  }, [filteredRows, selectedUnitId]);

  useEffect(() => {
    if (!requestedUnitId || appliedRequestedUnitId.current === requestedUnitId) return;
    if (!worklist.isSuccess) return;

    appliedRequestedUnitId.current = requestedUnitId;
    setFilters((current) => ({ ...current, search: requestedUnitId }));
    setSelectedUnitId(requestedUnitId);
  }, [requestedUnitId, worklist.isSuccess]);

  useEffect(() => {
    if (!canUseAllWork && filters.workScope === "all") {
      setFilters((current) => ({ ...current, workScope: "mine" }));
    }
  }, [canUseAllWork, filters.workScope]);

  if (!canViewCollections(profile.role)) {
    return (
      <main className="workspace">
        <div className="loading-block">Your role does not have access to Collections.</div>
      </main>
    );
  }

  const totals = buildTotals(filteredRows);
  const towers = uniqueSorted(allRows.map((row) => row.tower));
  const statuses = uniqueSorted(allRows.map((row) => row.status_bucket));
  const fundings = uniqueSorted(allRows.map((row) => row.funding_bucket ?? row.funding_raw));
  const userOptions = buildUserOptions(users.data ?? [], allRows);
  const emptyState = collectionEmptyState({
    canUseAllWork,
    allRowsCount: allRows.length,
    filteredRowsCount: filteredRows.length,
  });

  return (
    <main className="workspace">
      <header className="topbar">
        <button type="button" className="icon-button" title="Navigation">
          <Menu size={18} />
        </button>
        <div className="global-search">
          <Search size={17} />
          <input
            placeholder="Search unit, customer, note, outcome, source, priority, or status"
            value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
          />
        </div>
      </header>

      <section className="collection-workspace">
        <div className="collection-main-pane">
          <div className="page-heading">
            <div>
              <h1>Collections</h1>
              <p>
                {filteredRows.length} units / pending {formatCurrency(totals.pending)} / construction triggers {totals.constructionTriggers}
              </p>
            </div>
          </div>

          <div className="summary-strip">
            <SummaryStat label="Pending Units" value={String(totals.pendingUnits)} />
            <SummaryStat label="Pending" value={formatCurrency(totals.pending)} />
            <SummaryStat label="Hot" value={String(totals.hot)} />
            <SummaryStat label="Overdue" value={String(totals.overdue)} />
            <SummaryStat label="Due Today" value={String(totals.today)} />
            <SummaryStat label="Construction Triggers" value={String(totals.constructionTriggers)} />
          </div>

          <div className="filters collection-filters">
            <Filter size={15} />
            <label className="filter-field compact-filter">
              <span>Work</span>
              <select value={filters.workScope} onChange={(event) => setFilters((current) => ({ ...current, workScope: event.target.value as CollectionFilters["workScope"] }))}>
                {canUseAllWork ? <option value="all">All work</option> : null}
                <option value="mine">My work</option>
                {canUseAllWork ? <option value="unassigned">Unassigned</option> : null}
              </select>
            </label>
            <label className="filter-field">
              <span>Attention</span>
              <select value={filters.attentionBand} onChange={(event) => setFilters((current) => ({ ...current, attentionBand: event.target.value as CollectionFilters["attentionBand"] }))}>
                <option value="all">All attention</option>
                <option value="hot">Hot</option>
                <option value="overdue">Overdue</option>
                <option value="today">Today</option>
                <option value="next7">Next 7 days</option>
                <option value="noContact">No contact yet</option>
                <option value="promiseMissed">Promise missed</option>
              </select>
            </label>
            <Select label="Tower" value={filters.tower} options={towers} onChange={(tower) => setFilters((current) => ({ ...current, tower }))} />
            <Select label="Status" value={filters.status} options={statuses} onChange={(status) => setFilters((current) => ({ ...current, status }))} />
            <Select label="Funding" value={filters.funding} options={fundings} onChange={(funding) => setFilters((current) => ({ ...current, funding }))} />
            <UserSelect label="Owner" value={filters.ownerUserId} users={userOptions} onChange={(ownerUserId) => setFilters((current) => ({ ...current, ownerUserId }))} />
            <UserSelect label="Assignee" value={filters.assigneeUserId} users={userOptions} onChange={(assigneeUserId) => setFilters((current) => ({ ...current, assigneeUserId }))} />
            <label className="filter-field">
              <span>Collection</span>
              <select value={filters.collectionStatus} onChange={(event) => setFilters((current) => ({ ...current, collectionStatus: event.target.value as CollectionFilters["collectionStatus"] }))}>
                <option value="all">All collection</option>
                {["open", "in_progress", "promise_to_pay", "dispute", "on_hold", "escalated", "resolved", "closed"].map((option) => (
                  <option key={option} value={option}>{option.replace(/_/g, " ")}</option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span>Priority</span>
              <select value={filters.priority} onChange={(event) => setFilters((current) => ({ ...current, priority: event.target.value as CollectionFilters["priority"] }))}>
                <option value="all">All priorities</option>
                {["low", "normal", "high", "urgent"].map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span>Follow-up</span>
              <select value={filters.followUpBand} onChange={(event) => setFilters((current) => ({ ...current, followUpBand: event.target.value as CollectionFilters["followUpBand"] }))}>
                <option value="all">All follow-ups</option>
                <option value="overdue">Overdue</option>
                <option value="today">Today</option>
                <option value="next7">Next 7 days</option>
                <option value="none">No active follow-up</option>
              </select>
            </label>
            <label className="filter-field">
              <span>Construction</span>
              <select value={filters.constructionTriggerBand} onChange={(event) => setFilters((current) => ({ ...current, constructionTriggerBand: event.target.value as CollectionFilters["constructionTriggerBand"] }))}>
                <option value="all">All construction</option>
                <option value="pending">Trigger pending</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </label>
            <label className="filter-field">
              <span>Pending</span>
              <select value={filters.pendingBand} onChange={(event) => setFilters((current) => ({ ...current, pendingBand: event.target.value as CollectionFilters["pendingBand"] }))}>
                <option value="all">All pending</option>
                <option value="positive">Positive pending</option>
                <option value="cleared">Zero or cleared</option>
                <option value="activeOnly">Collection active only</option>
              </select>
            </label>
            <button type="button" className="text-button" onClick={() => setFilters(defaultFilters)}>
              Reset
            </button>
          </div>

          {worklist.isLoading ? (
            <div className="loading-block">Loading collections</div>
          ) : worklist.error ? (
            <div className="form-error">{worklist.error.message}</div>
          ) : (
            <CollectionWorklistTable
              rows={pagedRows}
              selectedUnitId={selectedUnit?.unit_id ?? null}
              emptyMessage={emptyState.tableMessage}
              onSelect={setSelectedUnitId}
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
              <span>Showing all {filteredRows.length} rows</span>
            ) : (
              <>
                <span>
                  Page {activePage} of {pageCount}
                </span>
                <button type="button" className="icon-button" disabled={activePage === 1} onClick={() => setPage((current) => current - 1)}>
                  <ChevronLeft size={16} />
                </button>
                <button type="button" className="icon-button" disabled={activePage >= pageCount} onClick={() => setPage((current) => current + 1)}>
                  <ChevronRight size={16} />
                </button>
              </>
            )}
          </div>
        </div>

        <CollectionUnitPanel
          unit={selectedUnit}
          role={profile.role}
          currentUserId={profile.user_id}
          emptyTitle={emptyState.panelTitle}
          emptyMessage={emptyState.panelMessage}
        />
      </section>
    </main>
  );
}

function collectionEmptyState({
  canUseAllWork,
  allRowsCount,
  filteredRowsCount,
}: {
  canUseAllWork: boolean;
  allRowsCount: number;
  filteredRowsCount: number;
}) {
  if (allRowsCount === 0 && !canUseAllWork) {
    return {
      tableMessage: "No assigned collection work is available for your role right now.",
      panelTitle: "No assigned work",
      panelMessage: "Collection cases assigned to you will appear here when they are ready to work.",
    };
  }

  if (allRowsCount === 0) {
    return {
      tableMessage: "No collection rows were returned from Supabase.",
      panelTitle: "No collection rows",
      panelMessage: "The collection queue is empty. Ledger and payment-plan rows will appear here when pending collection exists.",
    };
  }

  if (filteredRowsCount === 0) {
    return {
      tableMessage: "Current filters are hiding all collection rows.",
      panelTitle: "No rows match filters",
      panelMessage: "Clear or broaden the filters to select a collection row.",
    };
  }

  return {
    tableMessage: "No collection units match the current filters.",
    panelTitle: "Select a collection row",
    panelMessage: "Choose a unit to inspect collection history, follow-ups, and ledger context.",
  };
}

function createDefaultFilters(role: AppRole | null | undefined): CollectionFilters {
  return {
    search: "",
    tower: "all",
    status: "all",
    funding: "all",
    collectionStatus: "all",
    priority: "all",
    followUpBand: "all",
    pendingBand: "all",
    workScope: canViewAllCollections(role) && role !== "crm_staff" ? "all" : "mine",
    attentionBand: "all",
    constructionTriggerBand: "all",
    ownerUserId: "all",
    assigneeUserId: "all",
  };
}

function UserSelect({
  label,
  value,
  users,
  onChange,
}: {
  label: string;
  value: string;
  users: Array<{ id: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="all">All {label.toLowerCase()}s</option>
        {users.map((user) => (
          <option key={user.id} value={user.id}>
            {user.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function buildUserOptions(users: CollectionAssignableUser[], rows: CollectionWorklistRow[]) {
  const labels = new Map<string, string>();
  users.forEach((user) => {
    labels.set(user.user_id, `${user.display_name || user.email || user.user_id} (${user.role.replace(/_/g, " ")})`);
  });
  rows.forEach((row) => {
    if (row.owner_user_id && !labels.has(row.owner_user_id)) labels.set(row.owner_user_id, row.owner_user_id);
    row.assigned_user_ids.forEach((userId) => {
      if (!labels.has(userId)) labels.set(userId, userId);
    });
  });
  return Array.from(labels, ([id, label]) => ({ id, label })).sort((left, right) => left.label.localeCompare(right.label));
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

function buildTotals(rows: ReturnType<typeof filterCollectionRows>) {
  return rows.reduce(
    (totals, row) => {
      const pending = collectionPendingAmount(row);
      totals.pending += pending;
      if (pending > 0) totals.pendingUnits += 1;
      if (row.is_hot) totals.hot += 1;
      totals.overdue += row.overdue_follow_up_count;
      totals.today += row.today_follow_up_count;
      totals.constructionTriggers += row.construction_trigger_pending_count;
      return totals;
    },
    { pending: 0, pendingUnits: 0, hot: 0, overdue: 0, today: 0, constructionTriggers: 0 },
  );
}
