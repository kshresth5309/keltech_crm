# Unit Detail Visibility v1 Design

## Purpose

Improve the current Units screen so a user can inspect the full imported data for a selected unit without leaving the Unit Detail panel. This slice fixes the immediate visibility gaps noticed after the CRM app started working locally, while deliberately avoiding edit workflows for ledger data until role-specific permissions are designed separately.

## Approved Scope

- Keep the first implementation focused on the existing Unit Detail experience.
- Add read-only expandable sections for:
  - Demands
  - Receipts
  - Payment Plan
- Include supporting unit-screen cleanup:
  - Main unit table should show Super Area instead of BBA/carpet area.
  - Normalized status should be labeled `Status`.
  - Actual Excel/raw status should be labeled `Sub-status`.
  - Add more row-count options: `15`, `25`, `50`, `100`, and `All`.
  - Clean up Source Trace formatting so long file names and import batch IDs wrap cleanly.
- Do not add ledger editing in this slice.
- Do not change imported raw tables.
- Do not design final collection, legal, construction, or accounts workflows in this slice.

## User Experience

The Unit Detail panel remains a dense operational view. The top part still shows the selected unit identity, overview metrics, customer/booking details, loan/funding, sales/area, remarks, import issues, and source trace.

Below the overview content, the user gets expandable read-only sections:

- `Demands`
  - Shows row count and total demand amount.
  - Expands to all demand rows for the unit.
  - Columns should include sequence, section, demand date, amount, source row, and any useful raw/source trace field already available.

- `Receipts`
  - Shows row count and total credit amount.
  - Expands to all receipt rows for the unit.
  - Columns should include sequence, receipt date, receipt number, debit, credit, source row, and raw/source trace where useful.

- `Payment Plan`
  - Shows row count and total planned due amount.
  - Expands to all payment plan milestone rows for the unit.
  - Columns should include sequence, milestone, normalized milestone bucket if present, due percent, due amount, source row, and raw/source trace where useful.

The sections should be collapsed by default to keep the overview readable. Expanding one section should not hide the others; users may open multiple sections while comparing ledger data.

## Status And Area Display

The app should stop making the raw Excel status feel secondary or hidden.

- `Status`: normalized/bucketed value used for filtering and high-level reporting.
- `Sub-status`: original/raw Excel wording from the ledger/import.

The main unit table should replace its current area column with Super Area. If Super Area is blank, show a clean empty state such as `-` and avoid substituting BBA area silently.

## Source Trace Display

Source trace should be formatted as an evidence block, not as cramped table text. Long values should wrap cleanly.

Recommended fields:

- Source file
- Source sheet
- Source row
- Import batch
- Imported at

The import batch can display both a short visual ID and the full ID in a copyable/wrapping field if practical.

## Data Sources

Use the existing imported Supabase tables as the read source:

- `effective_units` for the selected unit overview.
- `demand_lines` for demand rows.
- `receipt_lines` for receipt rows.
- `payment_plan_milestones` for payment plan rows.
- Existing customer, booking, loan, remarks, and issue sources remain as-is.

This slice should extend the current unit detail query to fetch complete payment plan milestones. Demands and receipts are already fetched for counts/totals, but they need full visible tables.

## Permissions And Security

This slice is read-only for the new ledger sections. Existing RLS read rules remain the source of access control.

- Active staff roles can view non-PII unit and ledger data according to existing policies.
- PII masking behavior remains unchanged.
- No receipt, demand, or payment-plan writes are added.
- No service-role key is introduced in the frontend.

## Component Shape

Recommended frontend components:

- `ExpandableSection`
  - Reusable section header with title, row count, total, and collapse state.

- `LedgerMiniTable`
  - Dense read-only table for ledger-like rows.
  - Supports horizontal overflow for many columns.
  - Uses consistent number/date formatting.

- `SourceTraceBlock`
  - Replaces cramped source trace formatting with wrapped fields.

Existing components to adjust:

- `UnitTable`
  - Rename/display area column as Super Area.
  - Show status/sub-status where appropriate.

- `UnitsPage`
  - Add `100` and `All` row-count options.

- `UnitDetail`
  - Add expandable sections.
  - Add payment-plan data.
  - Clean up source trace layout.

## Testing And Verification

Automated checks:

- Existing frontend tests continue to pass.
- Add tests for:
  - `All` pagination/page-size behavior.
  - Super Area column selection.
  - Status/Sub-status label behavior.
  - Ledger totals for demands, receipts, and payment plan helper functions if extracted.

Manual/browser checks:

- Log in as an active user.
- Open `K2-1203A`.
- Verify Demands, Receipts, and Payment Plan sections expand and show all rows.
- Verify the main table shows Super Area.
- Verify Status and Sub-status are both visible.
- Verify row-count options include `100` and `All`.
- Verify Source Trace wraps cleanly and does not look broken.
- Verify no editing controls appear inside Demands, Receipts, or Payment Plan.

## Future Work Explicitly Deferred

- Ledger page for Accounts.
- Receipt editing and versioned accounting corrections.
- Role-specific edit permissions by page/module.
- Collection management page.
- Legal document upload and legal progress.
- Construction milestone tracker and notifications.
- Full version-history UI.

These will be planned as separate slices so permissions, audit history, and workflow ownership are not rushed.
