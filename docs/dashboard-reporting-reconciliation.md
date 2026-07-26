# Dashboard and Reporting reconciliation

## Scope and access

The upgrade is implemented on `codex/dashboard-reporting-upgrade` in `C:\tmp\keltech-crm-dashboard`. The reporting views are read-only, `security_invoker` views and explicitly require the `admin` or `management` app role. The existing `/dashboard` route and `canViewManagementDashboard` helper already enforce the same roles, so no route, navigation, app-shell, shared role-helper, shared token, or shared CSS change is required.

The migration was applied directly to the production `Keltech-crm` Supabase project on 2026-07-26 and recorded as version `20260726115358`. The matching source files are:

- `migrations/024_management_reporting_upgrade.sql`
- `supabase/migrations/20260726115358_management_reporting_upgrade.sql`

## Metric reconciliation

| Metric | Authoritative source | Definition and reconciliation |
| --- | --- | --- |
| Pending collection | `collection_worklist.financial_pending_amount` | Positive amount only. The worklist uses demand less receipt credit when demand exists; otherwise positive ledger balance. The dashboard sums the unit-level reporting view and does not re-derive a competing balance. |
| Collection ageing | `ledger_unit_summaries.latest_demand_date`, then `effective_bookings.booking_date` | Calendar-day bands 0–30, 31–60, 61–90, 91+; missing both dates is Unaged. Non-pending rows are excluded. |
| Issued demand stages | `operational_demand_cases`, active issued `generated_document_versions`, `demand_action_inbox` | Open issued statuses only. Classification is mutually exclusive with precedence: final escalation, reminder due, overdue, current. Amount is current balance. Imported ledger demand rows are not treated as proof of operational issuance. |
| Receipts | `ledger_receipt_rows` over `effective_receipt_rows` | Imported and active operational receipts. Amount is non-negative `total_received_amount`, falling back to `credit_amount`. Grouped by receipt month, tower and mode of payment; funding bucket is the payment-source fallback. |
| Construction completion | `construction_progress_summary` | Completed eligible unit-milestones / eligible unit-milestones, retaining exact eligible, completed, reopened and remaining counts by tower, floor and milestone. |
| Staff workload | `management_reporting_units` collection ownership/assignment arrays | A case is included for an owner or active assignee. Pending exposure, hot cases, overdue follow-ups, future/current promises and missed promises are calculated from the same filtered unit set. |
| Management attention | Effective units + ledger + collection worklist | Flags hot collection, overdue follow-up, missed promise, open import issue, missing status and missing tower independently. |
| Tower/status | Effective unit classification | Exact unit count and pending amount grouped by tower and normalized status bucket. |

## Filter semantics

Tower and status apply to datasets carrying those dimensions. Date filters use latest demand/booking reference for collection units, issued date for demands, and receipt date for receipts. Construction summaries do not expose an event date, so they are deliberately unaffected by date filters; this is stated in the UI. Milestone applies to demand and construction data. Staff applies to collection/unit metrics.

## Drill-down integration notes

All KPI and chart surfaces link to an operational route, and unit attention rows link directly to `/collections?unit=...`, which is already supported. The existing operational pages currently ignore these optional filter parameters:

- `/collections?pending=positive&tower=...&status=...&assignee=...`
- `/ledger?tab=receipts`
- `/construction?tower=...&milestone=...`

They still open the relevant operational page safely. Preserving the dashboard context requires the owners of those features to add URL-filter hydration in their integration work; this branch does not cross the stated parallel-work boundary.

## Validation

- Migration SQL safety and mirror tests: 35 passed.
- Frontend tests, including reporting reconciliation/filtering tests: 102 passed.
- TypeScript typecheck: passed.
- Production build: passed.
- Production Supabase migration applied and verified with `security_invoker=true` plus authenticated-only grants.
- Production Netlify build deployed and verified by its generated asset hashes.
