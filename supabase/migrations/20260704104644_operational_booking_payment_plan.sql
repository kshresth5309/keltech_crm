-- Operational booking and payment-plan layer.
-- Imported Excel tables remain immutable source evidence; this migration only
-- reads them through effective/ledger surfaces and stores new-sale data in
-- separate operational tables.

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

revoke all on table public.operational_bookings from public, anon, authenticated;
revoke all on table public.operational_booking_customers from public, anon, authenticated;
revoke all on table public.operational_payment_plan_versions from public, anon, authenticated;
revoke all on table public.operational_payment_plan_lines from public, anon, authenticated;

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
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can create operational bookings';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if nullif(request ->> 'booking_date', '') is null then
        raise exception 'booking_date is required';
    end if;

    if jsonb_typeof(coalesce(request -> 'customers', '[]'::jsonb)) <> 'array' then
        raise exception 'customers must be an array';
    end if;

    if jsonb_typeof(coalesce(request -> 'payment_plan_lines', '[]'::jsonb)) <> 'array' then
        raise exception 'payment_plan_lines must be an array';
    end if;

    if jsonb_array_length(coalesce(request -> 'payment_plan_lines', '[]'::jsonb)) = 0 then
        raise exception 'At least one payment-plan line is required';
    end if;

    if not exists (select 1 from public.units u where u.unit_id = target_unit_id) then
        raise exception 'Unit % does not exist', target_unit_id;
    end if;

    if exists (
        select 1
        from public.bookings b
        where b.unit_id = target_unit_id
    ) then
        raise exception 'An imported booking already exists for unit %', target_unit_id;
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

    for customer_row in
        select value from jsonb_array_elements(coalesce(request -> 'customers', '[]'::jsonb))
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

    for plan_line in
        select value from jsonb_array_elements(coalesce(request -> 'payment_plan_lines', '[]'::jsonb))
    loop
        if nullif(plan_line ->> 'sequence_no', '') is null then
            raise exception 'Payment-plan sequence_no is required';
        end if;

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
            coalesce(plan_line ->> 'milestone_raw', ''),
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

revoke all on function public.create_operational_booking(jsonb) from public, anon, authenticated;
grant execute on function public.create_operational_booking(jsonb) to authenticated;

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
    coalesce(
        l.total_amount,
        case
            when l.base_amount is not null
              or l.service_tax_amount is not null
              or l.gst_amount is not null
                then coalesce(l.base_amount, 0)
                    + coalesce(l.service_tax_amount, 0)
                    + coalesce(l.gst_amount, 0)
            else null
        end
    )::numeric(14, 2) as due_amount,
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

create or replace view public.effective_customers_privileged
with (security_invoker = true)
as
select
    c.id,
    c.import_batch_id,
    c.unit_id,
    coalesce(e.name_raw, c.name_raw) as name_raw,
    coalesce(e.mobile_raw, c.mobile_raw) as mobile_raw,
    coalesce(e.email_raw, c.email_raw) as email_raw,
    coalesce(e.pan_raw, c.pan_raw) as pan_raw,
    coalesce(e.uid_raw, c.uid_raw) as uid_raw,
    coalesce(e.address_raw, c.address_raw) as address_raw,
    coalesce(e.city_raw, c.city_raw) as city_raw,
    e.correction_note as customer_correction_note,
    e.updated_at as customer_corrected_at,
    c.source_file,
    c.source_sheet,
    c.source_row,
    c.imported_at
from public.customers c
left join public.customer_field_edits e on e.unit_id = c.unit_id
where crm_private.has_app_role(array['admin', 'management', 'accounts'])
union all
select
    oc.id,
    null::uuid as import_batch_id,
    oc.unit_id,
    oc.name_raw,
    oc.mobile_raw,
    oc.email_raw,
    oc.pan_raw,
    oc.uid_raw,
    oc.address_raw,
    oc.city_raw,
    null::text as customer_correction_note,
    oc.updated_at as customer_corrected_at,
    'manual_booking'::text as source_file,
    'operational_booking_customer'::text as source_sheet,
    null::integer as source_row,
    oc.created_at as imported_at
from public.operational_booking_customers oc
join public.operational_bookings ob on ob.id = oc.booking_id
where crm_private.has_app_role(array['admin', 'management', 'accounts'])
  and ob.workflow_status = 'active'
  and oc.applicant_kind = 'primary';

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
        sum(coalesce(total_amount, due_amount, 0)) as payment_plan_due_total
    from public.effective_payment_plan_rows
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
    p.imported_at,
    p.due_date,
    p.basis_raw,
    p.base_amount,
    p.service_tax_amount,
    p.gst_percent,
    p.gst_amount,
    p.total_amount,
    p.source_kind
from public.effective_payment_plan_rows p
join public.effective_units u on u.unit_id = p.unit_id;

revoke all on table public.effective_bookings from public, anon, authenticated;
revoke all on table public.effective_payment_plan_rows from public, anon, authenticated;
revoke all on table public.effective_customers_privileged from public, anon, authenticated;
revoke all on table public.effective_units from public, anon, authenticated;
revoke all on table public.ledger_unit_summaries from public, anon, authenticated;
revoke all on table public.ledger_payment_plan_rows from public, anon, authenticated;

grant select on public.effective_bookings to authenticated;
grant select on public.effective_payment_plan_rows to authenticated;
grant select on public.effective_customers_privileged to authenticated;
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
    'Operational payment-plan rows with manual entry fields and raw_values preserved.';
comment on view public.effective_bookings is
    'Read surface that unions imported booking evidence with active operational bookings.';
comment on view public.effective_payment_plan_rows is
    'Read surface that unions imported payment-plan evidence with active operational booking payment plans.';
comment on view public.effective_customers_privileged is
    'Privileged read surface for imported customer evidence plus active operational booking customers.';
comment on view public.effective_units is
    'Read-only unit view that applies app field edits and active operational bookings without mutating imported unit evidence.';
comment on view public.ledger_unit_summaries is
    'Read-only ledger summary using effective units and effective payment-plan rows.';
comment on view public.ledger_payment_plan_rows is
    'Read-only payment-plan ledger rows enriched with unit context and source_kind.';
