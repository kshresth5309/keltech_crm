# Unit Detail Visibility v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every selected unit expose read-only Demands, Receipts, and Payment Plan data in expandable Unit Detail sections, while fixing Super Area, Status/Sub-status, row-count options, and Source Trace formatting.

**Architecture:** Keep this as a frontend-only slice over the existing Supabase imported tables and RLS policies. Add small unit-focused helpers/components under `apps/crm-web/src/features/units`, extend the existing `useUnitDetail` query to fetch `payment_plan_milestones`, and avoid ledger edits or database schema changes.

**Tech Stack:** React + Vite + TypeScript, Supabase JS, TanStack Query, Vitest, existing CSS in `apps/crm-web/src/styles.css`.

---

## Scope From Approved Spec

Implement:

- Unit Detail read-only expandable sections:
  - `Demands`
  - `Receipts`
  - `Payment Plan`
- Main unit table shows `Super Area`.
- Normalized/bucketed status is `Status`.
- Raw Excel status is `Sub-status`.
- Row-count options include `15`, `25`, `50`, `100`, and `All`.
- Source Trace is a wrapped evidence block.

Do not implement:

- Ledger editing.
- Receipt/accounting permissions.
- Database migrations.
- Collection, legal, construction, notification, or management dashboard modules.

---

## File Structure

Modify:

- `apps/crm-web/src/features/units/types.ts`
  - Add `PaymentPlanMilestone`.
  - Make detail data include payment plan rows.

- `apps/crm-web/src/features/units/api.ts`
  - Fetch full payment plan rows in `useUnitDetail`.

- `apps/crm-web/src/features/units/filtering.ts`
  - Support page size `"all"`.

- `apps/crm-web/src/features/units/filtering.test.ts`
  - Add tests for `"all"` pagination.

- `apps/crm-web/src/features/units/UnitTable.tsx`
  - Show Super Area.
  - Add Sub-status column.

- `apps/crm-web/src/features/units/UnitsPage.tsx`
  - Add page size `100` and `All`.
  - Handle `"all"` page size without pagination overflow.

- `apps/crm-web/src/features/units/UnitDetail.tsx`
  - Add expandable read-only ledger sections.
  - Replace source trace block.
  - Rename raw status display to Sub-status.

- `apps/crm-web/src/styles.css`
  - Add styles for expandable sections, mini ledger tables, source trace wrapping, and table sub-status.

Create:

- `apps/crm-web/src/features/units/ledger.ts`
  - Pure helper functions for totals and status labels.

- `apps/crm-web/src/features/units/ledger.test.ts`
  - Unit tests for helper functions.

- `apps/crm-web/src/features/units/ExpandableSection.tsx`
  - Reusable collapsible section component.

- `apps/crm-web/src/features/units/LedgerMiniTable.tsx`
  - Reusable read-only ledger table component.

- `apps/crm-web/src/features/units/SourceTraceBlock.tsx`
  - Wrapped source-trace display component.

---

### Task 1: Add Tests For Pagination And Ledger Helpers

**Files:**

- Modify: `apps/crm-web/src/features/units/filtering.test.ts`
- Create: `apps/crm-web/src/features/units/ledger.test.ts`

- [ ] **Step 1: Extend the pagination test before implementation**

Add this test inside the existing `describe("unit filtering", ...)` block in `filtering.test.ts`:

```ts
  it("returns every row when page size is all", () => {
    expect(paginateUnits(units, 1, "all").map((unit) => unit.unit_id)).toEqual([
      "K2-1203A",
      "K5-0202",
    ]);
    expect(paginateUnits(units, 3, "all").map((unit) => unit.unit_id)).toEqual([
      "K2-1203A",
      "K5-0202",
    ]);
  });
```

- [ ] **Step 2: Create failing ledger helper tests**

Create `apps/crm-web/src/features/units/ledger.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  ledgerTotal,
  pageCountForSize,
  pageSizeLabel,
  statusLabel,
  subStatusLabel,
} from "./ledger";

describe("ledger helpers", () => {
  it("sums nullable numeric fields", () => {
    expect(
      ledgerTotal(
        [
          { amount: 1000 },
          { amount: null },
          { amount: 250.5 },
        ],
        "amount",
      ),
    ).toBe(1250.5);
  });

  it("returns one page for all page size", () => {
    expect(pageCountForSize(360, "all")).toBe(1);
    expect(pageCountForSize(360, 100)).toBe(4);
    expect(pageCountForSize(0, 25)).toBe(1);
  });

  it("renders stable page size labels", () => {
    expect(pageSizeLabel(100)).toBe("100");
    expect(pageSizeLabel("all")).toBe("All");
  });

  it("separates normalized status and raw sub-status", () => {
    expect(statusLabel("active")).toBe("Active");
    expect(statusLabel(null)).toBe("-");
    expect(subStatusLabel("Booked (Active)")).toBe("Booked (Active)");
    expect(subStatusLabel(null)).toBe("-");
  });
});
```

- [ ] **Step 3: Run tests and confirm they fail**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm test
```

Expected:

- `filtering.test.ts` fails because `paginateUnits` does not accept `"all"` yet.
- `ledger.test.ts` fails because `ledger.ts` does not exist.

---

### Task 2: Implement Pagination And Ledger Helpers

**Files:**

- Modify: `apps/crm-web/src/features/units/filtering.ts`
- Create: `apps/crm-web/src/features/units/ledger.ts`

- [ ] **Step 1: Update `paginateUnits` to support `"all"`**

Replace the existing `paginateUnits` function in `filtering.ts` with:

```ts
export type PageSize = number | "all";

export function paginateUnits(units: UnitRow[], page: number, pageSize: PageSize) {
  if (pageSize === "all") return units;

  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return units.slice(start, start + pageSize);
}
```

- [ ] **Step 2: Create `ledger.ts`**

Create `apps/crm-web/src/features/units/ledger.ts`:

```ts
import type { PageSize } from "./filtering";

export function ledgerTotal<T extends Record<string, unknown>>(rows: T[], field: keyof T) {
  return rows.reduce((sum, row) => {
    const value = row[field];
    const numberValue = Number(value ?? 0);
    return Number.isFinite(numberValue) ? sum + numberValue : sum;
  }, 0);
}

export function pageCountForSize(totalRows: number, pageSize: PageSize) {
  if (pageSize === "all") return 1;
  return Math.max(1, Math.ceil(totalRows / pageSize));
}

export function pageSizeLabel(pageSize: PageSize) {
  return pageSize === "all" ? "All" : String(pageSize);
}

export function statusLabel(value: string | null | undefined) {
  return titleize(value) || "-";
}

export function subStatusLabel(value: string | null | undefined) {
  return value?.trim() || "-";
}

function titleize(value: string | null | undefined) {
  return value
    ?.trim()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
```

- [ ] **Step 3: Run helper tests**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm test
```

Expected:

- All frontend tests pass.

---

### Task 3: Extend Types And Supabase Detail Query

**Files:**

- Modify: `apps/crm-web/src/features/units/types.ts`
- Modify: `apps/crm-web/src/features/units/api.ts`

- [ ] **Step 1: Add the payment-plan type**

Add this type after `ReceiptLine` in `types.ts`:

```ts
export type PaymentPlanMilestone = {
  id: string;
  unit_id: string;
  sequence_no: number;
  milestone_raw: string;
  milestone_bucket: string | null;
  due_percent: number | null;
  due_amount: number | null;
  source_row: number | null;
};
```

- [ ] **Step 2: Import the type in `api.ts`**

Add `PaymentPlanMilestone` to the type import list in `api.ts`:

```ts
  PaymentPlanMilestone,
```

- [ ] **Step 3: Add payment plan rows to `UnitDetailData`**

Update `UnitDetailData` in `api.ts`:

```ts
export type UnitDetailData = {
  booking: BookingRow | null;
  loan: LoanRow | null;
  customer: CustomerPrivileged | CustomerRedacted | null;
  customerMode: "privileged" | "redacted";
  demands: DemandLine[];
  receipts: ReceiptLine[];
  paymentPlan: PaymentPlanMilestone[];
  remarks: OfficeRemark[];
  issues: ImportIssue[];
  issueReviews: IssueReview[];
};
```

- [ ] **Step 4: Fetch payment plan rows in the Promise list**

In `useUnitDetail`, add `paymentPlanResult` between `receiptResult` and `remarkResult`:

```ts
        paymentPlanResult,
```

Add this Supabase query in the `Promise.all([...])` list after the `receipt_lines` query:

```ts
        supabase
          .from("payment_plan_milestones")
          .select("id,unit_id,sequence_no,milestone_raw,milestone_bucket,due_percent,due_amount,source_row")
          .eq("unit_id", unitId!)
          .order("sequence_no", { ascending: true }),
```

- [ ] **Step 5: Include payment plan errors in the shared error check**

Update the error loop:

```ts
      for (const result of [
        bookingResult,
        loanResult,
        demandResult,
        receiptResult,
        paymentPlanResult,
        remarkResult,
        issueResult,
      ]) {
        if (result.error) throw result.error;
      }
```

- [ ] **Step 6: Return payment plan rows**

Add this field to the object returned from `queryFn`:

```ts
        paymentPlan: (paymentPlanResult.data ?? []) as PaymentPlanMilestone[],
```

- [ ] **Step 7: Run typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
```

Expected:

- Typecheck passes.

---

### Task 4: Add Reusable Read-Only Detail Components

**Files:**

- Create: `apps/crm-web/src/features/units/ExpandableSection.tsx`
- Create: `apps/crm-web/src/features/units/LedgerMiniTable.tsx`
- Create: `apps/crm-web/src/features/units/SourceTraceBlock.tsx`

- [ ] **Step 1: Create `ExpandableSection.tsx`**

```tsx
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

type ExpandableSectionProps = {
  title: string;
  count: number;
  totalLabel?: string;
  defaultOpen?: boolean;
  children: ReactNode;
};

export function ExpandableSection({
  title,
  count,
  totalLabel,
  defaultOpen = false,
  children,
}: ExpandableSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <details className="expandable-section" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span className="expandable-title">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <strong>{title}</strong>
        </span>
        <span className="expandable-meta">
          <span>{count} rows</span>
          {totalLabel ? <span>{totalLabel}</span> : null}
        </span>
      </summary>
      <div className="expandable-body">{children}</div>
    </details>
  );
}
```

- [ ] **Step 2: Create `LedgerMiniTable.tsx`**

```tsx
import type { ReactNode } from "react";

export type LedgerColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "right";
  render: (row: T) => ReactNode;
};

type LedgerMiniTableProps<T> = {
  rows: T[];
  columns: Array<LedgerColumn<T>>;
  emptyText: string;
  rowKey: (row: T) => string;
};

export function LedgerMiniTable<T>({ rows, columns, emptyText, rowKey }: LedgerMiniTableProps<T>) {
  if (!rows.length) {
    return <p className="ledger-empty">{emptyText}</p>;
  }

  return (
    <div className="ledger-table-wrap">
      <table className="ledger-mini-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.align === "right" ? "numeric" : undefined}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.key} className={column.align === "right" ? "numeric" : undefined}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 3: Create `SourceTraceBlock.tsx`**

```tsx
import { compactText, formatDate } from "../../lib/format";
import type { UnitRow } from "./types";

type SourceTraceBlockProps = {
  unit: UnitRow;
};

export function SourceTraceBlock({ unit }: SourceTraceBlockProps) {
  return (
    <section className="source-trace">
      <h3>Source Trace</h3>
      <dl className="source-trace-grid">
        <TraceItem label="Source File" value={unit.source_file} />
        <TraceItem label="Source Sheet" value={unit.source_sheet} />
        <TraceItem label="Source Row" value={unit.source_row ? String(unit.source_row) : "-"} />
        <TraceItem label="Imported At" value={formatDate(unit.imported_at?.slice(0, 10))} />
        <TraceItem label="Import Batch" value={compactText(unit.import_batch_id)} wide />
      </dl>
    </section>
  );
}

function TraceItem({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "source-trace-item wide" : "source-trace-item"}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
```

- [ ] **Step 4: Run typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
```

Expected:

- Typecheck passes after any import path typos are fixed.

---

### Task 5: Update Unit Table And Page Size Controls

**Files:**

- Modify: `apps/crm-web/src/features/units/UnitTable.tsx`
- Modify: `apps/crm-web/src/features/units/UnitsPage.tsx`

- [ ] **Step 1: Update `UnitTable.tsx` imports**

Add this import:

```ts
import { statusLabel, subStatusLabel } from "./ledger";
```

- [ ] **Step 2: Change the table headers**

Replace:

```tsx
            <th>Carpet Area</th>
            <th>Status</th>
            <th className="numeric">Balance</th>
```

with:

```tsx
            <th>Super Area</th>
            <th>Status</th>
            <th>Sub-status</th>
            <th className="numeric">Balance</th>
```

- [ ] **Step 3: Change the table cells**

Replace:

```tsx
                <td>{formatNumber(unit.area_bba_sq_ft, " sq.ft.")}</td>
                <td>
                  <StatusBadge value={unit.status_bucket || unit.current_status_raw} />
                </td>
                <td className="numeric">{formatCurrency(unit.balance_amount)}</td>
```

with:

```tsx
                <td>{formatNumber(unit.super_area_sq_ft, " sq.ft.")}</td>
                <td>
                  <StatusBadge value={statusLabel(unit.status_bucket)} />
                </td>
                <td className="sub-status-cell">{subStatusLabel(unit.current_status_raw)}</td>
                <td className="numeric">{formatCurrency(unit.balance_amount)}</td>
```

- [ ] **Step 4: Update `UnitsPage.tsx` imports**

Change:

```ts
import { filterUnits, paginateUnits, uniqueSorted } from "./filtering";
```

to:

```ts
import { filterUnits, paginateUnits, uniqueSorted, type PageSize } from "./filtering";
import { pageCountForSize, pageSizeLabel } from "./ledger";
```

- [ ] **Step 5: Update page size options**

Replace:

```ts
const pageSizeOptions = [15, 25, 50];
```

with:

```ts
const pageSizeOptions: PageSize[] = [15, 25, 50, 100, "all"];
```

- [ ] **Step 6: Update page size state**

Replace:

```ts
  const [pageSize, setPageSize] = useState(25);
```

with:

```ts
  const [pageSize, setPageSize] = useState<PageSize>(25);
```

- [ ] **Step 7: Update page count**

Replace:

```ts
  const pageCount = Math.max(1, Math.ceil(filteredUnits.length / pageSize));
```

with:

```ts
  const pageCount = pageCountForSize(filteredUnits.length, pageSize);
```

- [ ] **Step 8: Update rows-per-page select**

Replace the `<select>` in the pagination label with:

```tsx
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
```

- [ ] **Step 9: Hide next/previous pagination when page size is all**

Replace the page summary and buttons block:

```tsx
                <span>
                  Page {page} of {pageCount}
                </span>
                <button type="button" className="icon-button" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  disabled={page === pageCount}
                  onClick={() => setPage((current) => current + 1)}
                >
                  <ChevronRight size={16} />
                </button>
```

with:

```tsx
                {pageSize === "all" ? (
                  <span>Showing all {filteredUnits.length} rows</span>
                ) : (
                  <>
                    <span>
                      Page {page} of {pageCount}
                    </span>
                    <button type="button" className="icon-button" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={page === pageCount}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
```

- [ ] **Step 10: Run tests and typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm test
pnpm typecheck
```

Expected:

- Frontend tests pass.
- Typecheck passes.

---

### Task 6: Add Expandable Ledger Sections To Unit Detail

**Files:**

- Modify: `apps/crm-web/src/features/units/UnitDetail.tsx`

- [ ] **Step 1: Update imports**

Add these imports:

```ts
import { ExpandableSection } from "./ExpandableSection";
import { LedgerMiniTable, type LedgerColumn } from "./LedgerMiniTable";
import { SourceTraceBlock } from "./SourceTraceBlock";
import { ledgerTotal, statusLabel, subStatusLabel } from "./ledger";
```

Add these types to the existing type import list:

```ts
  DemandLine,
  PaymentPlanMilestone,
  ReceiptLine,
```

- [ ] **Step 2: Add ledger totals to the `totals` memo**

Replace the current `totals` memo with:

```ts
  const totals = useMemo(() => {
    const demands = ledgerTotal(detail.data?.demands ?? [], "demand_amount");
    const receipts = ledgerTotal(detail.data?.receipts ?? [], "credit_amount");
    const paymentPlan = ledgerTotal(detail.data?.paymentPlan ?? [], "due_amount");
    return { demands, receipts, paymentPlan };
  }, [detail.data]);
```

- [ ] **Step 3: Update header metadata to Super Area**

Replace:

```tsx
            {formatNumber(unit.area_bba_sq_ft, " sq.ft.")}
```

with:

```tsx
            {formatNumber(unit.super_area_sq_ft, " sq.ft.")}
```

- [ ] **Step 4: Update Sales & Area labels**

Replace:

```tsx
              <Fact label="Raw Status" value={compactText(unit.current_status_raw)} />
```

with:

```tsx
              <Fact label="Status" value={statusLabel(unit.status_bucket)} />
              <Fact label="Sub-status" value={subStatusLabel(unit.current_status_raw)} />
```

- [ ] **Step 5: Replace the current source trace block**

Replace:

```tsx
          <section className="source-trace">
            <h3>Source Trace</h3>
            <div className="source-grid">
              <Fact label="Source File" value={unit.source_file} />
              <Fact label="Source Sheet" value={unit.source_sheet} />
              <Fact label="Source Row" value={unit.source_row ? String(unit.source_row) : "—"} />
              <Fact label="Import Batch" value={unit.import_batch_id ?? "—"} />
            </div>
          </section>
```

with:

```tsx
          <SourceTraceBlock unit={unit} />
```

- [ ] **Step 6: Add ledger sections before source trace**

Insert this block immediately before `<SourceTraceBlock unit={unit} />`:

```tsx
          <section className="ledger-sections">
            <ExpandableSection
              title="Demands"
              count={detail.data?.demands.length ?? 0}
              totalLabel={`Total ${formatCurrency(totals.demands)}`}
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
              totalLabel={`Total ${formatCurrency(totals.receipts)}`}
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
              totalLabel={`Total ${formatCurrency(totals.paymentPlan)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.paymentPlan ?? []}
                columns={paymentPlanColumns}
                emptyText="No payment plan milestones captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
          </section>
```

- [ ] **Step 7: Add column definitions below `Fact`**

Add this code below the `Fact` component:

```tsx
const demandColumns: Array<LedgerColumn<DemandLine>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "section", header: "Section", render: (row) => compactText(row.section_raw) },
  { key: "date", header: "Demand Date", render: (row) => formatDate(row.demand_date) },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (row) => formatCurrency(row.demand_amount),
  },
  { key: "source", header: "Source Row", align: "right", render: (row) => row.source_row ?? "-" },
];

const receiptColumns: Array<LedgerColumn<ReceiptLine>> = [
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
  { key: "source", header: "Source Row", align: "right", render: (row) => row.source_row ?? "-" },
];

const paymentPlanColumns: Array<LedgerColumn<PaymentPlanMilestone>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "milestone", header: "Milestone", render: (row) => row.milestone_raw },
  { key: "bucket", header: "Bucket", render: (row) => compactText(row.milestone_bucket) },
  {
    key: "percent",
    header: "Due %",
    align: "right",
    render: (row) => formatPercent(row.due_percent),
  },
  {
    key: "amount",
    header: "Due Amount",
    align: "right",
    render: (row) => formatCurrency(row.due_amount),
  },
  { key: "source", header: "Source Row", align: "right", render: (row) => row.source_row ?? "-" },
];
```

- [ ] **Step 8: Run typecheck**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm typecheck
```

Expected:

- Typecheck passes.

---

### Task 7: Add Styling For Expanded Ledger Data And Source Trace

**Files:**

- Modify: `apps/crm-web/src/styles.css`

- [ ] **Step 1: Add styles after `.source-grid`**

Insert this CSS after the current `.source-grid` block:

```css
.ledger-sections {
  display: grid;
  gap: 10px;
  margin-top: 14px;
}

.expandable-section {
  border: 1px solid #d9e1ec;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 8px 24px rgba(18, 38, 63, 0.04);
}

.expandable-section summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 46px;
  padding: 0 14px;
  cursor: pointer;
  list-style: none;
}

.expandable-section summary::-webkit-details-marker {
  display: none;
}

.expandable-title,
.expandable-meta {
  display: flex;
  align-items: center;
  gap: 8px;
}

.expandable-title strong {
  color: #12223a;
  font-size: 14px;
  font-weight: 750;
}

.expandable-meta {
  flex-wrap: wrap;
  justify-content: flex-end;
  color: #64748b;
  font-size: 12px;
}

.expandable-body {
  padding: 0 14px 14px;
}

.ledger-table-wrap {
  overflow: auto;
  border: 1px solid #edf1f6;
  border-radius: 8px;
}

.ledger-mini-table {
  width: 100%;
  min-width: 680px;
  border-collapse: collapse;
}

.ledger-mini-table th,
.ledger-mini-table td {
  height: 34px;
  padding: 0 10px;
  border-bottom: 1px solid #edf1f6;
  text-align: left;
  white-space: nowrap;
  font-size: 12px;
}

.ledger-mini-table th {
  color: #64748b;
  font-weight: 750;
  background: #f8fafd;
}

.ledger-mini-table td {
  color: #17233a;
}

.ledger-empty {
  padding: 10px 0 0;
  color: #68778e;
  font-size: 13px;
}

.sub-status-cell {
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #53627a;
}

.source-trace-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 12px 0 0;
}

.source-trace-item {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 10px;
  border: 1px solid #edf1f6;
  border-radius: 8px;
  background: #f8fafd;
}

.source-trace-item.wide {
  grid-column: 1 / -1;
}

.source-trace-item dt {
  color: #64748b;
  font-size: 11px;
  font-weight: 750;
  text-transform: uppercase;
}

.source-trace-item dd {
  margin: 0;
  overflow-wrap: anywhere;
  color: #17233a;
  font-size: 12px;
  line-height: 1.35;
}
```

- [ ] **Step 2: Update the mobile media query**

Inside `@media (max-width: 760px)`, add `.source-trace-grid` to the selector that currently includes `.source-grid`:

```css
  .topbar,
  .filters,
  .summary-strip,
  .metric-grid,
  .detail-grid,
  .lower-grid,
  .source-grid,
  .source-trace-grid {
    grid-template-columns: 1fr;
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
- Existing bundle-size warning may remain.

---

### Task 8: Full Verification And Browser QA

**Files:**

- No production file changes expected.

- [ ] **Step 1: Run all frontend checks**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm test
pnpm typecheck
pnpm build
```

Expected:

- Vitest passes.
- TypeScript passes.
- Vite build passes.

- [ ] **Step 2: Run existing Python tests**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project"
.\.venv\Scripts\python.exe -m unittest discover
```

Expected:

- Existing importer/migration tests pass.

- [ ] **Step 3: Start or confirm dev server**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm dev -- --port 5173
```

Expected:

- Vite serves the app at `http://127.0.0.1:5173/`.

- [ ] **Step 4: Manual browser verification**

In the browser:

1. Log in as an active admin user.
2. Open `http://127.0.0.1:5173/units`.
3. Search for `K2-1203A`.
4. Select `K2-1203A`.
5. Confirm the main table column says `Super Area`.
6. Confirm the table shows both `Status` and `Sub-status`.
7. Change row count to `100`.
8. Change row count to `All`.
9. Confirm pagination changes to `Showing all ... rows`.
10. Expand `Demands` and confirm all demand rows are visible.
11. Expand `Receipts` and confirm all receipt rows are visible.
12. Expand `Payment Plan` and confirm all payment-plan milestone rows are visible.
13. Confirm none of those three sections have edit buttons or editable inputs.
14. Confirm Source Trace wraps long file names and import batch IDs cleanly.

- [ ] **Step 5: Final source-key scan**

Run:

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project"
rg -n "service_role|SUPABASE_SERVICE|sk-[A-Za-z0-9]" apps\crm-web
```

Expected:

- No matches.

---

## Future Chat For This Slice

Recommended new chat title:

**11 Unit Detail Visibility v1**

Starting prompt:

```text
Continue the Keltech CRM Project. Implement the approved Unit Detail Visibility v1 plan from docs/superpowers/plans/2026-07-02-unit-detail-visibility-v1.md. Use executing-plans or subagent-driven-development. Keep this slice frontend-only unless the plan reveals a missing imported field. Add read-only expandable Demands, Receipts, and Payment Plan sections in Unit Detail; show Super Area in the main table; show Status and Sub-status; add 100/All row counts; clean Source Trace formatting; do not add ledger editing.
```

---

## Self-Review Notes

- Spec coverage:
  - Expandable Demands, Receipts, Payment Plan: Tasks 3, 4, 6, 7, 8.
  - Super Area in main table: Task 5.
  - Status/Sub-status: Tasks 2, 5, 6.
  - More row-count options: Tasks 1, 2, 5.
  - Source Trace cleanup: Tasks 4, 6, 7, 8.
  - Read-only ledger sections: Tasks 4, 6, 8.
- No database migrations are included.
- No ledger editing or permission changes are included.
- The plan contains no deferred implementation steps.
