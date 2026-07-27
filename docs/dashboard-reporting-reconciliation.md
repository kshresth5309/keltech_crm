# Dashboard and Reporting reconciliation

## Scope and access

The upgrade is implemented on `codex/dashboard-reporting-upgrade` in `C:\tmp\keltech-crm-dashboard`. The reporting views are read-only `security_invoker` views and explicitly require the `admin` or `management` app role. The existing `/dashboard` route and `canViewManagementDashboard` helper enforce the same roles, so no route, navigation, app-shell, shared role-helper, token, or shared CSS change is required.

The reporting migration was applied to the production `Keltech-crm` Supabase project on 2026-07-26 and recorded as version `20260726115358`. This dashboard-only redesign adds no migration and makes no live database change. The production-aligned migration sources remain:

- `migrations/024_management_reporting_upgrade.sql`
- `supabase/migrations/20260726115358_management_reporting_upgrade.sql`

## Daily management dashboard

The dashboard is intentionally a summary and exception surface, not a reporting ledger. It now presents:

- five compact KPIs: pending collection, receipts this month, overdue demand, missed promises, and attention required;
- collection ageing as one proportional distribution with exact amount and unit-count labels;
- monthly cash receipts as a bounded 3-, 6-, or 12-month comparison chart;
- up to six towers ranked by pending exposure with overdue, missed-promise, and hot-case signals;
- construction completion as a tower-by-milestone heatmap with exact completed/eligible counts; and
- the eight highest-priority management exceptions.

Detailed payment-source, receipt, demand, construction, workload, unit-attention, and tower/status tables remain available through operational drill-downs and reporting exports rather than being rendered as hundreds of dashboard rows.

## Metric reconciliation

| Dashboard metric | Authoritative source | Definition and reconciliation |
| --- | --- | --- |
| Pending collection | `collection_worklist.financial_pending_amount` | Positive amount only. The dashboard sums the reconciled unit worklist balance and does not derive a competing balance. |
| Collection ageing | `ledger_unit_summaries.latest_demand_date`, then `effective_bookings.booking_date` | Calendar-day bands 0-30, 31-60, 61-90, 91+, and Unaged. Only units with positive pending amount are included. |
| Receipts this month / monthly cash | `ledger_receipt_rows` over `effective_receipt_rows` | Imported and active operational receipts. Amount is non-negative `total_received_amount`, falling back to `credit_amount`; invalid or cancelled rows stay excluded by the effective view. |
| Overdue demand | `operational_demand_cases`, active issued `generated_document_versions`, `demand_action_inbox` | Sum of open issued demands classified as overdue, reminder due, or final escalation. Current open demands are excluded. |
| Missed promises | `management_reporting_units` | Positive-pending units whose promised date is before the dashboard date. The amount uses the recorded promised amount; the linked queue retains the reconciled pending balance. |
| Attention required | Unit worklist plus issued-demand stages | Distinct units ranked by escalation stage, missed promise, overdue follow-up, long ageing, hot-case flag, import issue, and pending exposure. The KPI counts the ranked unit set; the visible queue is limited to eight. |
| Tower collection risk | `management_reporting_units` | Positive pending amount grouped by tower, plus exact counts for units, overdue follow-ups, missed promises, and hot cases. Sorted by pending exposure. |
| Construction completion | `construction_progress_summary` | Eligible completed unit-milestones divided by eligible unit-milestones, weighted across floors for each tower/milestone cell. Exact completed and eligible counts remain visible. |

## Filter and drill-down semantics

The summary surface keeps only two high-frequency controls: tower and receipt-trend period. The tower filter is applied consistently to collection, demand, receipt, construction, risk, and exception datasets. The trend-period control changes only the monthly cash chart.

Every KPI and visual mark links to its relevant operational route. Unit exceptions link directly to `/collections?unit=...`. Existing operational pages safely accept the generated links, but some currently ignore optional query parameters such as tower, ageing, month, milestone, or attention. URL-filter hydration remains an integration task for the owners of those pages and is deliberately outside this dashboard worktree boundary.

## Independent states and visual semantics

Each dashboard section evaluates loading, empty-data, and query-error states independently. Source failures therefore do not blank unrelated summaries. Red is reserved for critical/overdue states, amber and orange for increasing risk, green for received cash/completion, blue for neutral comparison, and gray for unknown or unavailable values. Color is reinforced by direct labels and counts.

## Validation

- Migration SQL safety and mirror tests: 35 passed.
- Frontend tests, including reporting reconciliation and aggregation tests: 103 passed across 20 files.
- TypeScript application typecheck: passed.
- Production Vite build: passed (236 modules transformed).
- Local unauthenticated browser check: `/dashboard` redirected to `/login`, confirming the protected route remains active.
- No migration was created or applied for this redesign.
