-- Operational receipt overlay.
-- Imported receipt_lines remain immutable source evidence. Accounts/admin
-- receipt changes are stored here and exposed through effective read views.

create table if not exists public.operational_receipt_entries (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id) on delete cascade,
    workflow_status text not null default 'active'
        check (workflow_status in ('active', 'cancelled', 'superseded')),
    supersedes_receipt_id uuid references public.operational_receipt_entries(id),
    sequence_no integer not null,
    receipt_date date not null,
    receipt_no_raw text,
    mode_of_payment_raw text,
    debit_amount numeric(14, 2),
    credit_amount numeric(14, 2),
    total_received_amount numeric(14, 2),
    receipt_note text,
    raw_values jsonb not null default '{}'::jsonb,
    source_kind text not null default 'operational_receipt'
        check (source_kind = 'operational_receipt'),
    source_file text not null default 'manual_receipt',
    source_sheet text not null default 'operational_receipt',
    source_row integer,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    superseded_at timestamptz,
    cancelled_at timestamptz,
    cancelled_by uuid references auth.users(id),
    cancellation_note text
);

create unique index if not exists idx_operational_receipt_entries_one_active_sequence
    on public.operational_receipt_entries(unit_id, sequence_no)
    where workflow_status = 'active';

create index if not exists idx_operational_receipt_entries_unit
    on public.operational_receipt_entries(unit_id);

alter table public.operational_receipt_entries enable row level security;

drop policy if exists "operational_receipt_entries_select_active_staff" on public.operational_receipt_entries;
create policy "operational_receipt_entries_select_active_staff"
    on public.operational_receipt_entries for select
    to authenticated
    using (crm_private.current_app_role() is not null);

revoke all on table public.operational_receipt_entries from public, anon, authenticated;
grant select on table public.operational_receipt_entries to authenticated;

drop trigger if exists set_operational_receipt_entries_updated_at on public.operational_receipt_entries;
create trigger set_operational_receipt_entries_updated_at
    before update on public.operational_receipt_entries
    for each row execute function crm_private.set_updated_at();

drop trigger if exists audit_operational_receipt_entries on public.operational_receipt_entries;
create trigger audit_operational_receipt_entries
    after insert or update or delete on public.operational_receipt_entries
    for each row execute function crm_private.log_app_change();

create or replace function public.create_operational_receipt(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_unit_id text;
    next_sequence_no integer;
    new_receipt_id uuid;
    new_receipt_date date;
    new_receipt_no_raw text;
    new_mode_of_payment_raw text;
    new_debit_amount numeric(14, 2);
    new_credit_amount numeric(14, 2);
    new_total_received_amount numeric(14, 2);
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'accounts']) then
        raise exception 'Only accounts, admin, or management can create operational receipts';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    target_unit_id := nullif(trim(request ->> 'unit_id'), '');
    new_receipt_date := nullif(request ->> 'receipt_date', '')::date;
    new_receipt_no_raw := nullif(trim(request ->> 'receipt_no_raw'), '');
    new_mode_of_payment_raw := nullif(trim(request ->> 'mode_of_payment_raw'), '');
    new_debit_amount := nullif(request ->> 'debit_amount', '')::numeric;
    new_credit_amount := nullif(request ->> 'credit_amount', '')::numeric;
    new_total_received_amount := coalesce(
        nullif(request ->> 'total_received_amount', '')::numeric,
        case
            when new_credit_amount is not null or new_debit_amount is not null
                then coalesce(new_credit_amount, 0) - coalesce(new_debit_amount, 0)
            else null
        end
    );

    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if new_receipt_date is null then
        raise exception 'receipt_date is required';
    end if;

    if new_receipt_no_raw is null and new_mode_of_payment_raw is null then
        raise exception 'receipt_no_raw or mode_of_payment_raw is required';
    end if;

    if new_debit_amount is null and new_credit_amount is null and new_total_received_amount is null then
        raise exception 'debit_amount, credit_amount, or total_received_amount is required';
    end if;

    if jsonb_typeof(coalesce(request -> 'raw_values', '{}'::jsonb)) <> 'object' then
        raise exception 'raw_values must be a JSON object';
    end if;

    if not exists (select 1 from public.units u where u.unit_id = target_unit_id) then
        raise exception 'Unit % does not exist', target_unit_id;
    end if;

    select coalesce(max(sequence_no), 0) + 1
      into next_sequence_no
    from (
        select r.sequence_no
        from public.receipt_lines r
        where r.unit_id = target_unit_id
        union all
        select ore.sequence_no
        from public.operational_receipt_entries ore
        where ore.unit_id = target_unit_id
          and ore.workflow_status = 'active'
    ) receipt_sequences;

    insert into public.operational_receipt_entries (
        unit_id,
        sequence_no,
        receipt_date,
        receipt_no_raw,
        mode_of_payment_raw,
        debit_amount,
        credit_amount,
        total_received_amount,
        receipt_note,
        raw_values,
        created_by,
        updated_by
    )
    values (
        target_unit_id,
        next_sequence_no,
        new_receipt_date,
        new_receipt_no_raw,
        new_mode_of_payment_raw,
        new_debit_amount,
        new_credit_amount,
        new_total_received_amount,
        nullif(request ->> 'receipt_note', ''),
        coalesce(request -> 'raw_values', '{}'::jsonb),
        acting_user,
        acting_user
    )
    returning id into new_receipt_id;

    return new_receipt_id;
end;
$$;

create or replace function public.update_operational_receipt(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_receipt_id uuid;
    request_unit_id text;
    target_unit_id text;
    target_sequence_no integer;
    new_receipt_id uuid;
    new_receipt_date date;
    new_receipt_no_raw text;
    new_mode_of_payment_raw text;
    new_debit_amount numeric(14, 2);
    new_credit_amount numeric(14, 2);
    new_total_received_amount numeric(14, 2);
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'accounts']) then
        raise exception 'Only accounts, admin, or management can edit operational receipts';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    target_receipt_id := nullif(request ->> 'receipt_id', '')::uuid;
    request_unit_id := nullif(trim(request ->> 'unit_id'), '');
    new_receipt_date := nullif(request ->> 'receipt_date', '')::date;
    new_receipt_no_raw := nullif(trim(request ->> 'receipt_no_raw'), '');
    new_mode_of_payment_raw := nullif(trim(request ->> 'mode_of_payment_raw'), '');
    new_debit_amount := nullif(request ->> 'debit_amount', '')::numeric;
    new_credit_amount := nullif(request ->> 'credit_amount', '')::numeric;
    new_total_received_amount := coalesce(
        nullif(request ->> 'total_received_amount', '')::numeric,
        case
            when new_credit_amount is not null or new_debit_amount is not null
                then coalesce(new_credit_amount, 0) - coalesce(new_debit_amount, 0)
            else null
        end
    );

    if target_receipt_id is null then
        raise exception 'receipt_id is required';
    end if;

    if new_receipt_date is null then
        raise exception 'receipt_date is required';
    end if;

    if new_receipt_no_raw is null and new_mode_of_payment_raw is null then
        raise exception 'receipt_no_raw or mode_of_payment_raw is required';
    end if;

    if new_debit_amount is null and new_credit_amount is null and new_total_received_amount is null then
        raise exception 'debit_amount, credit_amount, or total_received_amount is required';
    end if;

    if jsonb_typeof(coalesce(request -> 'raw_values', '{}'::jsonb)) <> 'object' then
        raise exception 'raw_values must be a JSON object';
    end if;

    select ore.unit_id, ore.sequence_no
      into target_unit_id, target_sequence_no
    from public.operational_receipt_entries ore
    where ore.id = target_receipt_id
      and ore.workflow_status = 'active'
    for update;

    if target_unit_id is null then
        raise exception 'Active operational receipt % does not exist', target_receipt_id;
    end if;

    if request_unit_id is not null and request_unit_id <> target_unit_id then
        raise exception 'Receipt % does not belong to unit %', target_receipt_id, request_unit_id;
    end if;

    update public.operational_receipt_entries
       set workflow_status = 'superseded',
           superseded_at = coalesce(superseded_at, now()),
           updated_by = acting_user
     where id = target_receipt_id
       and workflow_status = 'active';

    insert into public.operational_receipt_entries (
        unit_id,
        workflow_status,
        supersedes_receipt_id,
        sequence_no,
        receipt_date,
        receipt_no_raw,
        mode_of_payment_raw,
        debit_amount,
        credit_amount,
        total_received_amount,
        receipt_note,
        raw_values,
        created_by,
        updated_by
    )
    values (
        target_unit_id,
        'active',
        target_receipt_id,
        target_sequence_no,
        new_receipt_date,
        new_receipt_no_raw,
        new_mode_of_payment_raw,
        new_debit_amount,
        new_credit_amount,
        new_total_received_amount,
        nullif(request ->> 'receipt_note', ''),
        coalesce(request -> 'raw_values', '{}'::jsonb),
        acting_user,
        acting_user
    )
    returning id into new_receipt_id;

    return new_receipt_id;
end;
$$;

create or replace function public.cancel_operational_receipt(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_receipt_id uuid;
    note text;
    cancelled_receipt_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'accounts']) then
        raise exception 'Only accounts, admin, or management can cancel operational receipts';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    target_receipt_id := nullif(request ->> 'receipt_id', '')::uuid;
    note := nullif(trim(request ->> 'cancellation_note'), '');

    if target_receipt_id is null then
        raise exception 'receipt_id is required';
    end if;

    if note is null then
        raise exception 'cancellation_note is required';
    end if;

    update public.operational_receipt_entries
       set workflow_status = 'cancelled',
           cancelled_at = now(),
           cancelled_by = acting_user,
           cancellation_note = note,
           updated_by = acting_user
     where id = target_receipt_id
       and workflow_status = 'active'
    returning id into cancelled_receipt_id;

    if cancelled_receipt_id is null then
        raise exception 'Active operational receipt % does not exist', target_receipt_id;
    end if;

    return cancelled_receipt_id;
end;
$$;

revoke all on function public.create_operational_receipt(jsonb) from public, anon, authenticated;
revoke all on function public.update_operational_receipt(jsonb) from public, anon, authenticated;
revoke all on function public.cancel_operational_receipt(jsonb) from public, anon, authenticated;
grant execute on function public.create_operational_receipt(jsonb) to authenticated;
grant execute on function public.update_operational_receipt(jsonb) to authenticated;
grant execute on function public.cancel_operational_receipt(jsonb) to authenticated;

create or replace view public.effective_receipt_rows
with (security_invoker = true)
as
select
    r.id,
    r.import_batch_id,
    r.unit_id,
    r.sequence_no,
    r.receipt_date,
    r.receipt_no_raw,
    coalesce(nullif(r.raw_values ->> 'c7', ''), r.receipt_no_raw) as mode_of_payment_raw,
    r.debit_amount,
    r.credit_amount,
    coalesce(
        case
            when jsonb_typeof(r.raw_values -> 'c10') = 'number'
                then (r.raw_values ->> 'c10')::numeric(14, 2)
            else null
        end,
        case
            when r.credit_amount is not null or r.debit_amount is not null
                then coalesce(r.credit_amount, 0) - coalesce(r.debit_amount, 0)
            else null
        end
    )::numeric(14, 2) as total_received_amount,
    null::text as receipt_note,
    r.raw_values,
    'imported_excel'::text as source_kind,
    r.source_file,
    r.source_sheet,
    r.source_row,
    r.imported_at
from public.receipt_lines r
union all
select
    ore.id,
    null::uuid as import_batch_id,
    ore.unit_id,
    ore.sequence_no,
    ore.receipt_date,
    ore.receipt_no_raw,
    ore.mode_of_payment_raw,
    ore.debit_amount,
    ore.credit_amount,
    ore.total_received_amount,
    ore.receipt_note,
    ore.raw_values,
    ore.source_kind,
    ore.source_file,
    ore.source_sheet,
    ore.source_row,
    ore.created_at as imported_at
from public.operational_receipt_entries ore
where ore.workflow_status = 'active';

create or replace view public.operational_receipt_history
with (security_invoker = true)
as
select
    ore.id,
    ore.unit_id,
    ore.workflow_status,
    ore.supersedes_receipt_id,
    ore.sequence_no,
    ore.receipt_date,
    ore.receipt_no_raw,
    ore.mode_of_payment_raw,
    ore.debit_amount,
    ore.credit_amount,
    ore.total_received_amount,
    ore.receipt_note,
    ore.raw_values,
    ore.source_kind,
    ore.source_file,
    ore.source_sheet,
    ore.source_row,
    ore.created_by,
    ore.updated_by,
    ore.created_at,
    ore.updated_at,
    ore.superseded_at,
    ore.cancelled_at,
    ore.cancelled_by,
    ore.cancellation_note
from public.operational_receipt_entries ore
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
    from public.effective_receipt_rows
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

create or replace view public.ledger_receipt_rows
with (security_invoker = true)
as
select
    r.id,
    r.import_batch_id,
    r.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.balance_amount,
    r.sequence_no,
    r.receipt_date,
    r.receipt_no_raw,
    r.debit_amount,
    r.credit_amount,
    r.raw_values,
    r.source_file,
    r.source_sheet,
    r.source_row,
    r.imported_at,
    r.mode_of_payment_raw,
    r.total_received_amount,
    r.receipt_note,
    r.source_kind
from public.effective_receipt_rows r
join public.effective_units u on u.unit_id = r.unit_id;

revoke all on table public.effective_receipt_rows from public, anon, authenticated;
revoke all on table public.operational_receipt_history from public, anon, authenticated;
revoke all on table public.ledger_unit_summaries from public, anon, authenticated;
revoke all on table public.ledger_receipt_rows from public, anon, authenticated;
grant select on public.effective_receipt_rows to authenticated;
grant select on public.operational_receipt_history to authenticated;
grant select on public.ledger_unit_summaries to authenticated;
grant select on public.ledger_receipt_rows to authenticated;

comment on table public.operational_receipt_entries is
    'Operational receipt overlay rows. Imported receipt_lines remain unchanged source evidence.';
comment on function public.create_operational_receipt(jsonb) is
    'Creates an active operational receipt row for accounts/admin/management without mutating imported receipts.';
comment on function public.update_operational_receipt(jsonb) is
    'Supersedes an active operational receipt and inserts a replacement row, preserving receipt history.';
comment on function public.cancel_operational_receipt(jsonb) is
    'Cancels an active operational receipt so effective receipt views exclude it without deleting history.';
comment on view public.effective_receipt_rows is
    'Read surface that unions imported receipt evidence with active operational receipt overlay rows.';
comment on view public.operational_receipt_history is
    'Read-only history of operational receipt add, supersede, and cancel records.';
comment on view public.ledger_unit_summaries is
    'Read-only ledger summary using effective units, effective payment-plan rows, and effective receipt rows.';
comment on view public.ledger_receipt_rows is
    'Read-only receipt ledger rows enriched with unit context, mode_of_payment_raw, and source_kind.';
