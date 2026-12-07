# Keltech CRM Live Supabase Import Runbook

## Project

- Supabase project URL: `https://qsdkustmefgklvdhqwji.supabase.co`
- Supabase project ref: `qsdkustmefgklvdhqwji`
- Local workspace: `C:\Users\skiam\OneDrive\Documents\Keltech CRM Project`

## Applied Migrations

- `initial_keltech_crm_importer_schema`
- `add_import_batch_fk_indexes`
- `app_schema_rls`
- `ledger_read_views`
- `harden_ledger_view_privileges`
- `operational_booking_payment_plan`

The schema has importer tables, app RLS policies, read-only ledger views, explicit ledger view grants, and operational booking/payment-plan records for new sales. Ledger views are available to authenticated active CRM users only; anonymous users have no ledger view access.

Operational booking/payment-plan records are stored separately from imported Excel evidence. The Ledger and Unit Detail read effective views that include both imported rows and active operational rows. Imported source tables remain immutable to browser clients.

## Local Import Setup

Install dependencies in the Python environment that will run the importer:

```powershell
pip install -r requirements.txt
```

Set the database URL without committing it:

```powershell
$env:SUPABASE_DATABASE_URL = "<paste Supabase Postgres URI here>"
```

For the initial load into an empty CRM database, run:

```powershell
python -m keltech_importer import
```

The loader stops before writing if the database already has units. Use the
[ledger refresh handoff](ledger-refresh-2026-12-07.md) for the updated workbooks.

Dry-run remains available without a database:

```powershell
python -m keltech_importer import --dry-run
```

## Expected Import Counts

- Summary units: `360`
- Normalized ledger units: `360`
- Charge lines: `1437`
- Payment plan milestones: `3554`
- Demand lines: `2150`
- Receipt lines: `2096`
- Office remarks: `714`
- Import issues: `502`

## Post-Import Verification SQL

```sql
select 'units' as table_name, count(*) from public.units
union all select 'customers', count(*) from public.customers
union all select 'co_applicants', count(*) from public.co_applicants
union all select 'bookings', count(*) from public.bookings
union all select 'loans', count(*) from public.loans
union all select 'charge_lines', count(*) from public.charge_lines
union all select 'payment_plan_milestones', count(*) from public.payment_plan_milestones
union all select 'demand_lines', count(*) from public.demand_lines
union all select 'receipt_lines', count(*) from public.receipt_lines
union all select 'office_remarks', count(*) from public.office_remarks
union all select 'import_issues', count(*) from public.import_issues;
```

```sql
select unit_id, source_sheet
from public.import_issues
where issue_type = 'sheet_name_normalized';
```
