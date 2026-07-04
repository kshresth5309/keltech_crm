# Ledger Page v1 Design

## Purpose

Create a dedicated Ledger page where staff can inspect demand, receipt, and payment-plan data across units without digging through each Unit Detail panel. The first version is read-only and operational: it should help CRM staff, Accounts, admin, and management answer "what is due, what was received, what is planned, and where did this row come from?" while preserving the imported Excel source data exactly as imported.

## Context

Unit Detail Visibility v1 is complete. It added read-only Demands, Receipts, and Payment Plan sections inside `UnitDetail`, plus reusable ledger helpers under `apps/crm-web/src/features/units`.

Current imported ledger volume from `data/crm_audit_summary.json`:

- 360 units.
- 2,134 demand rows.
- 2,079 receipt rows.
- 3,451 payment-plan rows.
- 249 units have demand rows.
- 248 units have receipt rows.
- 325 units have payment-plan rows.

Those counts are small enough for normal paginated browser tables, but large enough that the app should not fetch every raw row for every tab on initial page load.

## Approaches Considered

### Recommended: Unit-centered ledger workspace with tabbed row views

Add a `/ledger` route with a top-level Ledger page. The page starts with a unit summary table, then lets users switch to global Demands, Receipts, and Payment Plan tabs. Selecting a unit or row opens a right-side detail panel with the selected unit's full ledger breakdown and source trace.

Why this fits v1:

- Gives Accounts and CRM a cross-unit view immediately.
- Keeps the first screen scannable by unit, which matches how the imported workbooks are organized.
- Allows detailed row inspection without adding edit workflows.
- Reuses the existing Unit Detail ledger formatting helpers.
- Leaves room for future Accounts receipt corrections without changing the page's basic shape.

### Alternative: Transaction-first ledger feed only

Show one large table of all demand, receipt, and payment-plan rows together, with a row-type column. This is useful for audit work, but it makes daily CRM and Accounts review harder because users lose the unit-level summary.

This may become a future "All Activity" tab, but it should not be v1.

### Alternative: Accounts editing page first

Design the Ledger page around receipt correction forms immediately. This is risky because ledger edits need a deliberate database model, role-specific write policies, review history, and reconciliation rules.

This is deferred. v1 should make the data visible before making it editable.

## V1 Scope

In scope:

- Add a dedicated `/ledger` route and sidebar navigation item.
- Add read-only Ledger page for active authenticated staff.
- Add page-level filters:
  - Search by unit ID, source sheet, receipt number, milestone, section, status, funding, or source value text.
  - Tower.
  - Status.
  - Funding.
  - Balance band: all, positive balance, negative balance, zero/blank balance.
  - Row source tab: Summary, Demands, Receipts, Payment Plan.
- Add summary cards:
  - Units.
  - Total demand.
  - Total receipts.
  - Balance.
  - Units with ledger issues or missing rows if available from imported issue data.
- Add a Unit Summary table:
  - Unit ID.
  - Tower.
  - Floor.
  - Status.
  - Sub-status.
  - Funding.
  - Super Area.
  - Demand total and demand row count.
  - Receipt credit total and receipt row count.
  - Balance.
  - Payment-plan row count.
  - Latest demand date.
  - Latest receipt date.
  - Source sheet.
- Add global Demands table:
  - Unit ID.
  - Tower.
  - Status.
  - Sequence.
  - Section.
  - Demand date.
  - Demand amount.
  - Source file/sheet/row.
  - Raw values.
- Add global Receipts table:
  - Unit ID.
  - Tower.
  - Status.
  - Sequence.
  - Receipt date.
  - Receipt number.
  - Debit.
  - Credit.
  - Source file/sheet/row.
  - Raw values.
- Add global Payment Plan table:
  - Unit ID.
  - Tower.
  - Status.
  - Sequence.
  - Milestone.
  - Milestone bucket.
  - Due percent.
  - Due amount.
  - Source file/sheet/row.
  - Raw values.
- Add selected-unit detail panel:
  - Unit identity and status.
  - Demand, receipt, balance, and payment-plan counts/totals.
  - Three compact read-only tables for that unit.
  - Source trace.
  - Clear empty states for units with no imported rows.
- Add pagination/page-size controls for every table.
- Keep raw imported values visible through source trace and `raw_values`.

Out of scope:

- Editing receipts, demands, payment-plan milestones, or charge lines.
- Reconciliation workflows.
- Approval workflows.
- Export/download.
- Importing new ledgers.
- Changing existing raw imported tables.
- Creating final version-history UI.
- Collection, legal, construction, and dashboard workflows.

## Permissions

V1 is read-only.

- `admin`: can view all ledger data and will eventually edit all ledger/correction data.
- `management`: can view all ledger data and will eventually edit all ledger/correction data.
- `accounts`: can view all ledger data and will eventually update receipts/accounting corrections.
- `crm_staff`: can view ledger data, including demands, receipts, payment plan, source trace, and non-PII unit fields.
- `legal`: not a primary Ledger user, but the current active-staff RLS model allows non-PII imported ledger reads. V1 should not add extra frontend restrictions unless a future role policy says Legal must be excluded.

The page should not show unmasked customer PII. If a customer signal is later added, it must follow the same role-aware privileged/redacted pattern already used by Unit Detail.

## Data Model

V1 should read from imported raw tables and read-only views only.

Existing raw/imported tables:

- `public.units`
- `public.demand_lines`
- `public.receipt_lines`
- `public.payment_plan_milestones`
- `public.import_issues`

Existing effective app view:

- `public.effective_units`

Add read-only views in a new migration:

- `public.ledger_unit_summaries`
- `public.ledger_demand_rows`
- `public.ledger_receipt_rows`
- `public.ledger_payment_plan_rows`

The views should use `with (security_invoker = true)`, preserve RLS behavior, and expose only fields already readable from existing policies.

The unit summary view should join `effective_units` with aggregate demand, receipt, and payment-plan subqueries. It should use typed numeric columns for totals:

- `demand_total` from `demand_lines.demand_amount`.
- `receipt_debit_total` from `receipt_lines.debit_amount`.
- `receipt_credit_total` from `receipt_lines.credit_amount`.
- `payment_plan_due_total` from `payment_plan_milestones.due_amount`.

Payment-plan imported rows sometimes need frontend fallback parsing from `raw_values`. The selected-unit detail table should continue to use the existing `paymentPlanDueAmount` and `paymentPlanDuePercent` helpers. The summary view can use typed `due_amount` only and show `-` when the imported typed amount is missing.

## Raw Data Preservation

The imported tables are evidence and must remain immutable from the app.

V1 rules:

- No insert, update, delete, or upsert against imported ledger tables.
- No frontend service-role key.
- No "edit" buttons on demand, receipt, or payment-plan rows.
- Every table row must keep source file, source sheet, source row, and raw source values visible enough for verification.
- Computed views must not replace or hide raw rows.

Future edit model:

- Receipt edits should be stored in a new correction/adjustment table, not `receipt_lines`.
- Demand and payment-plan edits should follow the same overlay pattern if they become editable.
- Effective views should merge imported raw rows with correction rows when read workflows need corrected values.
- Every edit should write to `crm_change_log` or a compatible ledger-specific audit table.
- Admin/management version-history UI should show imported value, corrected value, actor, timestamp, source table, and reason.

Suggested future tables, not in v1:

- `receipt_line_edits`
- `demand_line_edits`
- `payment_plan_milestone_edits`
- `ledger_reconciliation_notes`

## User Experience

The page should feel like an internal operations screen, not a marketing dashboard.

Layout:

- Reuse `AppShell`.
- Add `Ledger` to the sidebar.
- Main page uses a dense single workspace:
  - Topbar search.
  - Summary cards.
  - Filter bar.
  - Segmented tabs: Summary, Demands, Receipts, Payment Plan.
  - Main table.
  - Right-side selected-unit detail panel on desktop.
  - Detail panel stacked below the table on narrower screens.

Interaction:

- Default tab is Summary.
- Selecting a unit in Summary selects that unit in the detail panel.
- Selecting a ledger row in Demands, Receipts, or Payment Plan selects that row's unit in the detail panel.
- Filters apply to the active table and selected-unit candidate list.
- The selected detail panel should update when the selected unit changes.
- Empty states should name what is missing, for example "No receipt rows captured for this unit."

Read-only cues:

- The page title and row tables should not over-explain read-only state.
- Absence of edit controls is the main cue.
- Future edit affordances should not be shown as disabled buttons in v1.

## Component Shape

Create a new feature folder:

- `apps/crm-web/src/features/ledger`

Recommended files:

- `types.ts`
  - Ledger summary and row types.
- `api.ts`
  - Supabase query hooks for views and selected-unit detail.
- `filtering.ts`
  - Pure helpers for search, filter, balance band, tab-specific filtering, pagination.
- `LedgerPage.tsx`
  - Route-level page.
- `LedgerSummaryTable.tsx`
  - Unit summary table.
- `LedgerRowsTable.tsx`
  - Shared table for Demands, Receipts, and Payment Plan tabs.
- `LedgerUnitPanel.tsx`
  - Selected-unit detail panel.
- `ledgerPage.test.ts` or focused helper tests.

Reuse from `features/units` where practical:

- `LedgerMiniTable`
- `SourceTraceBlock`
- `ledgerTotal`
- `formatRawValues`
- `paymentPlanDueAmount`
- `paymentPlanDuePercent`
- `paymentPlanBucketLabel`
- `statusLabel`
- `subStatusLabel`

If reuse starts to create awkward imports from `features/ledger` into `features/units`, a later cleanup can move shared ledger helpers to `apps/crm-web/src/features/ledger/shared` or `apps/crm-web/src/lib`. V1 can reuse existing helpers directly to keep scope contained.

## Error Handling

- Query loading states should be table-local where possible.
- If summary query fails, show one page-level error.
- If an active row tab fails, show an error in the table region and keep filters visible.
- If selected unit detail fails, show an error inside the detail panel.
- Missing imported rows are not errors.
- Missing source trace should render `-`, not blank layout gaps.

## Performance

- Fetch `ledger_unit_summaries` on page load.
- Fetch the active row tab only when the tab is selected.
- Fetch selected-unit detail on selection.
- Use pagination in the frontend for v1, backed by compact read views.
- Avoid fetching all three global row tabs on initial page load.
- Keep row tables horizontally scrollable because raw source values can be wide.

## Testing And Verification

Automated checks:

- Python migration SQL test confirms the new views use `security_invoker = true`, are granted to `authenticated`, and do not contain `service_role`.
- Frontend tests cover:
  - Ledger filtering by search, tower, status, funding, and balance band.
  - Active-tab filtering does not drop selected units unexpectedly.
  - Summary totals handle null values.
  - Receipt rows search by receipt number and raw source values.
  - Payment plan rows use existing fallback helpers for due percent and due amount.

Manual browser checks:

- Log in as admin and open `/ledger`.
- Confirm default Summary tab loads and shows all unit summaries.
- Filter to tower `K2` and search `1203`.
- Switch between Summary, Demands, Receipts, and Payment Plan.
- Select a receipt row and confirm the detail panel shows that unit's full read-only ledger rows.
- Confirm no ledger edit controls appear.
- Confirm source file/sheet/row and raw source values are visible.
- Log in as CRM staff and confirm ledger rows are visible without unmasked customer PII.
- Confirm no service-role reference exists in frontend source.

## Future Work

- Accounts receipt correction workflow.
- Admin/management ledger edit workflow.
- Effective ledger views that overlay corrections on imported rows.
- Version-history UI for ledger rows.
- Export/download.
- Reconciliation status and notes.
- Collection-page integration for overdue/pending balances.
- Construction milestone integration from payment-plan concepts.
