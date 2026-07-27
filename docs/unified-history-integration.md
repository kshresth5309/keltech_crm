# Unified Version History integration note

The migration `20260726170000_unified_version_history.sql` creates a read-only `public.unified_history` view. It does not create a replacement history table and does not mutate or copy imported evidence. The view uses `security_invoker`, preserves source RLS, grants only `SELECT`, and recursively redacts recognized customer/contact/identity keys for roles outside admin, management, and accounts.

## Covered history sources

| Source | Classification | Workspace module |
| --- | --- | --- |
| `status_history` | Imported evidence | Ledger / Unit |
| `crm_change_log` | Operational edit | Unit, booking, receipt |
| `operational_bookings` through `operational_booking_history` | Operational edit | Booking |
| `operational_payment_plan_versions` through its history view | Operational edit | Ledger |
| `operational_receipt_entries` through `operational_receipt_history` | Operational edit | Receipt |
| Collection case, interaction, and follow-up histories | Operational edit | Collection |
| Construction unit progress, milestone, and payment-plan-link versions | Operational edit | Construction |
| Collection construction trigger disposition versions | Operational edit | Collection |
| Unit document versions and deletion requests | Operational edit | Document |
| Generated document versions and operational demand events | Generated-document event | Generated document |
| Demand receipt allocation versions | Operational edit | Receipt |
| Document template, generation-constant, and bank-account versions | Generated-document event | Generated document configuration |

Imported booking, demand, receipt, and payment-plan rows are not event/version tables and are therefore not repeated as synthetic history. Their immutable source trace remains available from the linked Unit and Ledger workspaces. `office_remarks`, `import_issues`, and notification inbox rows are also not represented because they are records/current projections rather than operational version or history sources.

## Isolated UI integration points

- `apps/crm-web/src/App.tsx`: adds only the `/history` route.
- `apps/crm-web/src/features/layout/AppShell.tsx`: adds only the History sidebar item.
- `apps/crm-web/src/features/units/UnitDetail.tsx`: embeds `UnitHistoryPanel` without changing Unit Detail data loading.

All history UI and local styling live under `apps/crm-web/src/features/history/`. No shared tokens, primitives, or global styles were changed. These three small integration hunks can be reapplied after the normalized UI foundation lands.

## Pagination and navigation

The frontend uses server-side `range` pagination (25 events per page), stable newest-first ordering by `occurred_at` and `history_id`, and database-side filters. Source indexes target unit/timestamp, actor/timestamp, and high-volume event timestamp access. Related links use existing routes with unit/document query parameters; Unit, Document, and Generated Document routes already consume unit parameters, while Ledger, Collection, Construction, Booking, and Receipt links are forward-compatible deep links where a workspace currently defaults its own selection.

No live migration has been applied.
