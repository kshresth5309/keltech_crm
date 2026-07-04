# Ledger Page v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a dedicated read-only Ledger page where active CRM users can inspect unit summaries plus demand, receipt, and payment-plan rows across units.

**Architecture:** Add read-only SQL views over imported ledger tables, then add a new `features/ledger` frontend route that queries the summary view initially and active row views on demand. Preserve raw imported tables by keeping all ledger writes out of v1 and by displaying source trace plus raw values for verification.

**Tech Stack:** Supabase SQL/RLS views, React + Vite + TypeScript, React Router, TanStack Query, Supabase JS, Vitest, existing CSS in `apps/crm-web/src/styles.css`.

---

## Scope

Implement:

- `/ledger` route.
- Sidebar `Ledger` nav item.
- Read-only ledger summary and row tabs.
- Selected-unit ledger detail panel.
- Read-only SQL views:
  - `ledger_unit_summaries`
  - `ledger_demand_rows`
  - `ledger_receipt_rows`
  - `ledger_payment_plan_rows`
- Tests for migration view declarations and frontend filtering helpers.

Do not implement:

- Ledger editing.
- Receipt corrections.
- Export/download.
- New raw imports.
- Version-history UI.
- Collection, legal, construction, or management dashboard workflows.

---

## File Structure

Create:

- `migrations/004_ledger_read_views.sql`
  - Read-only ledger summary and row views.

- `apps/crm-web/src/features/ledger/types.ts`
  - Ledger summary, row, tab, filter, and detail types.

- `apps/crm-web/src/features/ledger/filtering.ts`
  - Pure helpers for search/filter/pagination inputs.

- `apps/crm-web/src/features/ledger/filtering.test.ts`
  - Tests for ledger filtering and balance-band behavior.

- `apps/crm-web/src/features/ledger/api.ts`
  - Supabase query hooks for ledger views and selected-unit detail.

- `apps/crm-web/src/features/ledger/LedgerPage.tsx`
  - Route-level page.

- `apps/crm-web/src/features/ledger/LedgerSummaryTable.tsx`
  - Unit-level summary table.

- `apps/crm-web/src/features/ledger/LedgerRowsTable.tsx`
  - Shared row table for Demands, Receipts, and Payment Plan.

- `apps/crm-web/src/features/ledger/LedgerUnitPanel.tsx`
  - Selected-unit detail panel.

- `apps/crm-web/src/features/units/ledgerColumns.tsx`
  - Shared demand, receipt, and payment-plan column definitions reused by Unit Detail and Ledger Page.

Modify:

- `tests/test_migration_sql.py`
  - Assert the new ledger views are security-invoker read views and do not use service-role behavior.

- `apps/crm-web/src/features/units/UnitDetail.tsx`
  - Import shared ledger columns instead of owning local column definitions.

- `apps/crm-web/src/App.tsx`
  - Add `/ledger` route.

- `apps/crm-web/src/features/layout/AppShell.tsx`
  - Add Ledger sidebar item.

- `apps/crm-web/src/styles.css`
  - Add Ledger page layout and table styles, following current CRM density.

---

### Task 1: Add Migration Tests For Ledger Read Views

**Files:**

- Modify: `tests/test_migration_sql.py`

- [ ] **Step 1: Add a failing test for migration `004`**

Add this test method to `MigrationSqlTests`:

```python
    def test_ledger_read_views_are_security_invoker(self):
        sql = (BASE_DIR / "migrations" / "004_ledger_read_views.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        for view in [
            "ledger_unit_summaries",
            "ledger_demand_rows",
            "ledger_receipt_rows",
            "ledger_payment_plan_rows",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertNotIn("service_role", normalized)
        self.assertNotIn("insert into public.demand_lines", normalized)
        self.assertNotIn("update public.receipt_lines", normalized)
        self.assertNotIn("delete from public.payment_plan_milestones", normalized)
```

- [ ] **Step 2: Run the failing Python test**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project"
.\.venv\Scripts\python.exe -m unittest tests.test_migration_sql.MigrationSqlTests.test_ledger_read_views_are_security_invoker
```

Expected:

- The test fails because `migrations/004_ledger_read_views.sql` does not exist yet.

---

### Task 2: Create Ledger Read Views

**Files:**

- Create: `migrations/004_ledger_read_views.sql`

- [ ] **Step 1: Create the migration file**

Create `migrations/004_ledger_read_views.sql`:

```sql
-- Read-only ledger surfaces for the dedicated Ledger page.
-- Imported ledger tables remain the source of truth and are not mutated here.

create or replace view public.ledger_unit_summaries
with (security_invoker = true)
as
select
    u.id,
    u.import_batch_id,
    u.unit_id,
    u.tower,
    u.floor_raw,
    u.raw_flat_no,
    u.unit_type_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.super_area_sq_ft,
    u.total_due_with_tax,
    u.amount_received_with_tax,
    u.balance_amount,
    u.source_file,
    u.source_sheet,
    u.source_row,
    u.imported_at,
    coalesce(demand_rows.row_count, 0)::integer as demand_row_count,
    demand_rows.latest_demand_date,
    coalesce(demand_rows.demand_total, 0)::numeric(14, 2) as demand_total,
    coalesce(receipt_rows.row_count, 0)::integer as receipt_row_count,
    receipt_rows.latest_receipt_date,
    coalesce(receipt_rows.receipt_debit_total, 0)::numeric(14, 2) as receipt_debit_total,
    coalesce(receipt_rows.receipt_credit_total, 0)::numeric(14, 2) as receipt_credit_total,
    coalesce(payment_plan_rows.row_count, 0)::integer as payment_plan_row_count,
    coalesce(payment_plan_rows.payment_plan_due_total, 0)::numeric(14, 2) as payment_plan_due_total,
    coalesce(issue_rows.open_issue_count, 0)::integer as open_issue_count
from public.effective_units u
left join (
    select
        unit_id,
        count(*) as row_count,
        max(demand_date) as latest_demand_date,
        sum(coalesce(demand_amount, 0)) as demand_total
    from public.demand_lines
    group by unit_id
) demand_rows on demand_rows.unit_id = u.unit_id
left join (
    select
        unit_id,
        count(*) as row_count,
        max(receipt_date) as latest_receipt_date,
        sum(coalesce(debit_amount, 0)) as receipt_debit_total,
        sum(coalesce(credit_amount, 0)) as receipt_credit_total
    from public.receipt_lines
    group by unit_id
) receipt_rows on receipt_rows.unit_id = u.unit_id
left join (
    select
        unit_id,
        count(*) as row_count,
        sum(coalesce(due_amount, 0)) as payment_plan_due_total
    from public.payment_plan_milestones
    group by unit_id
) payment_plan_rows on payment_plan_rows.unit_id = u.unit_id
left join (
    select
        unit_id,
        count(*) filter (where status = 'open') as open_issue_count
    from public.import_issues
    where unit_id is not null
    group by unit_id
) issue_rows on issue_rows.unit_id = u.unit_id;

create or replace view public.ledger_demand_rows
with (security_invoker = true)
as
select
    d.id,
    d.import_batch_id,
    d.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.balance_amount,
    d.sequence_no,
    d.section_raw,
    d.demand_date,
    d.demand_amount,
    d.raw_values,
    d.source_file,
    d.source_sheet,
    d.source_row,
    d.imported_at
from public.demand_lines d
join public.effective_units u on u.unit_id = d.unit_id;

create or replace view public.ledger_receipt_rows
with (security_invoker = true)
as
select
    r.id,
    r.import_batch_id,
    r.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.balance_amount,
    r.sequence_no,
    r.receipt_date,
    r.receipt_no_raw,
    r.debit_amount,
    r.credit_amount,
    r.raw_values,
    r.source_file,
    r.source_sheet,
    r.source_row,
    r.imported_at
from public.receipt_lines r
join public.effective_units u on u.unit_id = r.unit_id;

create or replace view public.ledger_payment_plan_rows
with (security_invoker = true)
as
select
    p.id,
    p.import_batch_id,
    p.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.balance_amount,
    p.sequence_no,
    p.milestone_raw,
    p.milestone_bucket,
    p.due_percent,
    p.due_amount,
    p.raw_values,
    p.source_file,
    p.source_sheet,
    p.source_row,
    p.imported_at
from public.payment_plan_milestones p
join public.effective_units u on u.unit_id = p.unit_id;

grant select on public.ledger_unit_summaries to authenticated;
grant select on public.ledger_demand_rows to authenticated;
grant select on public.ledger_receipt_rows to authenticated;
grant select on public.ledger_payment_plan_rows to authenticated;

comment on view public.ledger_unit_summaries is
    'Read-only unit-level ledger summary for the CRM Ledger page. Imported source rows remain unchanged.';
comment on view public.ledger_demand_rows is
    'Read-only demand rows enriched with unit context for the CRM Ledger page.';
comment on view public.ledger_receipt_rows is
    'Read-only receipt rows enriched with unit context for the CRM Ledger page.';
comment on view public.ledger_payment_plan_rows is
    'Read-only payment-plan rows enriched with unit context for the CRM Ledger page.';
```

- [ ] **Step 2: Run migration SQL tests**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project"
.\.venv\Scripts\python.exe -m unittest tests.test_migration_sql
```

Expected:

- All migration SQL tests pass.

---

### Task 3: Add Ledger Types And Filtering Helpers

**Files:**

- Create: `apps/crm-web/src/features/ledger/types.ts`
- Create: `apps/crm-web/src/features/ledger/filtering.ts`
- Create: `apps/crm-web/src/features/ledger/filtering.test.ts`

- [ ] **Step 1: Create ledger types**

Create `types.ts`:

```ts
export type LedgerTab = "summary" | "demands" | "receipts" | "paymentPlan";

export type BalanceBand = "all" | "positive" | "negative" | "zeroOrBlank";

export type LedgerFilters = {
  search: string;
  tower: string;
  status: string;
  funding: string;
  balanceBand: BalanceBand;
};

export type LedgerUnitSummary = {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  raw_flat_no: string | null;
  unit_type_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  super_area_sq_ft: number | null;
  total_due_with_tax: number | null;
  amount_received_with_tax: number | null;
  balance_amount: number | null;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
  demand_row_count: number;
  latest_demand_date: string | null;
  demand_total: number | null;
  receipt_row_count: number;
  latest_receipt_date: string | null;
  receipt_debit_total: number | null;
  receipt_credit_total: number | null;
  payment_plan_row_count: number;
  payment_plan_due_total: number | null;
  open_issue_count: number;
};

export type LedgerDemandRow = {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  balance_amount: number | null;
  sequence_no: number;
  section_raw: string | null;
  demand_date: string | null;
  demand_amount: number | null;
  raw_values: Record<string, unknown>;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
};

export type LedgerReceiptRow = {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  balance_amount: number | null;
  sequence_no: number;
  receipt_date: string | null;
  receipt_no_raw: string | null;
  debit_amount: number | null;
  credit_amount: number | null;
  raw_values: Record<string, unknown>;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
};

export type LedgerPaymentPlanRow = {
  id: string;
  import_batch_id: string | null;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  current_status_raw: string | null;
  status_bucket: string | null;
  funding_raw: string | null;
  funding_bucket: string | null;
  balance_amount: number | null;
  sequence_no: number;
  milestone_raw: string;
  milestone_bucket: string | null;
  due_percent: number | null;
  due_amount: number | null;
  raw_values: Record<string, unknown>;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
};

export type LedgerRow = LedgerDemandRow | LedgerReceiptRow | LedgerPaymentPlanRow;
```

- [ ] **Step 2: Create filtering helper tests**

Create `filtering.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { filterLedgerRows, filterLedgerSummaries, ledgerTabLabel, paginateLedgerRows } from "./filtering";
import type { LedgerDemandRow, LedgerUnitSummary } from "./types";

const summaries: LedgerUnitSummary[] = [
  {
    id: "1",
    import_batch_id: "batch",
    unit_id: "K2-1203A",
    tower: "K2",
    floor_raw: "12",
    raw_flat_no: "1203A",
    unit_type_raw: "3 BHK",
    current_status_raw: "Booked (Active)",
    status_bucket: "active",
    funding_raw: "HDFC Bank",
    funding_bucket: "home_loan",
    super_area_sq_ft: 1685,
    total_due_with_tax: 1000,
    amount_received_with_tax: 700,
    balance_amount: 300,
    source_file: "ledger.xlsm",
    source_sheet: "K2-1203A",
    source_row: 42,
    imported_at: "2026-07-01T00:00:00Z",
    demand_row_count: 2,
    latest_demand_date: "2026-06-01",
    demand_total: 1000,
    receipt_row_count: 1,
    latest_receipt_date: "2026-06-02",
    receipt_debit_total: 0,
    receipt_credit_total: 700,
    payment_plan_row_count: 3,
    payment_plan_due_total: 1000,
    open_issue_count: 0,
  },
  {
    id: "2",
    import_batch_id: "batch",
    unit_id: "K5-0202",
    tower: "K5",
    floor_raw: "2",
    raw_flat_no: "0202",
    unit_type_raw: "2 BHK",
    current_status_raw: "Unsold",
    status_bucket: "unsold",
    funding_raw: null,
    funding_bucket: null,
    super_area_sq_ft: 1180,
    total_due_with_tax: null,
    amount_received_with_tax: null,
    balance_amount: 0,
    source_file: "ledger.xlsm",
    source_sheet: "K5-0202",
    source_row: 18,
    imported_at: "2026-07-01T00:00:00Z",
    demand_row_count: 0,
    latest_demand_date: null,
    demand_total: 0,
    receipt_row_count: 0,
    latest_receipt_date: null,
    receipt_debit_total: 0,
    receipt_credit_total: 0,
    payment_plan_row_count: 0,
    payment_plan_due_total: 0,
    open_issue_count: 1,
  },
];

const demandRows: LedgerDemandRow[] = [
  {
    id: "d1",
    import_batch_id: "batch",
    unit_id: "K2-1203A",
    tower: "K2",
    floor_raw: "12",
    current_status_raw: "Booked (Active)",
    status_bucket: "active",
    funding_raw: "HDFC Bank",
    funding_bucket: "home_loan",
    balance_amount: 300,
    sequence_no: 1,
    section_raw: "BASIC",
    demand_date: "2026-06-01",
    demand_amount: 1000,
    raw_values: { c1: "BASIC", c9: 1000 },
    source_file: "ledger.xlsm",
    source_sheet: "K2-1203A",
    source_row: 88,
    imported_at: "2026-07-01T00:00:00Z",
  },
];

const baseFilters = {
  search: "",
  tower: "all",
  status: "all",
  funding: "all",
  balanceBand: "all" as const,
};

describe("ledger filtering", () => {
  it("filters summaries by search, tower, status, funding, and balance band", () => {
    const result = filterLedgerSummaries(summaries, {
      ...baseFilters,
      search: "1203",
      tower: "K2",
      status: "active",
      funding: "home_loan",
      balanceBand: "positive",
    });

    expect(result.map((row) => row.unit_id)).toEqual(["K2-1203A"]);
  });

  it("keeps zero and blank balances together", () => {
    expect(
      filterLedgerSummaries(summaries, { ...baseFilters, balanceBand: "zeroOrBlank" }).map(
        (row) => row.unit_id,
      ),
    ).toEqual(["K5-0202"]);
  });

  it("searches row raw values", () => {
    expect(filterLedgerRows(demandRows, { ...baseFilters, search: "basic" }).map((row) => row.id)).toEqual([
      "d1",
    ]);
  });

  it("paginates ledger rows", () => {
    expect(paginateLedgerRows(summaries, 1, 1).map((row) => row.unit_id)).toEqual(["K2-1203A"]);
    expect(paginateLedgerRows(summaries, 1, "all").map((row) => row.unit_id)).toEqual([
      "K2-1203A",
      "K5-0202",
    ]);
  });

  it("labels tabs", () => {
    expect(ledgerTabLabel("summary")).toBe("Summary");
    expect(ledgerTabLabel("paymentPlan")).toBe("Payment Plan");
  });
});
```

- [ ] **Step 3: Create filtering helpers**

Create `filtering.ts`:

```ts
import type { PageSize } from "../units/filtering";
import type { LedgerFilters, LedgerRow, LedgerTab, LedgerUnitSummary } from "./types";

export function filterLedgerSummaries(rows: LedgerUnitSummary[], filters: LedgerFilters) {
  return rows.filter((row) => matchesCommonFilters(row, filters) && matchesSummarySearch(row, filters.search));
}

export function filterLedgerRows<T extends LedgerRow>(rows: T[], filters: LedgerFilters) {
  return rows.filter((row) => matchesCommonFilters(row, filters) && matchesRowSearch(row, filters.search));
}

export function paginateLedgerRows<T>(rows: T[], page: number, pageSize: PageSize) {
  if (pageSize === "all") return rows;
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}

export function ledgerTabLabel(tab: LedgerTab) {
  if (tab === "paymentPlan") return "Payment Plan";
  return tab.charAt(0).toUpperCase() + tab.slice(1);
}

function matchesCommonFilters(
  row: {
    tower: string;
    status_bucket: string | null;
    funding_bucket: string | null;
    funding_raw: string | null;
    balance_amount: number | null;
  },
  filters: LedgerFilters,
) {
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

  const commonValues = [
    row.unit_id,
    row.tower,
    row.floor_raw,
    row.current_status_raw,
    row.status_bucket,
    row.funding_raw,
    row.funding_bucket,
    row.source_file,
    row.source_sheet,
    JSON.stringify(row.raw_values ?? {}),
  ];

  if ("section_raw" in row) commonValues.push(row.section_raw, row.demand_date);
  if ("receipt_no_raw" in row) commonValues.push(row.receipt_no_raw, row.receipt_date);
  if ("milestone_raw" in row) commonValues.push(row.milestone_raw, row.milestone_bucket);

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
```

- [ ] **Step 4: Run frontend helper tests**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm test -- filtering.test.ts
```

Expected:

- Existing unit filtering tests and new ledger filtering tests pass.

---

### Task 4: Add Ledger API Hooks

**Files:**

- Create: `apps/crm-web/src/features/ledger/api.ts`

- [ ] **Step 1: Create ledger API hooks**

Create `api.ts`:

```ts
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { UnitDetailData } from "../units/api";
import { useUnitDetail } from "../units/api";
import type { AppRole } from "../../lib/roles";
import type {
  LedgerDemandRow,
  LedgerPaymentPlanRow,
  LedgerReceiptRow,
  LedgerTab,
  LedgerUnitSummary,
} from "./types";

export function useLedgerSummaries() {
  return useQuery({
    queryKey: ["ledger", "summary"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ledger_unit_summaries")
        .select("*")
        .order("tower", { ascending: true })
        .order("unit_id", { ascending: true });

      if (error) throw error;
      return (data ?? []) as LedgerUnitSummary[];
    },
  });
}

export function useLedgerRows(tab: LedgerTab) {
  return useQuery({
    queryKey: ["ledger", tab],
    enabled: tab !== "summary",
    queryFn: async () => {
      const table = tableForTab(tab);
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order("tower", { ascending: true })
        .order("unit_id", { ascending: true })
        .order("sequence_no", { ascending: true });

      if (error) throw error;
      if (tab === "demands") return (data ?? []) as LedgerDemandRow[];
      if (tab === "receipts") return (data ?? []) as LedgerReceiptRow[];
      return (data ?? []) as LedgerPaymentPlanRow[];
    },
  });
}

export function useLedgerUnitDetail(unitId: string | null, role: AppRole | null | undefined) {
  return useUnitDetail(unitId, role) as ReturnType<typeof useUnitDetail> & { data?: UnitDetailData };
}

function tableForTab(tab: LedgerTab) {
  if (tab === "demands") return "ledger_demand_rows";
  if (tab === "receipts") return "ledger_receipt_rows";
  if (tab === "paymentPlan") return "ledger_payment_plan_rows";
  throw new Error(`No ledger row table for tab ${tab}`);
}
```

- [ ] **Step 2: Run typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
```

Expected:

- TypeScript passes, or only exposes import/export issues to fix in the next task.

---

### Task 5: Build Ledger Tables And Detail Panel

**Files:**

- Create: `apps/crm-web/src/features/units/ledgerColumns.tsx`
- Modify: `apps/crm-web/src/features/units/UnitDetail.tsx`
- Create: `apps/crm-web/src/features/ledger/LedgerSummaryTable.tsx`
- Create: `apps/crm-web/src/features/ledger/LedgerRowsTable.tsx`
- Create: `apps/crm-web/src/features/ledger/LedgerUnitPanel.tsx`

- [ ] **Step 1: Extract shared Unit Detail ledger columns**

Create `apps/crm-web/src/features/units/ledgerColumns.tsx`:

```tsx
import { compactText, formatCurrency, formatDate, formatPercent } from "../../lib/format";
import type { LedgerColumn } from "./LedgerMiniTable";
import {
  formatRawValues,
  paymentPlanBucketLabel,
  paymentPlanDueAmount,
  paymentPlanDuePercent,
} from "./ledger";
import type { DemandLine, PaymentPlanMilestone, ReceiptLine } from "./types";

export const demandColumns: Array<LedgerColumn<DemandLine>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "section", header: "Section", render: (row) => compactText(row.section_raw) },
  { key: "date", header: "Demand Date", render: (row) => formatDate(row.demand_date) },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (row) => formatCurrency(row.demand_amount),
  },
  { key: "source", header: "Source", className: "ledger-source-cell", render: (row) => ledgerSource(row) },
  {
    key: "raw",
    header: "Source Values",
    className: "ledger-source-values-cell",
    render: (row) => formatRawValues(row.raw_values),
  },
];

export const receiptColumns: Array<LedgerColumn<ReceiptLine>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "date", header: "Receipt Date", render: (row) => formatDate(row.receipt_date) },
  { key: "number", header: "Receipt No.", render: (row) => compactText(row.receipt_no_raw) },
  {
    key: "debit",
    header: "Debit",
    align: "right",
    render: (row) => formatCurrency(row.debit_amount),
  },
  {
    key: "credit",
    header: "Credit",
    align: "right",
    render: (row) => formatCurrency(row.credit_amount),
  },
  { key: "source", header: "Source", className: "ledger-source-cell", render: (row) => ledgerSource(row) },
  {
    key: "raw",
    header: "Source Values",
    className: "ledger-source-values-cell",
    render: (row) => formatRawValues(row.raw_values),
  },
];

export const paymentPlanColumns: Array<LedgerColumn<PaymentPlanMilestone>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "milestone", header: "Milestone", render: (row) => row.milestone_raw },
  { key: "bucket", header: "Bucket", render: (row) => paymentPlanBucketLabel(row) },
  {
    key: "percent",
    header: "Due %",
    align: "right",
    render: (row) => formatPercent(paymentPlanDuePercent(row)),
  },
  {
    key: "amount",
    header: "Due Amount",
    align: "right",
    render: (row) => formatCurrency(paymentPlanDueAmount(row)),
  },
  { key: "source", header: "Source", className: "ledger-source-cell", render: (row) => ledgerSource(row) },
  {
    key: "raw",
    header: "Source Values",
    className: "ledger-source-values-cell",
    render: (row) => formatRawValues(row.raw_values),
  },
];

function ledgerSource(row: { source_file: string; source_sheet: string; source_row: number | null }) {
  const rowLabel = row.source_row ? `row ${row.source_row}` : "row -";
  return `${row.source_file} / ${row.source_sheet} / ${rowLabel}`;
}
```

- [ ] **Step 2: Update `UnitDetail.tsx` to import shared columns**

Add this import:

```ts
import { demandColumns, paymentPlanColumns, receiptColumns } from "./ledgerColumns";
```

Remove these local definitions from `UnitDetail.tsx`:

```ts
const demandColumns: Array<LedgerColumn<DemandLine>> = [...]
const receiptColumns: Array<LedgerColumn<ReceiptLine>> = [...]
const paymentPlanColumns: Array<LedgerColumn<PaymentPlanMilestone>> = [...]
function ledgerSource(...)
```

Remove unused imports left behind by that deletion:

```ts
import { LedgerMiniTable, type LedgerColumn } from "./LedgerMiniTable";
```

Replace it with:

```ts
import { LedgerMiniTable } from "./LedgerMiniTable";
```

Remove these unused type imports from the `./types` import list:

```ts
DemandLine,
PaymentPlanMilestone,
ReceiptLine,
```

- [ ] **Step 3: Create summary table**

Create `LedgerSummaryTable.tsx`:

```tsx
import { compactText, formatCurrency, formatDate, formatNumber } from "../../lib/format";
import { statusLabel, subStatusLabel } from "../units/ledger";
import { StatusBadge } from "../units/StatusBadge";
import type { LedgerUnitSummary } from "./types";

type LedgerSummaryTableProps = {
  rows: LedgerUnitSummary[];
  selectedUnitId: string | null;
  onSelect: (unitId: string) => void;
};

export function LedgerSummaryTable({ rows, selectedUnitId, onSelect }: LedgerSummaryTableProps) {
  if (!rows.length) return <div className="loading-block">No ledger units match the current filters</div>;

  return (
    <div className="table-shell ledger-table-shell">
      <table className="unit-table ledger-summary-table">
        <thead>
          <tr>
            <th>Unit</th>
            <th>Tower</th>
            <th>Status</th>
            <th>Sub-status</th>
            <th>Funding</th>
            <th className="numeric">Super Area</th>
            <th className="numeric">Demand</th>
            <th className="numeric">Receipts</th>
            <th className="numeric">Balance</th>
            <th className="numeric">Plan Rows</th>
            <th>Latest Receipt</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.unit_id}
              className={row.unit_id === selectedUnitId ? "selected" : undefined}
              onClick={() => onSelect(row.unit_id)}
            >
              <td className="strong">{row.unit_id}</td>
              <td>{row.tower}</td>
              <td>
                <StatusBadge value={statusLabel(row.status_bucket)} />
              </td>
              <td className="sub-status-cell">{subStatusLabel(row.current_status_raw)}</td>
              <td>{compactText(row.funding_raw)}</td>
              <td className="numeric">{formatNumber(row.super_area_sq_ft, " sq.ft.")}</td>
              <td className="numeric">
                {formatCurrency(row.demand_total)}
                <span className="ledger-row-count">{row.demand_row_count} rows</span>
              </td>
              <td className="numeric">
                {formatCurrency(row.receipt_credit_total)}
                <span className="ledger-row-count">{row.receipt_row_count} rows</span>
              </td>
              <td className="numeric">{formatCurrency(row.balance_amount)}</td>
              <td className="numeric">{row.payment_plan_row_count}</td>
              <td>{formatDate(row.latest_receipt_date)}</td>
              <td className="ledger-source-compact">{row.source_sheet}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 4: Create shared ledger row table**

Create `LedgerRowsTable.tsx`:

```tsx
import { compactText, formatCurrency, formatDate, formatPercent } from "../../lib/format";
import {
  formatRawValues,
  paymentPlanBucketLabel,
  paymentPlanDueAmount,
  paymentPlanDuePercent,
  statusLabel,
} from "../units/ledger";
import { StatusBadge } from "../units/StatusBadge";
import type { LedgerDemandRow, LedgerPaymentPlanRow, LedgerReceiptRow, LedgerTab } from "./types";

type LedgerRowsTableProps = {
  tab: Exclude<LedgerTab, "summary">;
  rows: Array<LedgerDemandRow | LedgerReceiptRow | LedgerPaymentPlanRow>;
  selectedUnitId: string | null;
  onSelectUnit: (unitId: string) => void;
};

export function LedgerRowsTable({ tab, rows, selectedUnitId, onSelectUnit }: LedgerRowsTableProps) {
  if (!rows.length) return <div className="loading-block">No ledger rows match the current filters</div>;

  return (
    <div className="table-shell ledger-table-shell">
      <table className="unit-table ledger-row-table">
        <thead>
          <tr>
            <th>Unit</th>
            <th>Tower</th>
            <th>Status</th>
            <th className="numeric">#</th>
            {tab === "demands" ? <DemandHeader /> : null}
            {tab === "receipts" ? <ReceiptHeader /> : null}
            {tab === "paymentPlan" ? <PaymentPlanHeader /> : null}
            <th>Source</th>
            <th>Raw Values</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={row.unit_id === selectedUnitId ? "selected" : undefined}
              onClick={() => onSelectUnit(row.unit_id)}
            >
              <td className="strong">{row.unit_id}</td>
              <td>{row.tower}</td>
              <td>
                <StatusBadge value={statusLabel(row.status_bucket)} />
              </td>
              <td className="numeric">{row.sequence_no}</td>
              {tab === "demands" ? <DemandCells row={row as LedgerDemandRow} /> : null}
              {tab === "receipts" ? <ReceiptCells row={row as LedgerReceiptRow} /> : null}
              {tab === "paymentPlan" ? <PaymentPlanCells row={row as LedgerPaymentPlanRow} /> : null}
              <td className="ledger-source-cell">{ledgerSource(row)}</td>
              <td className="ledger-source-values-cell">{formatRawValues(row.raw_values)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DemandHeader() {
  return (
    <>
      <th>Section</th>
      <th>Demand Date</th>
      <th className="numeric">Amount</th>
    </>
  );
}

function DemandCells({ row }: { row: LedgerDemandRow }) {
  return (
    <>
      <td>{compactText(row.section_raw)}</td>
      <td>{formatDate(row.demand_date)}</td>
      <td className="numeric">{formatCurrency(row.demand_amount)}</td>
    </>
  );
}

function ReceiptHeader() {
  return (
    <>
      <th>Receipt Date</th>
      <th>Receipt No.</th>
      <th className="numeric">Debit</th>
      <th className="numeric">Credit</th>
    </>
  );
}

function ReceiptCells({ row }: { row: LedgerReceiptRow }) {
  return (
    <>
      <td>{formatDate(row.receipt_date)}</td>
      <td>{compactText(row.receipt_no_raw)}</td>
      <td className="numeric">{formatCurrency(row.debit_amount)}</td>
      <td className="numeric">{formatCurrency(row.credit_amount)}</td>
    </>
  );
}

function PaymentPlanHeader() {
  return (
    <>
      <th>Milestone</th>
      <th>Bucket</th>
      <th className="numeric">Due %</th>
      <th className="numeric">Due Amount</th>
    </>
  );
}

function PaymentPlanCells({ row }: { row: LedgerPaymentPlanRow }) {
  return (
    <>
      <td className="ledger-source-values-cell">{row.milestone_raw}</td>
      <td>{paymentPlanBucketLabel(row)}</td>
      <td className="numeric">{formatPercent(paymentPlanDuePercent(row))}</td>
      <td className="numeric">{formatCurrency(paymentPlanDueAmount(row))}</td>
    </>
  );
}

function ledgerSource(row: { source_file: string; source_sheet: string; source_row: number | null }) {
  const sourceRow = row.source_row ? `row ${row.source_row}` : "row -";
  return `${row.source_file} / ${row.source_sheet} / ${sourceRow}`;
}
```

- [ ] **Step 5: Create selected-unit panel**

Create `LedgerUnitPanel.tsx`:

```tsx
import { RefreshCw } from "lucide-react";
import type { AppRole } from "../../lib/roles";
import { compactText, formatCurrency, formatNumber } from "../../lib/format";
import { ExpandableSection } from "../units/ExpandableSection";
import { SourceTraceBlock } from "../units/SourceTraceBlock";
import {
  ledgerTotal,
  paymentPlanDueAmount,
  statusLabel,
} from "../units/ledger";
import { demandColumns, paymentPlanColumns, receiptColumns } from "../units/ledgerColumns";
import { LedgerMiniTable } from "../units/LedgerMiniTable";
import { StatusBadge } from "../units/StatusBadge";
import { useLedgerUnitDetail } from "./api";
import type { LedgerUnitSummary } from "./types";

type LedgerUnitPanelProps = {
  unit: LedgerUnitSummary | null;
  role: AppRole;
};

export function LedgerUnitPanel({ unit, role }: LedgerUnitPanelProps) {
  const detail = useLedgerUnitDetail(unit?.unit_id ?? null, role);

  if (!unit) {
    return (
      <aside className="ledger-unit-panel empty">
        <h2>Select a ledger row</h2>
        <p>Choose a unit or ledger row to inspect its imported source data.</p>
      </aside>
    );
  }

  const demandTotal = ledgerTotal(detail.data?.demands ?? [], "demand_amount");
  const receiptTotal = ledgerTotal(detail.data?.receipts ?? [], "credit_amount");
  const paymentPlanTotal = (detail.data?.paymentPlan ?? []).reduce(
    (sum, row) => sum + (paymentPlanDueAmount(row) ?? 0),
    0,
  );

  return (
    <aside className="ledger-unit-panel">
      <header className="detail-header">
        <div>
          <div className="title-row">
            <h2>{unit.unit_id}</h2>
            <StatusBadge value={statusLabel(unit.status_bucket)} />
          </div>
          <p>
            Tower {unit.tower} · Floor {compactText(unit.floor_raw)} · {formatNumber(unit.super_area_sq_ft, " sq.ft.")}
          </p>
        </div>
      </header>

      {detail.isLoading ? (
        <div className="loading-block">
          <RefreshCw className="spin" size={18} />
          Loading ledger detail
        </div>
      ) : detail.error ? (
        <div className="form-error">{detail.error.message}</div>
      ) : (
        <>
          <section className="metric-grid ledger-panel-metrics">
            <div className="metric-card red">
              <span>Demand</span>
              <strong>{formatCurrency(demandTotal)}</strong>
            </div>
            <div className="metric-card blue">
              <span>Receipts</span>
              <strong>{formatCurrency(receiptTotal)}</strong>
            </div>
            <div className="metric-card green">
              <span>Balance</span>
              <strong>{formatCurrency(unit.balance_amount)}</strong>
            </div>
            <div className="metric-card amber">
              <span>Plan</span>
              <strong>{formatCurrency(paymentPlanTotal)}</strong>
            </div>
          </section>

          <section className="ledger-sections">
            <ExpandableSection
              title="Demands"
              count={detail.data?.demands.length ?? 0}
              totalLabel={`Total ${formatCurrency(demandTotal)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.demands ?? []}
                columns={demandColumns}
                emptyText="No demand rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
            <ExpandableSection
              title="Receipts"
              count={detail.data?.receipts.length ?? 0}
              totalLabel={`Total ${formatCurrency(receiptTotal)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.receipts ?? []}
                columns={receiptColumns}
                emptyText="No receipt rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
            <ExpandableSection
              title="Payment Plan"
              count={detail.data?.paymentPlan.length ?? 0}
              totalLabel={`Total ${formatCurrency(paymentPlanTotal)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.paymentPlan ?? []}
                columns={paymentPlanColumns}
                emptyText="No payment plan rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
          </section>

          <SourceTraceBlock unit={unit} />
        </>
      )}
    </aside>
  );
}
```

- [ ] **Step 6: Run typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
```

Expected:

- TypeScript passes after the shared column extraction is complete.

---

### Task 6: Build The Ledger Page

**Files:**

- Create: `apps/crm-web/src/features/ledger/LedgerPage.tsx`

- [ ] **Step 1: Create the route page**

Create `LedgerPage.tsx`:

```tsx
import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Filter, Menu, Search } from "lucide-react";
import type { PageSize } from "../units/filtering";
import { pageCountForSize, pageSizeLabel, ledgerTotal } from "../units/ledger";
import { formatCurrency } from "../../lib/format";
import type { AppProfile } from "../auth/profile";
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
import type { LedgerFilters, LedgerTab, LedgerUnitSummary } from "./types";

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

  const filteredSummaries = useMemo(
    () => filterLedgerSummaries(summaries.data ?? [], filters),
    [summaries.data, filters],
  );

  const filteredRows = useMemo(
    () => filterLedgerRows((activeRows.data ?? []) as never[], filters),
    [activeRows.data, filters],
  );

  const activeTableRows = activeTab === "summary" ? filteredSummaries : filteredRows;
  const pageCount = pageCountForSize(activeTableRows.length, pageSize);
  const activePage = pageSize === "all" ? 1 : Math.min(Math.max(1, page), pageCount);
  const pagedRows = useMemo(
    () => paginateLedgerRows(activeTableRows, activePage, pageSize),
    [activeTableRows, activePage, pageSize],
  );

  const selectedUnit = useMemo(
    () =>
      (summaries.data ?? []).find((unit) => unit.unit_id === selectedUnitId) ??
      filteredSummaries[0] ??
      null,
    [filteredSummaries, selectedUnitId, summaries.data],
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
                {filteredSummaries.length} units · demand {formatCurrency(totals.demand)} · receipts{" "}
                {formatCurrency(totals.receipts)} · balance {formatCurrency(totals.balance)}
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

          <div className="filters">
            <Filter size={15} />
            <select value={filters.balanceBand} onChange={(event) => setFilters((current) => ({ ...current, balanceBand: event.target.value as LedgerFilters["balanceBand"] }))}>
              <option value="all">All balances</option>
              <option value="positive">Positive balance</option>
              <option value="negative">Negative balance</option>
              <option value="zeroOrBlank">Zero or blank balance</option>
            </select>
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
              rows={pagedRows as LedgerUnitSummary[]}
              selectedUnitId={selectedUnit?.unit_id ?? null}
              onSelect={setSelectedUnitId}
            />
          ) : (
            <LedgerRowsTable
              tab={activeTab}
              rows={pagedRows as never[]}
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
            <span>
              Page {activePage} of {pageCount}
            </span>
          </div>
        </div>

        <LedgerUnitPanel unit={selectedUnit} role={profile.role} />
      </section>
    </main>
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
```

- [ ] **Step 2: Complete filters**

Replace the minimal balance-only filter row with existing `Select`-style controls for tower, status, and funding. Use `uniqueSorted` from `../units/filtering` over `summaries.data`.

- [ ] **Step 3: Add previous/next pagination controls**

Copy the previous/next button pattern from `UnitsPage.tsx` so page navigation works for all Ledger tabs.

- [ ] **Step 4: Run typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
```

Expected:

- TypeScript passes.

---

### Task 7: Wire Route And Sidebar Navigation

**Files:**

- Modify: `apps/crm-web/src/App.tsx`
- Modify: `apps/crm-web/src/features/layout/AppShell.tsx`

- [ ] **Step 1: Add Ledger route**

In `App.tsx`, import the page:

```ts
import { LedgerPage } from "./features/ledger/LedgerPage";
```

Add the route under `AppShell`:

```tsx
<Route path="/ledger" element={<LedgerPage />} />
```

- [ ] **Step 2: Add Ledger sidebar item**

Use the existing `FileText` icon already imported by `AppShell.tsx`. Add this item after Units:

```ts
  { label: "Ledger", path: "/ledger", icon: FileText },
```

- [ ] **Step 3: Run typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
```

Expected:

- TypeScript passes.

---

### Task 8: Add Ledger Page Styling

**Files:**

- Modify: `apps/crm-web/src/styles.css`

- [ ] **Step 1: Add desktop layout styles**

Append:

```css
.ledger-workspace {
  display: grid;
  grid-template-columns: minmax(720px, 1fr) minmax(390px, 0.42fr);
  min-height: calc(100vh - 64px);
}

.ledger-main-pane,
.ledger-unit-panel {
  min-width: 0;
  padding: 18px;
}

.ledger-main-pane {
  border-right: 1px solid #d9e1ec;
}

.ledger-unit-panel {
  overflow: auto;
  background: #ffffff;
}

.ledger-unit-panel.empty {
  display: grid;
  place-items: center;
  align-content: center;
  gap: 10px;
  color: #68778e;
  text-align: center;
}

.ledger-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0;
}

.ledger-tab {
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid #d4ddea;
  border-radius: 8px;
  color: #53627a;
  background: #ffffff;
  font-weight: 750;
}

.ledger-tab.active {
  color: #ffffff;
  border-color: #1f6feb;
  background: #1f6feb;
}

.ledger-table-shell {
  max-height: calc(100vh - 330px);
}

.ledger-summary-table,
.ledger-row-table {
  min-width: 1180px;
}

.ledger-row-count {
  display: block;
  color: #68778e;
  font-size: 11px;
  font-weight: 650;
}

.ledger-source-compact {
  max-width: 170px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ledger-panel-metrics {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
```

- [ ] **Step 2: Add responsive layout**

Inside `@media (max-width: 1180px)`, add:

```css
  .ledger-workspace {
    grid-template-columns: 1fr;
  }

  .ledger-main-pane {
    border-right: 0;
  }

  .ledger-unit-panel {
    border-top: 1px solid #d9e1ec;
  }
```

- [ ] **Step 3: Run build**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm build
```

Expected:

- Build passes.

---

### Task 9: Verification

**Files:**

- No new production edits expected.

- [ ] **Step 1: Run Python tests**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project"
.\.venv\Scripts\python.exe -m unittest discover
```

Expected:

- All Python tests pass.

- [ ] **Step 2: Run frontend tests**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm test
```

Expected:

- All Vitest tests pass.

- [ ] **Step 3: Run typecheck and build**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
pnpm build
```

Expected:

- TypeScript passes.
- Vite build passes.

- [ ] **Step 4: Run service-role scan**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project"
rg -n "service_role|SUPABASE_SERVICE|sk-[A-Za-z0-9]" apps\crm-web migrations
```

Expected:

- No matches.

- [ ] **Step 5: Manual browser QA**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm dev -- --port 5173
```

Then verify:

1. Open `http://127.0.0.1:5173/ledger`.
2. Confirm the Ledger sidebar link is active.
3. Confirm Summary loads unit rows and summary cards.
4. Search for `K2-1203A`.
5. Switch to Demands, Receipts, and Payment Plan tabs.
6. Select a row and confirm the detail panel changes to that unit.
7. Confirm source file, source sheet, source row, and raw values are visible.
8. Confirm there are no edit buttons or editable fields for demand, receipt, or payment-plan rows.
9. Log in as CRM staff and confirm ledger visibility without unmasked customer PII.

---

## Self-Review Notes

- The plan preserves imported raw tables by using read-only views and no ledger write actions.
- The role model is documented without adding v1 edit controls.
- The page has both cross-unit summaries and cross-unit row tabs.
- The implementation reuses existing Unit Detail ledger helpers.
- The plan includes migration, frontend, test, and browser verification tasks.
- The only known refinement during implementation is extracting Unit Detail ledger column definitions so the selected-unit panel does not duplicate them.
