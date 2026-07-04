# New Sale Booking Payment Plan v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a safe v1 workflow for recording a new unit sale with customer, booking, and payment-plan data while keeping imported Excel evidence immutable.

**Architecture:** Store new-sale data in separate operational tables and expose it through effective read views used by Unit Detail and Ledger. Imported tables such as `public.units`, `public.customers`, `public.bookings`, and `public.payment_plan_milestones` remain read-only evidence. The frontend adds an admin/management booking drawer that validates a local draft, submits one atomic booking payload, and then reads the resulting operational payment plan beside imported payment plans with source labels.

**Tech Stack:** Supabase/Postgres SQL migrations with RLS, Supabase Auth roles, React 19, TypeScript, TanStack Query, Vitest, Python unittest migration checks, Vite.

---

## Product Decisions Encoded

- Imported source tables stay immutable. No insert, update, delete, or upsert is added against `payment_plan_milestones`, `customers`, `bookings`, `units`, `receipt_lines`, or `demand_lines`.
- New-sale payment plans are operational records, not rewritten import records.
- Ledger and Unit Detail read from effective views that union imported rows and active operational rows.
- Operational rows always carry source labels:
  - `source_kind = 'operational_booking'`
  - `source_file = 'manual_booking'`
  - `source_sheet = 'operational_payment_plan'`
  - `source_row = null`
- V1 booking writes are enabled for `admin` and `management` only. This avoids silently expanding current PII visibility rules. The SQL and frontend helpers keep this centralized so `crm_staff` draft creation can be enabled in a later permission slice.
- Accounts receipt editing is not part of this slice.
- Construction milestone tracker status is not created in this slice. Payment-plan rows still expose stable display fields that can feed the future tracker.

## File Structure

- Create: `migrations/006_operational_booking_payment_plan.sql`
  - Operational booking tables, payment-plan version tables, RLS policies, audit triggers, RPC, and replacement effective views.
- Modify: `tests/test_migration_sql.py`
  - SQL safety checks for operational tables, RLS, grants, immutability of import tables, and view security.
- Create: `apps/crm-web/src/features/bookings/types.ts`
  - Frontend draft, payload, and validation types for new-sale booking.
- Create: `apps/crm-web/src/features/bookings/bookingWorkflowModel.ts`
  - Pure helpers for draft validation, numeric parsing, payment-plan totals, and RPC payload construction.
- Create: `apps/crm-web/src/features/bookings/bookingWorkflowModel.test.ts`
  - Tests for validation, all payment-plan fields, source preservation, and payload shape.
- Create: `apps/crm-web/src/features/bookings/api.ts`
  - Supabase RPC wrapper and query invalidation helpers.
- Create: `apps/crm-web/src/features/bookings/BookingWorkflowDrawer.tsx`
  - Admin/management drawer for entering customer, booking, and payment-plan data.
- Modify: `apps/crm-web/src/lib/roles.ts`
  - Add `canManageBookings`.
- Modify: `apps/crm-web/src/lib/roles.test.ts`
  - Test booking permission decisions.
- Modify: `apps/crm-web/src/features/units/paymentPlanNormalizer.ts`
  - Expand display-only normalization to include due date, basis, base amount, service tax, GST percent, GST amount, and total amount.
- Modify: `apps/crm-web/src/features/units/paymentPlanNormalizer.test.ts`
  - Add tests for manual operational rows and imported raw rows.
- Modify: `apps/crm-web/src/features/units/types.ts`
  - Add effective booking/payment-plan fields and source kind fields.
- Modify: `apps/crm-web/src/features/units/api.ts`
  - Read `effective_bookings` and `effective_payment_plan_rows`; add operational booking invalidation.
- Modify: `apps/crm-web/src/features/units/UnitDetail.tsx`
  - Add `Book Unit` action and show operational source labels in the Payment Plan section.
- Modify: `apps/crm-web/src/features/units/ledgerColumns.tsx`
  - Add Payment Plan columns for due date, charge/base, service tax, GST %, GST, and total.
- Modify: `apps/crm-web/src/features/ledger/types.ts`
  - Add operational payment-plan fields and `source_kind`.
- Modify: `apps/crm-web/src/features/ledger/LedgerRowsTable.tsx`
  - Show expanded Payment Plan columns and source kind.
- Modify: `apps/crm-web/src/features/ledger/filtering.ts`
  - Include source kind, GST fields, and mode/source values in search matching.
- Modify: `apps/crm-web/src/styles.css`
  - Drawer grid, editable payment-plan rows, compact responsive table controls.
- Modify: `docs/live-supabase-import-runbook.md`
  - Record migration name and operational booking safety notes after applying the migration.

## Data Model

The new schema uses append-friendly operational tables:

```sql
public.operational_bookings
public.operational_booking_customers
public.operational_payment_plan_versions
public.operational_payment_plan_lines
```

Core rules:

- `operational_bookings.unit_id` references `public.units(unit_id)`.
- One active operational booking per unit is allowed.
- Payment plans are versioned through `operational_payment_plan_versions`.
- Payment-plan lines preserve user-entered row values in typed columns and `raw_values`.
- `crm_change_log` audits inserts, updates, and future corrections.
- Effective views merge imported rows with active operational rows:
  - `public.effective_bookings`
  - `public.effective_payment_plan_rows`
  - replacement `public.effective_units`
  - replacement `public.ledger_unit_summaries`
  - replacement `public.ledger_payment_plan_rows`

Operational payment-plan lines should support every visible field needed from the Excel screenshot and manual entry:

```sql
due_date date,
milestone_raw text not null,
basis_raw text,
due_percent numeric(8, 4),
base_amount numeric(14, 2),
service_tax_amount numeric(14, 2),
gst_percent numeric(8, 4),
gst_amount numeric(14, 2),
total_amount numeric(14, 2),
raw_values jsonb not null default '{}'::jsonb
```

## Task 1: Add Migration Safety Tests

**Files:**
- Modify: `tests/test_migration_sql.py`

- [ ] **Step 1: Add failing tests for migration 006**

Add these test methods to `MigrationSqlTests`:

```python
    def test_operational_booking_migration_is_safe_and_audited(self):
        sql = (BASE_DIR / "migrations" / "006_operational_booking_payment_plan.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        for table in [
            "operational_bookings",
            "operational_booking_customers",
            "operational_payment_plan_versions",
            "operational_payment_plan_lines",
        ]:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)
            self.assertIn(f"grant select on table public.{table} to authenticated", normalized)

        self.assertIn("create or replace function public.create_operational_booking", normalized)
        self.assertIn("grant execute on function public.create_operational_booking(jsonb) to authenticated", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
        self.assertIn("crm_private.log_app_change", normalized)
        self.assertIn("source_kind", normalized)
        self.assertNotIn("service_role", normalized)

    def test_operational_booking_migration_does_not_mutate_import_tables(self):
        sql = (BASE_DIR / "migrations" / "006_operational_booking_payment_plan.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        forbidden_fragments = [
            "insert into public.payment_plan_milestones",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "insert into public.customers",
            "update public.customers",
            "delete from public.customers",
            "insert into public.bookings",
            "update public.bookings",
            "delete from public.bookings",
            "update public.units",
            "delete from public.units",
            "insert into public.receipt_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
        ]

        for fragment in forbidden_fragments:
            self.assertNotIn(fragment, normalized)

    def test_operational_booking_effective_views_are_security_invoker(self):
        sql = (BASE_DIR / "migrations" / "006_operational_booking_payment_plan.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        for view in [
            "effective_bookings",
            "effective_payment_plan_rows",
            "effective_units",
            "ledger_unit_summaries",
            "ledger_payment_plan_rows",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)
```

- [ ] **Step 2: Run the migration SQL tests and confirm failure**

Run:

```powershell
python -m unittest tests.test_migration_sql
```

Expected: fails because `migrations/006_operational_booking_payment_plan.sql` does not exist yet.

## Task 2: Create Operational Booking Migration

**Files:**
- Create: `migrations/006_operational_booking_payment_plan.sql`
- Modify: `tests/test_migration_sql.py`

- [ ] **Step 1: Add the operational tables**

Create `migrations/006_operational_booking_payment_plan.sql` with the table definitions below:

```sql
-- Operational booking and payment-plan layer.
-- Imported Excel tables remain immutable source evidence.

create table if not exists public.operational_bookings (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id) on delete cascade,
    workflow_status text not null default 'active'
        check (workflow_status in ('active', 'cancelled', 'superseded')),
    booking_date date not null,
    bba_date date,
    agreement_date date,
    broker_raw text,
    funding_raw text,
    funding_bucket text,
    status_raw text not null default 'Booked',
    status_bucket text not null default 'sold',
    booking_note text,
    source_kind text not null default 'operational_booking'
        check (source_kind = 'operational_booking'),
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    cancelled_at timestamptz,
    cancelled_by uuid references auth.users(id),
    cancellation_note text
);

create unique index if not exists idx_operational_bookings_one_active_unit
    on public.operational_bookings(unit_id)
    where workflow_status = 'active';

create index if not exists idx_operational_bookings_unit
    on public.operational_bookings(unit_id);

create table if not exists public.operational_booking_customers (
    id uuid primary key default gen_random_uuid(),
    booking_id uuid not null references public.operational_bookings(id) on delete cascade,
    unit_id text not null references public.units(unit_id) on delete cascade,
    applicant_kind text not null default 'primary'
        check (applicant_kind in ('primary', 'co_applicant')),
    sequence_no integer not null default 1,
    name_raw text,
    mobile_raw text,
    email_raw text,
    pan_raw text,
    uid_raw text,
    address_raw text,
    city_raw text,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (booking_id, applicant_kind, sequence_no)
);

create index if not exists idx_operational_booking_customers_unit
    on public.operational_booking_customers(unit_id);

create table if not exists public.operational_payment_plan_versions (
    id uuid primary key default gen_random_uuid(),
    booking_id uuid not null references public.operational_bookings(id) on delete cascade,
    unit_id text not null references public.units(unit_id) on delete cascade,
    version_no integer not null default 1,
    version_status text not null default 'active'
        check (version_status in ('active', 'superseded')),
    source_kind text not null default 'operational_booking'
        check (source_kind = 'operational_booking'),
    version_note text,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (booking_id, version_no)
);

create unique index if not exists idx_operational_payment_plan_one_active
    on public.operational_payment_plan_versions(booking_id)
    where version_status = 'active';

create index if not exists idx_operational_payment_plan_versions_unit
    on public.operational_payment_plan_versions(unit_id);

create table if not exists public.operational_payment_plan_lines (
    id uuid primary key default gen_random_uuid(),
    plan_version_id uuid not null references public.operational_payment_plan_versions(id) on delete cascade,
    unit_id text not null references public.units(unit_id) on delete cascade,
    sequence_no integer not null,
    due_date date,
    milestone_raw text not null,
    basis_raw text,
    due_percent numeric(8, 4),
    base_amount numeric(14, 2),
    service_tax_amount numeric(14, 2),
    gst_percent numeric(8, 4),
    gst_amount numeric(14, 2),
    total_amount numeric(14, 2),
    raw_values jsonb not null default '{}'::jsonb,
    source_kind text not null default 'operational_booking'
        check (source_kind = 'operational_booking'),
    source_file text not null default 'manual_booking',
    source_sheet text not null default 'operational_payment_plan',
    source_row integer,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (plan_version_id, sequence_no)
);

create index if not exists idx_operational_payment_plan_lines_unit
    on public.operational_payment_plan_lines(unit_id);
```

- [ ] **Step 2: Add RLS, grants, updated-at triggers, and audit triggers**

Append:

```sql
alter table public.operational_bookings enable row level security;
alter table public.operational_booking_customers enable row level security;
alter table public.operational_payment_plan_versions enable row level security;
alter table public.operational_payment_plan_lines enable row level security;

drop policy if exists "operational_bookings_select_active_staff" on public.operational_bookings;
create policy "operational_bookings_select_active_staff"
    on public.operational_bookings for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "operational_booking_customers_select_privileged" on public.operational_booking_customers;
create policy "operational_booking_customers_select_privileged"
    on public.operational_booking_customers for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'accounts']));

drop policy if exists "operational_payment_plan_versions_select_active_staff" on public.operational_payment_plan_versions;
create policy "operational_payment_plan_versions_select_active_staff"
    on public.operational_payment_plan_versions for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "operational_payment_plan_lines_select_active_staff" on public.operational_payment_plan_lines;
create policy "operational_payment_plan_lines_select_active_staff"
    on public.operational_payment_plan_lines for select
    to authenticated
    using (crm_private.current_app_role() is not null);

revoke all on table public.operational_bookings from public, anon;
revoke all on table public.operational_booking_customers from public, anon;
revoke all on table public.operational_payment_plan_versions from public, anon;
revoke all on table public.operational_payment_plan_lines from public, anon;

grant select on table public.operational_bookings to authenticated;
grant select on table public.operational_booking_customers to authenticated;
grant select on table public.operational_payment_plan_versions to authenticated;
grant select on table public.operational_payment_plan_lines to authenticated;

drop trigger if exists set_operational_bookings_updated_at on public.operational_bookings;
create trigger set_operational_bookings_updated_at
    before update on public.operational_bookings
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_operational_booking_customers_updated_at on public.operational_booking_customers;
create trigger set_operational_booking_customers_updated_at
    before update on public.operational_booking_customers
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_operational_payment_plan_versions_updated_at on public.operational_payment_plan_versions;
create trigger set_operational_payment_plan_versions_updated_at
    before update on public.operational_payment_plan_versions
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_operational_payment_plan_lines_updated_at on public.operational_payment_plan_lines;
create trigger set_operational_payment_plan_lines_updated_at
    before update on public.operational_payment_plan_lines
    for each row execute function crm_private.set_updated_at();

drop trigger if exists audit_operational_bookings on public.operational_bookings;
create trigger audit_operational_bookings
    after insert or update or delete on public.operational_bookings
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_operational_booking_customers on public.operational_booking_customers;
create trigger audit_operational_booking_customers
    after insert or update or delete on public.operational_booking_customers
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_operational_payment_plan_versions on public.operational_payment_plan_versions;
create trigger audit_operational_payment_plan_versions
    after insert or update or delete on public.operational_payment_plan_versions
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_operational_payment_plan_lines on public.operational_payment_plan_lines;
create trigger audit_operational_payment_plan_lines
    after insert or update or delete on public.operational_payment_plan_lines
    for each row execute function crm_private.log_app_change();
```

- [ ] **Step 3: Add atomic booking RPC**

Append a `public.create_operational_booking(jsonb)` function:

```sql
create or replace function public.create_operational_booking(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_unit_id text := nullif(trim(request ->> 'unit_id'), '');
    new_booking_id uuid;
    new_plan_version_id uuid;
    customer_row jsonb;
    plan_line jsonb;
begin
    if not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can create operational bookings';
    end if;

    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if not exists (select 1 from public.units u where u.unit_id = target_unit_id) then
        raise exception 'Unit % does not exist', target_unit_id;
    end if;

    if exists (
        select 1
        from public.operational_bookings b
        where b.unit_id = target_unit_id
          and b.workflow_status = 'active'
    ) then
        raise exception 'An active operational booking already exists for unit %', target_unit_id;
    end if;

    insert into public.operational_bookings (
        unit_id,
        booking_date,
        bba_date,
        agreement_date,
        broker_raw,
        funding_raw,
        funding_bucket,
        status_raw,
        status_bucket,
        booking_note,
        created_by,
        updated_by
    )
    values (
        target_unit_id,
        nullif(request ->> 'booking_date', '')::date,
        nullif(request ->> 'bba_date', '')::date,
        nullif(request ->> 'agreement_date', '')::date,
        nullif(request ->> 'broker_raw', ''),
        nullif(request ->> 'funding_raw', ''),
        nullif(request ->> 'funding_bucket', ''),
        coalesce(nullif(request ->> 'status_raw', ''), 'Booked'),
        coalesce(nullif(request ->> 'status_bucket', ''), 'sold'),
        nullif(request ->> 'booking_note', ''),
        acting_user,
        acting_user
    )
    returning id into new_booking_id;

    for customer_row in select * from jsonb_array_elements(coalesce(request -> 'customers', '[]'::jsonb))
    loop
        insert into public.operational_booking_customers (
            booking_id,
            unit_id,
            applicant_kind,
            sequence_no,
            name_raw,
            mobile_raw,
            email_raw,
            pan_raw,
            uid_raw,
            address_raw,
            city_raw,
            created_by,
            updated_by
        )
        values (
            new_booking_id,
            target_unit_id,
            coalesce(nullif(customer_row ->> 'applicant_kind', ''), 'primary'),
            coalesce(nullif(customer_row ->> 'sequence_no', '')::integer, 1),
            nullif(customer_row ->> 'name_raw', ''),
            nullif(customer_row ->> 'mobile_raw', ''),
            nullif(customer_row ->> 'email_raw', ''),
            nullif(customer_row ->> 'pan_raw', ''),
            nullif(customer_row ->> 'uid_raw', ''),
            nullif(customer_row ->> 'address_raw', ''),
            nullif(customer_row ->> 'city_raw', ''),
            acting_user,
            acting_user
        );
    end loop;

    insert into public.operational_payment_plan_versions (
        booking_id,
        unit_id,
        version_no,
        version_status,
        version_note,
        created_by,
        updated_by
    )
    values (
        new_booking_id,
        target_unit_id,
        1,
        'active',
        nullif(request ->> 'payment_plan_note', ''),
        acting_user,
        acting_user
    )
    returning id into new_plan_version_id;

    for plan_line in select * from jsonb_array_elements(coalesce(request -> 'payment_plan_lines', '[]'::jsonb))
    loop
        insert into public.operational_payment_plan_lines (
            plan_version_id,
            unit_id,
            sequence_no,
            due_date,
            milestone_raw,
            basis_raw,
            due_percent,
            base_amount,
            service_tax_amount,
            gst_percent,
            gst_amount,
            total_amount,
            raw_values,
            created_by,
            updated_by
        )
        values (
            new_plan_version_id,
            target_unit_id,
            (plan_line ->> 'sequence_no')::integer,
            nullif(plan_line ->> 'due_date', '')::date,
            coalesce(nullif(plan_line ->> 'milestone_raw', ''), 'Manual milestone'),
            nullif(plan_line ->> 'basis_raw', ''),
            nullif(plan_line ->> 'due_percent', '')::numeric,
            nullif(plan_line ->> 'base_amount', '')::numeric,
            nullif(plan_line ->> 'service_tax_amount', '')::numeric,
            nullif(plan_line ->> 'gst_percent', '')::numeric,
            nullif(plan_line ->> 'gst_amount', '')::numeric,
            nullif(plan_line ->> 'total_amount', '')::numeric,
            coalesce(plan_line -> 'raw_values', '{}'::jsonb),
            acting_user,
            acting_user
        );
    end loop;

    return new_booking_id;
end;
$$;

revoke all on function public.create_operational_booking(jsonb) from public, anon;
grant execute on function public.create_operational_booking(jsonb) to authenticated;
```

- [ ] **Step 4: Add effective views**

Append views that keep imported data visible and add operational rows:

```sql
create or replace view public.effective_bookings
with (security_invoker = true)
as
select
    b.id,
    b.unit_id,
    b.booking_date,
    b.bba_date,
    b.agreement_date,
    b.broker_raw,
    'imported_excel'::text as source_kind,
    b.source_file,
    b.source_sheet,
    b.source_row,
    b.imported_at as created_at
from public.bookings b
union all
select
    ob.id,
    ob.unit_id,
    ob.booking_date,
    ob.bba_date,
    ob.agreement_date,
    ob.broker_raw,
    ob.source_kind,
    'manual_booking'::text as source_file,
    'operational_booking'::text as source_sheet,
    null::integer as source_row,
    ob.created_at
from public.operational_bookings ob
where ob.workflow_status = 'active';

create or replace view public.effective_payment_plan_rows
with (security_invoker = true)
as
select
    p.id,
    p.import_batch_id,
    p.unit_id,
    p.sequence_no,
    null::date as due_date,
    p.milestone_raw,
    p.milestone_bucket,
    null::text as basis_raw,
    p.due_percent,
    null::numeric(14, 2) as base_amount,
    null::numeric(14, 2) as service_tax_amount,
    null::numeric(8, 4) as gst_percent,
    null::numeric(14, 2) as gst_amount,
    p.due_amount as total_amount,
    p.due_amount,
    p.raw_values,
    'imported_excel'::text as source_kind,
    p.source_file,
    p.source_sheet,
    p.source_row,
    p.imported_at
from public.payment_plan_milestones p
union all
select
    l.id,
    null::uuid as import_batch_id,
    l.unit_id,
    l.sequence_no,
    l.due_date,
    l.milestone_raw,
    null::text as milestone_bucket,
    l.basis_raw,
    l.due_percent,
    l.base_amount,
    l.service_tax_amount,
    l.gst_percent,
    l.gst_amount,
    l.total_amount,
    l.total_amount as due_amount,
    l.raw_values,
    l.source_kind,
    l.source_file,
    l.source_sheet,
    l.source_row,
    l.created_at as imported_at
from public.operational_payment_plan_lines l
join public.operational_payment_plan_versions v on v.id = l.plan_version_id
join public.operational_bookings b on b.id = v.booking_id
where v.version_status = 'active'
  and b.workflow_status = 'active';
```

Also replace `effective_units`, `ledger_unit_summaries`, and `ledger_payment_plan_rows` so operational bookings and payment plans are visible:

```sql
create or replace view public.effective_units
with (security_invoker = true)
as
select
    u.id,
    u.import_batch_id,
    u.unit_id,
    u.tower,
    coalesce(e.floor_raw, u.floor_raw) as floor_raw,
    u.raw_flat_no,
    coalesce(e.unit_type_raw, u.unit_type_raw) as unit_type_raw,
    coalesce(e.status_raw, ob.status_raw, u.current_status_raw) as current_status_raw,
    coalesce(e.status_bucket, ob.status_bucket, u.status_bucket) as status_bucket,
    coalesce(e.funding_raw, ob.funding_raw, u.funding_raw) as funding_raw,
    coalesce(e.funding_bucket, ob.funding_bucket, u.funding_bucket) as funding_bucket,
    u.area_bba_sq_ft,
    u.diff_area_sq_ft,
    u.super_area_sq_ft,
    u.price_psf,
    u.total_due_with_tax,
    u.amount_received_with_tax,
    u.balance_amount,
    u.bsp_due_pct,
    u.total_received_pct,
    coalesce(e.broker_raw, ob.broker_raw, u.broker_raw) as broker_raw,
    e.correction_note as unit_correction_note,
    e.updated_at as unit_corrected_at,
    u.source_file,
    u.source_sheet,
    u.source_row,
    u.imported_at
from public.units u
left join public.unit_field_edits e on e.unit_id = u.unit_id
left join public.operational_bookings ob
    on ob.unit_id = u.unit_id
   and ob.workflow_status = 'active'
where crm_private.current_app_role() is not null;
```

Recreate `ledger_unit_summaries` from migration 004, but change the payment-plan aggregate source to `public.effective_payment_plan_rows` and use:

```sql
sum(coalesce(total_amount, due_amount, 0)) as payment_plan_due_total
```

Recreate `ledger_payment_plan_rows` from migration 004, but source it from `public.effective_payment_plan_rows` and include:

```sql
due_date,
basis_raw,
base_amount,
service_tax_amount,
gst_percent,
gst_amount,
total_amount,
source_kind
```

- [ ] **Step 5: Add grants and comments**

Append:

```sql
grant select on public.effective_bookings to authenticated;
grant select on public.effective_payment_plan_rows to authenticated;
grant select on public.effective_units to authenticated;
grant select on public.ledger_unit_summaries to authenticated;
grant select on public.ledger_payment_plan_rows to authenticated;

comment on table public.operational_bookings is
    'Operational new-sale booking records. Imported booking evidence remains unchanged.';
comment on table public.operational_booking_customers is
    'Operational customer details for new-sale bookings. Contains PII and is role-restricted.';
comment on table public.operational_payment_plan_versions is
    'Version header for operational payment plans created after import.';
comment on table public.operational_payment_plan_lines is
    'Operational payment-plan rows with all manual entry fields and raw_values preserved.';
comment on view public.effective_payment_plan_rows is
    'Read surface that unions imported payment-plan evidence with active operational booking payment plans.';
```

- [ ] **Step 6: Run migration SQL tests**

Run:

```powershell
python -m unittest tests.test_migration_sql
```

Expected: all migration SQL tests pass.

## Task 3: Add Frontend Booking Types And Pure Model Tests

**Files:**
- Create: `apps/crm-web/src/features/bookings/types.ts`
- Create: `apps/crm-web/src/features/bookings/bookingWorkflowModel.ts`
- Create: `apps/crm-web/src/features/bookings/bookingWorkflowModel.test.ts`

- [ ] **Step 1: Add booking types**

Create `apps/crm-web/src/features/bookings/types.ts`:

```ts
export type BookingCustomerDraft = {
  applicantKind: "primary" | "co_applicant";
  sequenceNo: number;
  nameRaw: string;
  mobileRaw: string;
  emailRaw: string;
  panRaw: string;
  uidRaw: string;
  addressRaw: string;
  cityRaw: string;
};

export type BookingPaymentPlanDraftLine = {
  localId: string;
  dueDate: string;
  milestoneRaw: string;
  basisRaw: string;
  duePercent: string;
  baseAmount: string;
  serviceTaxAmount: string;
  gstPercent: string;
  gstAmount: string;
  totalAmount: string;
};

export type BookingWorkflowDraft = {
  unitId: string;
  bookingDate: string;
  bbaDate: string;
  agreementDate: string;
  brokerRaw: string;
  fundingRaw: string;
  fundingBucket: string;
  statusRaw: string;
  statusBucket: string;
  bookingNote: string;
  paymentPlanNote: string;
  customers: BookingCustomerDraft[];
  paymentPlanLines: BookingPaymentPlanDraftLine[];
};

export type BookingValidationResult = {
  valid: boolean;
  errors: string[];
};
```

- [ ] **Step 2: Write failing model tests**

Create `apps/crm-web/src/features/bookings/bookingWorkflowModel.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  buildCreateOperationalBookingPayload,
  createEmptyBookingDraft,
  validateBookingDraft,
} from "./bookingWorkflowModel";

describe("booking workflow model", () => {
  it("requires booking date, primary customer signal, and at least one payment-plan line", () => {
    const draft = createEmptyBookingDraft("K1-999");

    const result = validateBookingDraft(draft);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Booking date is required.");
    expect(result.errors).toContain("Primary customer name or mobile is required.");
    expect(result.errors).toContain("At least one payment-plan row is required.");
  });

  it("keeps all payment-plan data fields in the RPC payload", () => {
    const draft = createEmptyBookingDraft("K1-999");
    draft.bookingDate = "2026-07-04";
    draft.brokerRaw = "Direct";
    draft.fundingRaw = "Self";
    draft.customers[0].nameRaw = "Asha Buyer";
    draft.customers[0].mobileRaw = "9999999999";
    draft.paymentPlanLines.push({
      localId: "line-1",
      dueDate: "2026-07-10",
      milestoneRaw: "At the time of Booking",
      basisRaw: "Basic Sale Price",
      duePercent: "10",
      baseAmount: "600000",
      serviceTaxAmount: "",
      gstPercent: "12",
      gstAmount: "72000",
      totalAmount: "672000",
    });

    const payload = buildCreateOperationalBookingPayload(draft);

    expect(payload).toMatchObject({
      unit_id: "K1-999",
      booking_date: "2026-07-04",
      broker_raw: "Direct",
      funding_raw: "Self",
      status_raw: "Booked",
      status_bucket: "sold",
    });
    expect(payload.customers[0]).toMatchObject({
      applicant_kind: "primary",
      sequence_no: 1,
      name_raw: "Asha Buyer",
      mobile_raw: "9999999999",
    });
    expect(payload.payment_plan_lines[0]).toMatchObject({
      sequence_no: 1,
      due_date: "2026-07-10",
      milestone_raw: "At the time of Booking",
      basis_raw: "Basic Sale Price",
      due_percent: 10,
      base_amount: 600000,
      service_tax_amount: null,
      gst_percent: 12,
      gst_amount: 72000,
      total_amount: 672000,
      raw_values: {
        dueDate: "2026-07-10",
        milestoneRaw: "At the time of Booking",
        basisRaw: "Basic Sale Price",
        duePercent: "10",
        baseAmount: "600000",
        serviceTaxAmount: "",
        gstPercent: "12",
        gstAmount: "72000",
        totalAmount: "672000",
      },
    });
  });
});
```

- [ ] **Step 3: Run the model test and confirm failure**

Run:

```powershell
pnpm --dir apps/crm-web test apps/crm-web/src/features/bookings/bookingWorkflowModel.test.ts
```

Expected: fails because `bookingWorkflowModel.ts` does not exist.

## Task 4: Implement Booking Workflow Model

**Files:**
- Modify: `apps/crm-web/src/features/bookings/bookingWorkflowModel.ts`

- [ ] **Step 1: Add pure helper implementation**

Create `apps/crm-web/src/features/bookings/bookingWorkflowModel.ts`:

```ts
import type {
  BookingPaymentPlanDraftLine,
  BookingValidationResult,
  BookingWorkflowDraft,
} from "./types";

export function createEmptyBookingDraft(unitId: string): BookingWorkflowDraft {
  return {
    unitId,
    bookingDate: "",
    bbaDate: "",
    agreementDate: "",
    brokerRaw: "",
    fundingRaw: "",
    fundingBucket: "",
    statusRaw: "Booked",
    statusBucket: "sold",
    bookingNote: "",
    paymentPlanNote: "",
    customers: [
      {
        applicantKind: "primary",
        sequenceNo: 1,
        nameRaw: "",
        mobileRaw: "",
        emailRaw: "",
        panRaw: "",
        uidRaw: "",
        addressRaw: "",
        cityRaw: "",
      },
    ],
    paymentPlanLines: [],
  };
}

export function validateBookingDraft(draft: BookingWorkflowDraft): BookingValidationResult {
  const errors: string[] = [];
  const primaryCustomer = draft.customers.find((customer) => customer.applicantKind === "primary");

  if (!draft.bookingDate.trim()) errors.push("Booking date is required.");
  if (!primaryCustomer?.nameRaw.trim() && !primaryCustomer?.mobileRaw.trim()) {
    errors.push("Primary customer name or mobile is required.");
  }
  if (!draft.paymentPlanLines.length) errors.push("At least one payment-plan row is required.");

  draft.paymentPlanLines.forEach((line, index) => {
    const rowLabel = `Payment-plan row ${index + 1}`;
    if (!line.milestoneRaw.trim()) errors.push(`${rowLabel}: milestone is required.`);
    if (
      parseNullableNumber(line.duePercent) === null &&
      parseNullableNumber(line.totalAmount) === null &&
      parseNullableNumber(line.baseAmount) === null
    ) {
      errors.push(`${rowLabel}: enter due percent, base amount, or total amount.`);
    }
  });

  return { valid: errors.length === 0, errors };
}

export function buildCreateOperationalBookingPayload(draft: BookingWorkflowDraft) {
  return {
    unit_id: draft.unitId,
    booking_date: blankToNull(draft.bookingDate),
    bba_date: blankToNull(draft.bbaDate),
    agreement_date: blankToNull(draft.agreementDate),
    broker_raw: blankToNull(draft.brokerRaw),
    funding_raw: blankToNull(draft.fundingRaw),
    funding_bucket: blankToNull(draft.fundingBucket),
    status_raw: blankToNull(draft.statusRaw) ?? "Booked",
    status_bucket: blankToNull(draft.statusBucket) ?? "sold",
    booking_note: blankToNull(draft.bookingNote),
    payment_plan_note: blankToNull(draft.paymentPlanNote),
    customers: draft.customers.map((customer) => ({
      applicant_kind: customer.applicantKind,
      sequence_no: customer.sequenceNo,
      name_raw: blankToNull(customer.nameRaw),
      mobile_raw: blankToNull(customer.mobileRaw),
      email_raw: blankToNull(customer.emailRaw),
      pan_raw: blankToNull(customer.panRaw),
      uid_raw: blankToNull(customer.uidRaw),
      address_raw: blankToNull(customer.addressRaw),
      city_raw: blankToNull(customer.cityRaw),
    })),
    payment_plan_lines: draft.paymentPlanLines.map((line, index) => buildPaymentPlanLinePayload(line, index)),
  };
}

function buildPaymentPlanLinePayload(line: BookingPaymentPlanDraftLine, index: number) {
  return {
    sequence_no: index + 1,
    due_date: blankToNull(line.dueDate),
    milestone_raw: blankToNull(line.milestoneRaw) ?? "Manual milestone",
    basis_raw: blankToNull(line.basisRaw),
    due_percent: parseNullableNumber(line.duePercent),
    base_amount: parseNullableNumber(line.baseAmount),
    service_tax_amount: parseNullableNumber(line.serviceTaxAmount),
    gst_percent: parseNullableNumber(line.gstPercent),
    gst_amount: parseNullableNumber(line.gstAmount),
    total_amount: parseNullableNumber(line.totalAmount),
    raw_values: {
      dueDate: line.dueDate,
      milestoneRaw: line.milestoneRaw,
      basisRaw: line.basisRaw,
      duePercent: line.duePercent,
      baseAmount: line.baseAmount,
      serviceTaxAmount: line.serviceTaxAmount,
      gstPercent: line.gstPercent,
      gstAmount: line.gstAmount,
      totalAmount: line.totalAmount,
    },
  };
}

function blankToNull(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseNullableNumber(value: string) {
  const trimmed = value.replace(/,/g, "").trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}
```

- [ ] **Step 2: Run the model test**

Run:

```powershell
pnpm --dir apps/crm-web test apps/crm-web/src/features/bookings/bookingWorkflowModel.test.ts
```

Expected: the new model tests pass.

## Task 5: Expand Payment-Plan Normalizer Display Fields

**Files:**
- Modify: `apps/crm-web/src/features/units/paymentPlanNormalizer.ts`
- Modify: `apps/crm-web/src/features/units/paymentPlanNormalizer.test.ts`

- [ ] **Step 1: Add failing normalizer tests**

Add tests that prove imported rows and operational rows expose all fields:

```ts
it("uses operational typed payment-plan values without changing raw values", () => {
  const rawValues = {
    dueDate: "2026-07-10",
    milestoneRaw: "At the time of Booking",
    basisRaw: "Basic Sale Price",
    duePercent: "10",
    baseAmount: "600000",
    serviceTaxAmount: "",
    gstPercent: "12",
    gstAmount: "72000",
    totalAmount: "672000",
  };

  const normalized = normalizePaymentPlan({
    due_date: "2026-07-10",
    milestone_raw: "At the time of Booking",
    basis_raw: "Basic Sale Price",
    due_percent: 10,
    base_amount: 600000,
    service_tax_amount: null,
    gst_percent: 12,
    gst_amount: 72000,
    total_amount: 672000,
    raw_values: rawValues,
  });

  expect(normalized.originalMilestone).toBe("At the time of Booking");
  expect(normalized.normalizedBucket).toBe("booking");
  expect(normalized.dueDate).toBe("2026-07-10");
  expect(normalized.basis).toBe("Basic Sale Price");
  expect(normalized.duePercent).toBe(10);
  expect(normalized.baseAmount).toBe(600000);
  expect(normalized.gstPercent).toBe(12);
  expect(normalized.gstAmount).toBe(72000);
  expect(normalized.totalAmount).toBe(672000);
  expect(rawValues.milestoneRaw).toBe("At the time of Booking");
});
```

- [ ] **Step 2: Run the normalizer test and confirm failure**

Run:

```powershell
pnpm --dir apps/crm-web test apps/crm-web/src/features/units/paymentPlanNormalizer.test.ts
```

Expected: fails because the new fields are not returned yet.

- [ ] **Step 3: Extend types and normalizer helpers**

Update `NormalizedPaymentPlan` and `PaymentPlanSourceRow` with:

```ts
  dueDate: string | null;
  baseAmount: number | null;
  serviceTaxAmount: number | null;
  gstPercent: number | null;
  gstAmount: number | null;
  totalAmount: number | null;
```

Add optional source fields:

```ts
  due_date?: string | null;
  basis_raw?: string | null;
  base_amount?: number | string | null;
  service_tax_amount?: number | string | null;
  gst_percent?: number | string | null;
  gst_amount?: number | string | null;
  total_amount?: number | string | null;
```

Use typed values first, then raw values:

```ts
function paymentPlanDueDate(row: PaymentPlanSourceRow) {
  if (row.due_date) return row.due_date;
  const raw = row.raw_values;
  const candidate = raw?.dueDate ?? raw?.date ?? raw?.c1;
  return typeof candidate === "string" && candidate.trim() ? candidate.trim() : null;
}

function paymentPlanBaseAmount(row: PaymentPlanSourceRow) {
  return numericValue(row.base_amount ?? row.raw_values?.baseAmount ?? row.raw_values?.basic ?? row.raw_values?.c2);
}

function paymentPlanServiceTaxAmount(row: PaymentPlanSourceRow) {
  return numericValue(row.service_tax_amount ?? row.raw_values?.serviceTaxAmount ?? row.raw_values?.serviceTax ?? row.raw_values?.c3);
}

function paymentPlanGstPercent(row: PaymentPlanSourceRow) {
  return numericValue(row.gst_percent ?? row.raw_values?.gstPercent ?? row.raw_values?.gstRate);
}

function paymentPlanGstAmount(row: PaymentPlanSourceRow) {
  return numericValue(row.gst_amount ?? row.raw_values?.gstAmount ?? row.raw_values?.gst ?? row.raw_values?.c4);
}

function paymentPlanTotalAmount(row: PaymentPlanSourceRow) {
  return numericValue(row.total_amount ?? row.due_amount ?? row.raw_values?.totalAmount ?? row.raw_values?.total ?? row.raw_values?.c5);
}
```

Update `normalizePaymentPlan` to return those fields.

- [ ] **Step 4: Run normalizer tests**

Run:

```powershell
pnpm --dir apps/crm-web test apps/crm-web/src/features/units/paymentPlanNormalizer.test.ts
```

Expected: all normalizer tests pass.

## Task 6: Add Role Helper For Booking Management

**Files:**
- Modify: `apps/crm-web/src/lib/roles.ts`
- Modify: `apps/crm-web/src/lib/roles.test.ts`

- [ ] **Step 1: Add failing role tests**

Add:

```ts
import { canManageBookings } from "./roles";

it("allows only admin and management to create operational bookings in v1", () => {
  expect(canManageBookings("admin")).toBe(true);
  expect(canManageBookings("management")).toBe(true);
  expect(canManageBookings("accounts")).toBe(false);
  expect(canManageBookings("crm_staff")).toBe(false);
  expect(canManageBookings("legal")).toBe(false);
  expect(canManageBookings(null)).toBe(false);
});
```

- [ ] **Step 2: Run role tests and confirm failure**

Run:

```powershell
pnpm --dir apps/crm-web test apps/crm-web/src/lib/roles.test.ts
```

Expected: fails because `canManageBookings` is not exported.

- [ ] **Step 3: Implement helper**

In `apps/crm-web/src/lib/roles.ts`, add:

```ts
const bookingManagerRoles = new Set<AppRole>(["admin", "management"]);

export function canManageBookings(role: AppRole | null | undefined) {
  return role ? bookingManagerRoles.has(role) : false;
}
```

- [ ] **Step 4: Run role tests**

Run:

```powershell
pnpm --dir apps/crm-web test apps/crm-web/src/lib/roles.test.ts
```

Expected: all role tests pass.

## Task 7: Add Booking API Wrapper

**Files:**
- Create: `apps/crm-web/src/features/bookings/api.ts`
- Modify: `apps/crm-web/src/features/units/api.ts`

- [ ] **Step 1: Add API wrapper**

Create:

```ts
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { BookingWorkflowDraft } from "./types";
import { buildCreateOperationalBookingPayload } from "./bookingWorkflowModel";

export async function createOperationalBooking(draft: BookingWorkflowDraft) {
  const { data, error } = await supabase.rpc("create_operational_booking", {
    request: buildCreateOperationalBookingPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export function useRefreshBookingWorkflow() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["units"] }),
      queryClient.invalidateQueries({ queryKey: ["unit-detail"] }),
      queryClient.invalidateQueries({ queryKey: ["ledger"] }),
    ]);
}
```

- [ ] **Step 2: Update Unit Detail reads to effective views**

In `apps/crm-web/src/features/units/api.ts`, change:

```ts
supabase
  .from("bookings")
```

to:

```ts
supabase
  .from("effective_bookings")
```

Change:

```ts
supabase
  .from("payment_plan_milestones")
```

to:

```ts
supabase
  .from("effective_payment_plan_rows")
```

Include the expanded payment-plan fields in the `select` string:

```ts
"id,unit_id,sequence_no,due_date,milestone_raw,milestone_bucket,basis_raw,due_percent,base_amount,service_tax_amount,gst_percent,gst_amount,total_amount,due_amount,raw_values,source_kind,source_file,source_sheet,source_row"
```

- [ ] **Step 3: Run typecheck**

Run:

```powershell
pnpm --dir apps/crm-web typecheck
```

Expected: type errors identify every type that still lacks new fields.

## Task 8: Update Frontend Types

**Files:**
- Modify: `apps/crm-web/src/features/units/types.ts`
- Modify: `apps/crm-web/src/features/ledger/types.ts`

- [ ] **Step 1: Add effective source fields**

Add to `BookingRow`:

```ts
  source_kind: "imported_excel" | "operational_booking";
  created_at?: string;
```

Add to `PaymentPlanMilestone` and `LedgerPaymentPlanRow`:

```ts
  due_date: string | null;
  basis_raw: string | null;
  base_amount: number | null;
  service_tax_amount: number | null;
  gst_percent: number | null;
  gst_amount: number | null;
  total_amount: number | null;
  source_kind: "imported_excel" | "operational_booking";
```

- [ ] **Step 2: Run typecheck**

Run:

```powershell
pnpm --dir apps/crm-web typecheck
```

Expected: remaining errors are in render code that has not been updated yet.

## Task 9: Build Booking Workflow Drawer

**Files:**
- Create: `apps/crm-web/src/features/bookings/BookingWorkflowDrawer.tsx`
- Modify: `apps/crm-web/src/styles.css`

- [ ] **Step 1: Create the drawer component**

Create a drawer that follows the existing `EditDrawers.tsx` visual pattern:

```tsx
import { FormEvent, useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { compactText, formatCurrency, formatPercent } from "../../lib/format";
import { normalizePaymentPlan } from "../units/paymentPlanNormalizer";
import { createOperationalBooking, useRefreshBookingWorkflow } from "./api";
import {
  createEmptyBookingDraft,
  validateBookingDraft,
} from "./bookingWorkflowModel";
import type { BookingPaymentPlanDraftLine, BookingWorkflowDraft } from "./types";

type BookingWorkflowDrawerProps = {
  open: boolean;
  unitId: string;
  onClose: () => void;
};

export function BookingWorkflowDrawer({ open, unitId, onClose }: BookingWorkflowDrawerProps) {
  const refresh = useRefreshBookingWorkflow();
  const [draft, setDraft] = useState<BookingWorkflowDraft>(() => createEmptyBookingDraft(unitId));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) setDraft(createEmptyBookingDraft(unitId));
  }, [open, unitId]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateBookingDraft(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      await createOperationalBooking(draft);
      await refresh();
      onClose();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to create booking."]);
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof BookingWorkflowDraft>(key: K, value: BookingWorkflowDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer booking-drawer" aria-label={`Book ${unitId}`}>
        <div className="drawer-header">
          <h2>Book {unitId}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close">
            <X size={17} />
          </button>
        </div>

        <form className="drawer-form booking-form" onSubmit={handleSubmit}>
          <section className="booking-form-section">
            <h3>Customer</h3>
            <Field label="Name" value={draft.customers[0].nameRaw} onChange={(value) => updatePrimaryCustomer("nameRaw", value)} />
            <Field label="Mobile" value={draft.customers[0].mobileRaw} onChange={(value) => updatePrimaryCustomer("mobileRaw", value)} />
            <Field label="Email" value={draft.customers[0].emailRaw} onChange={(value) => updatePrimaryCustomer("emailRaw", value)} />
            <Field label="PAN" value={draft.customers[0].panRaw} onChange={(value) => updatePrimaryCustomer("panRaw", value)} />
            <Field label="UID" value={draft.customers[0].uidRaw} onChange={(value) => updatePrimaryCustomer("uidRaw", value)} />
            <Field label="City" value={draft.customers[0].cityRaw} onChange={(value) => updatePrimaryCustomer("cityRaw", value)} />
            <label>
              <span>Address</span>
              <textarea
                rows={3}
                value={draft.customers[0].addressRaw}
                onChange={(event) => updatePrimaryCustomer("addressRaw", event.target.value)}
              />
            </label>
          </section>

          <section className="booking-form-section">
            <h3>Booking</h3>
            <Field label="Booking Date" type="date" value={draft.bookingDate} onChange={(value) => update("bookingDate", value)} />
            <Field label="BBA Date" type="date" value={draft.bbaDate} onChange={(value) => update("bbaDate", value)} />
            <Field label="Agreement Date" type="date" value={draft.agreementDate} onChange={(value) => update("agreementDate", value)} />
            <Field label="Broker / Source" value={draft.brokerRaw} onChange={(value) => update("brokerRaw", value)} />
            <Field label="Funding" value={draft.fundingRaw} onChange={(value) => update("fundingRaw", value)} />
          </section>

          <section className="booking-form-section booking-payment-plan-section">
            <div className="section-title-row">
              <h3>Payment Plan</h3>
              <button type="button" className="text-button" onClick={addPaymentPlanLine}>
                <Plus size={14} />
                Add Row
              </button>
            </div>
            <PaymentPlanEditor
              lines={draft.paymentPlanLines}
              onChange={(paymentPlanLines) => update("paymentPlanLines", paymentPlanLines)}
            />
          </section>

          {errors.length ? (
            <div className="form-error">
              {errors.map((error) => (
                <div key={error}>{error}</div>
              ))}
            </div>
          ) : null}

          <button type="submit" className="primary-button" disabled={saving}>
            Create booking
          </button>
        </form>
      </aside>
    </div>
  );

  function updatePrimaryCustomer(key: keyof BookingWorkflowDraft["customers"][number], value: string) {
    setDraft((current) => ({
      ...current,
      customers: [{ ...current.customers[0], [key]: value }],
    }));
  }

  function addPaymentPlanLine() {
    setDraft((current) => ({
      ...current,
      paymentPlanLines: [...current.paymentPlanLines, createPaymentPlanLine()],
    }));
  }
}

function PaymentPlanEditor({
  lines,
  onChange,
}: {
  lines: BookingPaymentPlanDraftLine[];
  onChange: (lines: BookingPaymentPlanDraftLine[]) => void;
}) {
  if (!lines.length) return <p className="muted">No payment-plan rows added.</p>;

  return (
    <div className="booking-plan-list">
      {lines.map((line, index) => {
        const normalized = normalizePaymentPlan({
          due_date: line.dueDate || null,
          milestone_raw: line.milestoneRaw,
          basis_raw: line.basisRaw || null,
          due_percent: line.duePercent || null,
          base_amount: line.baseAmount || null,
          service_tax_amount: line.serviceTaxAmount || null,
          gst_percent: line.gstPercent || null,
          gst_amount: line.gstAmount || null,
          total_amount: line.totalAmount || null,
          raw_values: line,
        });

        return (
          <div className="booking-plan-row" key={line.localId}>
            <Field label="Date" type="date" value={line.dueDate} onChange={(value) => updateLine(index, "dueDate", value)} />
            <Field label="Milestone" value={line.milestoneRaw} onChange={(value) => updateLine(index, "milestoneRaw", value)} />
            <Field label="Basis" value={line.basisRaw} onChange={(value) => updateLine(index, "basisRaw", value)} />
            <Field label="Due %" value={line.duePercent} onChange={(value) => updateLine(index, "duePercent", value)} />
            <Field label="Base" value={line.baseAmount} onChange={(value) => updateLine(index, "baseAmount", value)} />
            <Field label="Service Tax" value={line.serviceTaxAmount} onChange={(value) => updateLine(index, "serviceTaxAmount", value)} />
            <Field label="GST %" value={line.gstPercent} onChange={(value) => updateLine(index, "gstPercent", value)} />
            <Field label="GST" value={line.gstAmount} onChange={(value) => updateLine(index, "gstAmount", value)} />
            <Field label="Total" value={line.totalAmount} onChange={(value) => updateLine(index, "totalAmount", value)} />
            <div className="booking-plan-preview">
              <span>{compactText(normalized.normalizedBucket)}</span>
              <span>{compactText(normalized.constructionStage)}</span>
              <span>{formatPercent(normalized.duePercent)}</span>
              <span>{formatCurrency(normalized.totalAmount)}</span>
            </div>
            <button type="button" className="icon-button" title="Remove row" onClick={() => removeLine(index)}>
              <Trash2 size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );

  function updateLine(index: number, key: keyof BookingPaymentPlanDraftLine, value: string) {
    onChange(lines.map((line, lineIndex) => (lineIndex === index ? { ...line, [key]: value } : line)));
  }

  function removeLine(index: number) {
    onChange(lines.filter((_, lineIndex) => lineIndex !== index));
  }
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label>
      <span>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function createPaymentPlanLine(): BookingPaymentPlanDraftLine {
  return {
    localId: crypto.randomUUID(),
    dueDate: "",
    milestoneRaw: "",
    basisRaw: "",
    duePercent: "",
    baseAmount: "",
    serviceTaxAmount: "",
    gstPercent: "",
    gstAmount: "",
    totalAmount: "",
  };
}
```

- [ ] **Step 2: Add drawer styles**

Add compact styles in `apps/crm-web/src/styles.css`:

```css
.booking-drawer {
  width: min(960px, calc(100vw - 24px));
}

.booking-form {
  gap: 18px;
}

.booking-form-section {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.booking-form-section h3,
.booking-payment-plan-section .section-title-row {
  grid-column: 1 / -1;
}

.booking-plan-list {
  grid-column: 1 / -1;
  display: grid;
  gap: 12px;
}

.booking-plan-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(120px, 1fr)) auto;
  gap: 10px;
  align-items: end;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.booking-plan-preview {
  grid-column: 1 / -2;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--muted);
  font-size: 12px;
}

@media (max-width: 760px) {
  .booking-plan-row {
    grid-template-columns: 1fr;
  }

  .booking-plan-preview {
    grid-column: 1;
  }
}
```

- [ ] **Step 3: Run typecheck**

Run:

```powershell
pnpm --dir apps/crm-web typecheck
```

Expected: type errors are limited to missing imports/integration.

## Task 10: Integrate Booking Drawer Into Unit Detail

**Files:**
- Modify: `apps/crm-web/src/features/units/UnitDetail.tsx`

- [ ] **Step 1: Add action state and permission gate**

Import:

```ts
import { CalendarPlus } from "lucide-react";
import { canManageBookings, canViewPii } from "../../lib/roles";
import { BookingWorkflowDrawer } from "../bookings/BookingWorkflowDrawer";
```

Add state:

```ts
const [bookingDrawerOpen, setBookingDrawerOpen] = useState(false);
```

Compute:

```ts
const canCreateBooking = canManageBookings(profile.role) && !detail.data?.booking;
```

- [ ] **Step 2: Add `Book Unit` button**

In the detail header action area, show both edit and book actions:

```tsx
{canCreateBooking ? (
  <button type="button" className="secondary-button compact" onClick={() => setBookingDrawerOpen(true)}>
    <CalendarPlus size={15} />
    Book Unit
  </button>
) : null}
```

Keep the existing `Edit` button.

- [ ] **Step 3: Mount drawer**

Near the existing drawers:

```tsx
<BookingWorkflowDrawer
  open={bookingDrawerOpen}
  unitId={unit.unit_id}
  onClose={() => setBookingDrawerOpen(false)}
/>
```

- [ ] **Step 4: Run typecheck**

Run:

```powershell
pnpm --dir apps/crm-web typecheck
```

Expected: Unit Detail compiles.

## Task 11: Update Payment Plan Tables And Ledger Types

**Files:**
- Modify: `apps/crm-web/src/features/units/ledgerColumns.tsx`
- Modify: `apps/crm-web/src/features/ledger/LedgerRowsTable.tsx`
- Modify: `apps/crm-web/src/features/ledger/types.ts`
- Modify: `apps/crm-web/src/features/ledger/filtering.ts`

- [ ] **Step 1: Add visible Payment Plan columns**

In `paymentPlanColumns`, add these columns after sequence:

```ts
{ key: "dueDate", header: "Due Date", render: (row) => formatDate(normalizePaymentPlan(row).dueDate) },
{
  key: "base",
  header: "Base",
  align: "right",
  render: (row) => formatCurrency(normalizePaymentPlan(row).baseAmount),
},
{
  key: "serviceTax",
  header: "Service Tax",
  align: "right",
  render: (row) => formatCurrency(normalizePaymentPlan(row).serviceTaxAmount),
},
{
  key: "gstRate",
  header: "GST %",
  align: "right",
  render: (row) => formatPercent(normalizePaymentPlan(row).gstPercent),
},
{
  key: "gst",
  header: "GST",
  align: "right",
  render: (row) => formatCurrency(normalizePaymentPlan(row).gstAmount),
},
{
  key: "total",
  header: "Total",
  align: "right",
  render: (row) => formatCurrency(normalizePaymentPlan(row).totalAmount ?? paymentPlanDueAmount(row)),
},
```

Keep existing source and source values columns.

- [ ] **Step 2: Update Ledger Payment Plan header/cells**

In `LedgerRowsTable.tsx`, add matching header cells:

```tsx
<th>Due Date</th>
<th className="numeric">Base</th>
<th className="numeric">Service Tax</th>
<th className="numeric">GST %</th>
<th className="numeric">GST</th>
<th className="numeric">Total</th>
```

Add matching row cells using `normalizePaymentPlan(row)`.

- [ ] **Step 3: Include source kind in search**

In `filtering.ts`, include `row.source_kind` and the new GST/total fields in the searchable text for payment-plan rows:

```ts
row.source_kind,
row.basis_raw,
row.gst_percent,
row.gst_amount,
row.total_amount,
```

- [ ] **Step 4: Run frontend tests and typecheck**

Run:

```powershell
pnpm --dir apps/crm-web test
pnpm --dir apps/crm-web typecheck
```

Expected: all frontend tests and typecheck pass.

## Task 12: Verify End To End Locally

**Files:**
- No code files.

- [ ] **Step 1: Build the frontend**

Run:

```powershell
pnpm --dir apps/crm-web build
```

Expected: build passes. The existing Vite chunk-size warning may remain.

- [ ] **Step 2: Start or reuse the dev server**

Run:

```powershell
pnpm --dir apps/crm-web dev
```

Expected: Vite serves on `http://127.0.0.1:5173` or the next available local port.

- [ ] **Step 3: Browser QA**

Use the in-app browser:

1. Open `http://127.0.0.1:5173/ledger`.
2. Confirm Receipt rows still show `Mode of Payment`.
3. Confirm Demand rows still show `GST %`.
4. Confirm Payment Plan rows show `Original Milestone`, `Normalized Bucket`, `Construction Stage`, `Due %`, `Basis`, `Base`, `Service Tax`, `GST %`, `GST`, `Total`, `Confidence`, `Review Reason`, `Source`, and `Source Values`.
5. Open Unit Detail as an admin or management user.
6. Select a unit that has no current booking.
7. Confirm `Book Unit` appears.
8. Enter customer, booking, and payment-plan rows.
9. Submit and confirm the drawer closes.
10. Confirm Unit Detail Payment Plan shows the new operational row with `manual_booking / operational_payment_plan / row -`.
11. Confirm Ledger Payment Plan tab shows the new row after refresh.
12. Confirm there are no browser console errors.

## Task 13: Apply Live Migration And Update Runbook

**Files:**
- Modify: `docs/live-supabase-import-runbook.md`

- [ ] **Step 1: Apply migration to Supabase**

Use the same live Supabase process used for migrations 001 to 005. Apply `migrations/006_operational_booking_payment_plan.sql` to project `qsdkustmefgklvdhqwji` with migration name:

```text
operational_booking_payment_plan
```

Expected: SQL completes without errors.

- [ ] **Step 2: Add runbook entry**

Update `docs/live-supabase-import-runbook.md` under `Applied Migrations`:

```markdown
- `operational_booking_payment_plan`
```

Add a short safety note:

```markdown
Operational booking/payment-plan records are stored separately from imported Excel evidence. The Ledger and Unit Detail read effective views that include both imported rows and active operational rows. Imported source tables remain immutable to browser clients.
```

## Task 14: Final Verification

**Files:**
- No code files.

- [ ] **Step 1: Run all local checks**

Run:

```powershell
python -m unittest
pnpm --dir apps/crm-web test
pnpm --dir apps/crm-web typecheck
pnpm --dir apps/crm-web build
```

Expected:

- Python unittest suite passes.
- Vitest suite passes.
- TypeScript typecheck passes.
- Vite build passes, allowing the existing chunk-size warning.

- [ ] **Step 2: Confirm import-table immutability**

Run:

```powershell
rg -n "insert into public\\.payment_plan_milestones|update public\\.payment_plan_milestones|delete from public\\.payment_plan_milestones|insert into public\\.customers|update public\\.customers|delete from public\\.customers|update public\\.units" migrations apps\\crm-web\\src
```

Expected: no matches for new operational booking implementation code.

- [ ] **Step 3: Confirm service-role key is not present**

Run:

```powershell
rg -n "service_role|SUPABASE_SERVICE|sk-[A-Za-z0-9]" apps\\crm-web migrations
```

Expected: no matches.

## Future Slices

- CRM staff draft booking workflow after PII policy is confirmed.
- Admin/management correction UI for active operational bookings.
- Payment-plan version history UI.
- Accounts receipt update workflow with mode-of-payment fields.
- Payment-plan template/mapping screen for approved construction milestone keys.
- Construction milestone tracker and collection notifications.
