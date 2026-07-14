-- Keltech CRM app layer on top of imported ledger data.
-- Browser clients use Supabase Auth + RLS; imported source rows stay read-only.

create schema if not exists crm_private;

revoke all on schema crm_private from public;
grant usage on schema crm_private to authenticated;

create table if not exists public.app_profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    email text,
    display_name text,
    role text not null default 'crm_staff'
        check (role in ('admin', 'management', 'accounts', 'crm_staff', 'legal')),
    is_active boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.unit_field_edits (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id) on delete cascade,
    status_raw text,
    status_bucket text,
    funding_raw text,
    funding_bucket text,
    broker_raw text,
    unit_type_raw text,
    floor_raw text,
    booking_date date,
    bba_date date,
    agreement_date date,
    loan_branch_raw text,
    lender_raw text,
    sanction_amount numeric(14, 2),
    sanction_date date,
    correction_note text,
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (unit_id)
);

create table if not exists public.customer_field_edits (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id) on delete cascade,
    name_raw text,
    mobile_raw text,
    email_raw text,
    pan_raw text,
    uid_raw text,
    address_raw text,
    city_raw text,
    correction_note text,
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (unit_id)
);

create table if not exists public.customer_redaction_cache (
    unit_id text primary key references public.units(unit_id) on delete cascade,
    has_customer boolean not null default false,
    name_masked text,
    mobile_masked text,
    email_masked text,
    pan_masked text,
    uid_masked text,
    city_raw text,
    updated_at timestamptz not null default now()
);

create table if not exists public.issue_reviews (
    id uuid primary key default gen_random_uuid(),
    issue_id uuid not null references public.import_issues(id) on delete cascade,
    status text not null default 'open'
        check (status in ('open', 'accepted', 'resolved', 'ignored')),
    review_note text,
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (issue_id)
);

create table if not exists public.crm_change_log (
    id uuid primary key default gen_random_uuid(),
    entity_type text not null,
    entity_unit_id text references public.units(unit_id) on delete set null,
    entity_row_id uuid,
    action text not null check (action in ('insert', 'update', 'delete')),
    field_name text not null default 'record',
    old_value jsonb,
    new_value jsonb,
    actor_user_id uuid references auth.users(id),
    source_table text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_app_profiles_role_active
    on public.app_profiles(role, is_active);
create index if not exists idx_unit_field_edits_unit
    on public.unit_field_edits(unit_id);
create index if not exists idx_customer_field_edits_unit
    on public.customer_field_edits(unit_id);
create index if not exists idx_issue_reviews_issue
    on public.issue_reviews(issue_id);
create index if not exists idx_crm_change_log_unit
    on public.crm_change_log(entity_unit_id);
create index if not exists idx_crm_change_log_actor
    on public.crm_change_log(actor_user_id);

create or replace function crm_private.current_app_role()
returns text
language sql
security definer
set search_path = public, pg_temp
stable
as $$
    select p.role
    from public.app_profiles p
    where p.user_id = (select auth.uid())
      and p.is_active
    limit 1
$$;

create or replace function crm_private.has_app_role(allowed_roles text[])
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
    select coalesce(crm_private.current_app_role() = any(allowed_roles), false)
$$;

create or replace function crm_private.mask_name(value text)
returns text
language sql
immutable
set search_path = pg_temp
as $$
    select case
        when nullif(trim(value), '') is null then null
        when length(trim(value)) <= 1 then '*'
        else left(trim(value), 1) || repeat('*', greatest(length(trim(value)) - 1, 1))
    end
$$;

create or replace function crm_private.mask_last4(value text)
returns text
language sql
immutable
set search_path = pg_temp
as $$
    select case
        when nullif(regexp_replace(coalesce(value, ''), '\D', '', 'g'), '') is null then null
        when length(regexp_replace(value, '\D', '', 'g')) <= 4
            then repeat('*', length(regexp_replace(value, '\D', '', 'g')))
        else repeat('*', greatest(length(regexp_replace(value, '\D', '', 'g')) - 4, 1))
            || right(regexp_replace(value, '\D', '', 'g'), 4)
    end
$$;

create or replace function crm_private.mask_email(value text)
returns text
language sql
immutable
set search_path = pg_temp
as $$
    select case
        when nullif(trim(value), '') is null then null
        when position('@' in trim(value)) = 0 then crm_private.mask_name(value)
        else left(trim(value), 1) || '***@' || split_part(trim(value), '@', 2)
    end
$$;

create or replace function crm_private.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

create or replace function crm_private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    insert into public.app_profiles (user_id, email, display_name, role, is_active)
    values (
        new.id,
        new.email,
        coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
        'crm_staff',
        false
    )
    on conflict (user_id) do nothing;

    return new;
end;
$$;

create or replace function crm_private.refresh_customer_redaction(target_unit_id text)
returns void
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    source_row record;
begin
    select
        c.unit_id,
        coalesce(e.name_raw, c.name_raw) as name_raw,
        coalesce(e.mobile_raw, c.mobile_raw) as mobile_raw,
        coalesce(e.email_raw, c.email_raw) as email_raw,
        coalesce(e.pan_raw, c.pan_raw) as pan_raw,
        coalesce(e.uid_raw, c.uid_raw) as uid_raw,
        coalesce(e.city_raw, c.city_raw) as city_raw
    into source_row
    from public.customers c
    left join public.customer_field_edits e on e.unit_id = c.unit_id
    where c.unit_id = target_unit_id
    order by c.imported_at desc
    limit 1;

    if source_row.unit_id is null then
        delete from public.customer_redaction_cache where unit_id = target_unit_id;
        return;
    end if;

    insert into public.customer_redaction_cache (
        unit_id,
        has_customer,
        name_masked,
        mobile_masked,
        email_masked,
        pan_masked,
        uid_masked,
        city_raw,
        updated_at
    )
    values (
        source_row.unit_id,
        true,
        crm_private.mask_name(source_row.name_raw),
        crm_private.mask_last4(source_row.mobile_raw),
        crm_private.mask_email(source_row.email_raw),
        crm_private.mask_last4(source_row.pan_raw),
        crm_private.mask_last4(source_row.uid_raw),
        source_row.city_raw,
        now()
    )
    on conflict (unit_id) do update set
        has_customer = excluded.has_customer,
        name_masked = excluded.name_masked,
        mobile_masked = excluded.mobile_masked,
        email_masked = excluded.email_masked,
        pan_masked = excluded.pan_masked,
        uid_masked = excluded.uid_masked,
        city_raw = excluded.city_raw,
        updated_at = excluded.updated_at;
end;
$$;

create or replace function crm_private.refresh_customer_redaction_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
begin
    perform crm_private.refresh_customer_redaction(coalesce(new.unit_id, old.unit_id));
    return coalesce(new, old);
end;
$$;

create or replace function crm_private.log_app_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    target_unit_id text;
    target_actor uuid;
begin
    target_unit_id = coalesce(new.unit_id, old.unit_id);
    target_actor = coalesce(new.updated_by, old.updated_by, auth.uid());

    insert into public.crm_change_log (
        entity_type,
        entity_unit_id,
        entity_row_id,
        action,
        field_name,
        old_value,
        new_value,
        actor_user_id,
        source_table
    )
    values (
        case
            when tg_table_name = 'unit_field_edits' then 'unit'
            when tg_table_name = 'customer_field_edits' then 'customer'
            when tg_table_name = 'issue_reviews' then 'import_issue'
            else tg_table_name
        end,
        target_unit_id,
        coalesce(new.id, old.id),
        lower(tg_op),
        'record',
        case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
        case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end,
        target_actor,
        tg_table_schema || '.' || tg_table_name
    );

    return coalesce(new, old);
end;
$$;

revoke all on function crm_private.current_app_role() from public, anon;
revoke all on function crm_private.has_app_role(text[]) from public, anon;
revoke all on function crm_private.mask_name(text) from public, anon, authenticated;
revoke all on function crm_private.mask_last4(text) from public, anon, authenticated;
revoke all on function crm_private.mask_email(text) from public, anon, authenticated;
revoke all on function crm_private.set_updated_at() from public, anon, authenticated;
revoke all on function crm_private.handle_new_auth_user() from public, anon, authenticated;
revoke all on function crm_private.refresh_customer_redaction(text) from public, anon, authenticated;
revoke all on function crm_private.refresh_customer_redaction_trigger() from public, anon, authenticated;
revoke all on function crm_private.log_app_change() from public, anon, authenticated;
grant execute on function crm_private.current_app_role() to authenticated;
grant execute on function crm_private.has_app_role(text[]) to authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function crm_private.handle_new_auth_user();

drop trigger if exists set_app_profiles_updated_at on public.app_profiles;
create trigger set_app_profiles_updated_at
    before update on public.app_profiles
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_unit_field_edits_updated_at on public.unit_field_edits;
create trigger set_unit_field_edits_updated_at
    before update on public.unit_field_edits
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_customer_field_edits_updated_at on public.customer_field_edits;
create trigger set_customer_field_edits_updated_at
    before update on public.customer_field_edits
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_issue_reviews_updated_at on public.issue_reviews;
create trigger set_issue_reviews_updated_at
    before update on public.issue_reviews
    for each row execute function crm_private.set_updated_at();

drop trigger if exists refresh_customer_redaction_after_edit on public.customer_field_edits;
create trigger refresh_customer_redaction_after_edit
    after insert or update or delete on public.customer_field_edits
    for each row execute function crm_private.refresh_customer_redaction_trigger();

drop trigger if exists audit_unit_field_edits on public.unit_field_edits;
create trigger audit_unit_field_edits
    after insert or update or delete on public.unit_field_edits
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_customer_field_edits on public.customer_field_edits;
create trigger audit_customer_field_edits
    after insert or update or delete on public.customer_field_edits
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_issue_reviews on public.issue_reviews;
create trigger audit_issue_reviews
    after insert or update or delete on public.issue_reviews
    for each row execute function crm_private.log_app_change();

insert into public.customer_redaction_cache (
    unit_id,
    has_customer,
    name_masked,
    mobile_masked,
    email_masked,
    pan_masked,
    uid_masked,
    city_raw,
    updated_at
)
select
    c.unit_id,
    true,
    crm_private.mask_name(c.name_raw),
    crm_private.mask_last4(c.mobile_raw),
    crm_private.mask_email(c.email_raw),
    crm_private.mask_last4(c.pan_raw),
    crm_private.mask_last4(c.uid_raw),
    c.city_raw,
    now()
from public.customers c
on conflict (unit_id) do update set
    has_customer = excluded.has_customer,
    name_masked = excluded.name_masked,
    mobile_masked = excluded.mobile_masked,
    email_masked = excluded.email_masked,
    pan_masked = excluded.pan_masked,
    uid_masked = excluded.uid_masked,
    city_raw = excluded.city_raw,
    updated_at = excluded.updated_at;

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
    coalesce(e.status_raw, u.current_status_raw) as current_status_raw,
    coalesce(e.status_bucket, u.status_bucket) as status_bucket,
    coalesce(e.funding_raw, u.funding_raw) as funding_raw,
    coalesce(e.funding_bucket, u.funding_bucket) as funding_bucket,
    u.area_bba_sq_ft,
    u.diff_area_sq_ft,
    u.super_area_sq_ft,
    u.price_psf,
    u.total_due_with_tax,
    u.amount_received_with_tax,
    u.balance_amount,
    u.bsp_due_pct,
    u.total_received_pct,
    coalesce(e.broker_raw, u.broker_raw) as broker_raw,
    e.correction_note as unit_correction_note,
    e.updated_at as unit_corrected_at,
    u.source_file,
    u.source_sheet,
    u.source_row,
    u.imported_at
from public.units u
left join public.unit_field_edits e on e.unit_id = u.unit_id
where crm_private.current_app_role() is not null;

create or replace view public.customer_redactions
with (security_invoker = true)
as
select
    unit_id,
    has_customer,
    name_masked,
    mobile_masked,
    email_masked,
    pan_masked,
    uid_masked,
    city_raw,
    updated_at
from public.customer_redaction_cache
where crm_private.current_app_role() is not null;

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
where crm_private.has_app_role(array['admin', 'management', 'accounts']);

alter table public.app_profiles enable row level security;
alter table public.unit_field_edits enable row level security;
alter table public.customer_field_edits enable row level security;
alter table public.customer_redaction_cache enable row level security;
alter table public.issue_reviews enable row level security;
alter table public.crm_change_log enable row level security;

drop policy if exists "profiles_select_self_or_admin" on public.app_profiles;
create policy "profiles_select_self_or_admin"
    on public.app_profiles for select
    to authenticated
    using (
        user_id = (select auth.uid())
        or crm_private.has_app_role(array['admin'])
    );

drop policy if exists "profiles_admin_insert" on public.app_profiles;
create policy "profiles_admin_insert"
    on public.app_profiles for insert
    to authenticated
    with check (crm_private.has_app_role(array['admin']));

drop policy if exists "profiles_admin_update" on public.app_profiles;
create policy "profiles_admin_update"
    on public.app_profiles for update
    to authenticated
    using (crm_private.has_app_role(array['admin']))
    with check (crm_private.has_app_role(array['admin']));

drop policy if exists "profiles_admin_delete" on public.app_profiles;
create policy "profiles_admin_delete"
    on public.app_profiles for delete
    to authenticated
    using (crm_private.has_app_role(array['admin']));

drop policy if exists "import_batches_select_active_staff" on public.import_batches;
create policy "import_batches_select_active_staff"
    on public.import_batches for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "import_source_files_select_active_staff" on public.import_source_files;
create policy "import_source_files_select_active_staff"
    on public.import_source_files for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "units_select_active_staff" on public.units;
create policy "units_select_active_staff"
    on public.units for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "customers_select_privileged" on public.customers;
create policy "customers_select_privileged"
    on public.customers for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'accounts']));

drop policy if exists "co_applicants_select_privileged" on public.co_applicants;
create policy "co_applicants_select_privileged"
    on public.co_applicants for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'accounts']));

drop policy if exists "bookings_select_active_staff" on public.bookings;
create policy "bookings_select_active_staff"
    on public.bookings for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "loans_select_active_staff" on public.loans;
create policy "loans_select_active_staff"
    on public.loans for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "charge_lines_select_active_staff" on public.charge_lines;
create policy "charge_lines_select_active_staff"
    on public.charge_lines for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "payment_plan_select_active_staff" on public.payment_plan_milestones;
create policy "payment_plan_select_active_staff"
    on public.payment_plan_milestones for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "demand_lines_select_active_staff" on public.demand_lines;
create policy "demand_lines_select_active_staff"
    on public.demand_lines for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "receipt_lines_select_active_staff" on public.receipt_lines;
create policy "receipt_lines_select_active_staff"
    on public.receipt_lines for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "status_history_select_active_staff" on public.status_history;
create policy "status_history_select_active_staff"
    on public.status_history for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "office_remarks_select_active_staff" on public.office_remarks;
create policy "office_remarks_select_active_staff"
    on public.office_remarks for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "import_issues_select_active_staff" on public.import_issues;
create policy "import_issues_select_active_staff"
    on public.import_issues for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "unit_field_edits_select_active_staff" on public.unit_field_edits;
create policy "unit_field_edits_select_active_staff"
    on public.unit_field_edits for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "unit_field_edits_insert_active_staff" on public.unit_field_edits;
create policy "unit_field_edits_insert_active_staff"
    on public.unit_field_edits for insert
    to authenticated
    with check (
        crm_private.current_app_role() is not null
        and updated_by = (select auth.uid())
    );

drop policy if exists "unit_field_edits_update_active_staff" on public.unit_field_edits;
create policy "unit_field_edits_update_active_staff"
    on public.unit_field_edits for update
    to authenticated
    using (crm_private.current_app_role() is not null)
    with check (
        crm_private.current_app_role() is not null
        and updated_by = (select auth.uid())
    );

drop policy if exists "customer_field_edits_select_privileged" on public.customer_field_edits;
create policy "customer_field_edits_select_privileged"
    on public.customer_field_edits for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'accounts']));

drop policy if exists "customer_field_edits_insert_privileged" on public.customer_field_edits;
create policy "customer_field_edits_insert_privileged"
    on public.customer_field_edits for insert
    to authenticated
    with check (
        crm_private.has_app_role(array['admin', 'management', 'accounts'])
        and updated_by = (select auth.uid())
    );

drop policy if exists "customer_field_edits_update_privileged" on public.customer_field_edits;
create policy "customer_field_edits_update_privileged"
    on public.customer_field_edits for update
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'accounts']))
    with check (
        crm_private.has_app_role(array['admin', 'management', 'accounts'])
        and updated_by = (select auth.uid())
    );

drop policy if exists "customer_redaction_cache_select_active_staff" on public.customer_redaction_cache;
create policy "customer_redaction_cache_select_active_staff"
    on public.customer_redaction_cache for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "issue_reviews_select_active_staff" on public.issue_reviews;
create policy "issue_reviews_select_active_staff"
    on public.issue_reviews for select
    to authenticated
    using (crm_private.current_app_role() is not null);

drop policy if exists "issue_reviews_insert_active_staff" on public.issue_reviews;
create policy "issue_reviews_insert_active_staff"
    on public.issue_reviews for insert
    to authenticated
    with check (
        crm_private.current_app_role() is not null
        and updated_by = (select auth.uid())
    );

drop policy if exists "issue_reviews_update_active_staff" on public.issue_reviews;
create policy "issue_reviews_update_active_staff"
    on public.issue_reviews for update
    to authenticated
    using (crm_private.current_app_role() is not null)
    with check (
        crm_private.current_app_role() is not null
        and updated_by = (select auth.uid())
    );

drop policy if exists "crm_change_log_select_admin_management" on public.crm_change_log;
create policy "crm_change_log_select_admin_management"
    on public.crm_change_log for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management']));

revoke all on table public.import_batches from anon;
revoke all on table public.import_source_files from anon;
revoke all on table public.import_issues from anon;
revoke all on table public.units from anon;
revoke all on table public.customers from anon;
revoke all on table public.co_applicants from anon;
revoke all on table public.bookings from anon;
revoke all on table public.loans from anon;
revoke all on table public.charge_lines from anon;
revoke all on table public.payment_plan_milestones from anon;
revoke all on table public.demand_lines from anon;
revoke all on table public.receipt_lines from anon;
revoke all on table public.status_history from anon;
revoke all on table public.office_remarks from anon;
revoke all on table public.app_profiles from anon;
revoke all on table public.unit_field_edits from anon;
revoke all on table public.customer_field_edits from anon;
revoke all on table public.customer_redaction_cache from anon;
revoke all on table public.issue_reviews from anon;
revoke all on table public.crm_change_log from anon;

grant select on table public.import_batches to authenticated;
grant select on table public.import_source_files to authenticated;
grant select on table public.import_issues to authenticated;
grant select on table public.units to authenticated;
grant select on table public.customers to authenticated;
grant select on table public.co_applicants to authenticated;
grant select on table public.bookings to authenticated;
grant select on table public.loans to authenticated;
grant select on table public.charge_lines to authenticated;
grant select on table public.payment_plan_milestones to authenticated;
grant select on table public.demand_lines to authenticated;
grant select on table public.receipt_lines to authenticated;
grant select on table public.status_history to authenticated;
grant select on table public.office_remarks to authenticated;

grant select on table public.app_profiles to authenticated;
grant insert, update, delete on table public.app_profiles to authenticated;
grant select, insert, update on table public.unit_field_edits to authenticated;
grant select, insert, update on table public.customer_field_edits to authenticated;
grant select on table public.customer_redaction_cache to authenticated;
grant select, insert, update on table public.issue_reviews to authenticated;
grant select on table public.crm_change_log to authenticated;

grant select on public.effective_units to authenticated;
grant select on public.customer_redactions to authenticated;
grant select on public.effective_customers_privileged to authenticated;

comment on table public.app_profiles is
    'Internal CRM profile and role for Supabase Auth users. Authorization source for RLS.';
comment on table public.unit_field_edits is
    'Draft unit/booking/loan corrections. Imported source tables remain unchanged.';
comment on table public.customer_field_edits is
    'Draft customer/contact corrections. Contains PII and is restricted to privileged roles.';
comment on table public.customer_redaction_cache is
    'Masked customer access cache for roles that cannot read raw PII.';
comment on table public.crm_change_log is
    'Audit log populated by database triggers for correction and issue-review changes.';
