-- Collection Page v1.1: audited construction-trigger inbox.
-- Imported payment-plan rows remain untouched; this migration stores only operational dispositions.

create table public.collection_construction_trigger_dispositions (
    trigger_key text primary key,
    unit_id text not null,
    construction_progress_version_id uuid not null references public.construction_unit_progress_versions(id),
    payment_plan_source_kind text not null check (payment_plan_source_kind in ('imported_excel', 'operational_booking')),
    payment_plan_row_id uuid not null,
    created_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now()
);

create index collection_construction_trigger_dispositions_unit_idx
    on public.collection_construction_trigger_dispositions (unit_id);

create table public.collection_construction_trigger_disposition_versions (
    id uuid primary key default gen_random_uuid(),
    trigger_key text not null references public.collection_construction_trigger_dispositions(trigger_key),
    version_no integer not null check (version_no > 0),
    version_status text not null default 'active' check (version_status in ('active', 'superseded')),
    supersedes_version_id uuid references public.collection_construction_trigger_disposition_versions(id),
    disposition_status text not null check (disposition_status in ('pending', 'acknowledged', 'dismissed')),
    disposition_note text,
    created_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (trigger_key, version_no)
);

create unique index collection_construction_trigger_disposition_active_idx
    on public.collection_construction_trigger_disposition_versions (trigger_key)
    where version_status = 'active';

create index collection_construction_trigger_disposition_actor_idx
    on public.collection_construction_trigger_disposition_versions (created_by, created_at desc);

alter table public.collection_construction_trigger_dispositions enable row level security;
alter table public.collection_construction_trigger_disposition_versions enable row level security;

create policy "Collection trigger dispositions are visible to collection managers"
    on public.collection_construction_trigger_dispositions
    for select
    to authenticated
    using ((select crm_private.has_app_role(array['admin', 'management', 'crm_staff'])));

create policy "Collection trigger disposition versions are visible to collection managers"
    on public.collection_construction_trigger_disposition_versions
    for select
    to authenticated
    using ((select crm_private.has_app_role(array['admin', 'management', 'crm_staff'])));

revoke all on table public.collection_construction_trigger_dispositions from public, anon, authenticated;
revoke all on table public.collection_construction_trigger_disposition_versions from public, anon, authenticated;
grant select on table public.collection_construction_trigger_dispositions to authenticated;
grant select on table public.collection_construction_trigger_disposition_versions to authenticated;

create or replace function public.save_collection_construction_trigger_disposition(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_trigger_key text := nullif(trim(request ->> 'trigger_key'), '');
    target_status text := nullif(trim(request ->> 'disposition_status'), '');
    target_note text := nullif(trim(request ->> 'disposition_note'), '');
    candidate record;
    current_version public.collection_construction_trigger_disposition_versions%rowtype;
    next_version_no integer;
    new_version_id uuid;
begin
    if acting_user is null
       or not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can manage collection construction triggers';
    end if;
    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;
    if target_trigger_key is null then
        raise exception 'trigger_key is required';
    end if;
    if not (target_status = any (array['pending', 'acknowledged', 'dismissed']::text[])) then
        raise exception 'Unsupported disposition status';
    end if;
    if target_status = 'dismissed' and target_note is null then
        raise exception 'A disposition note is required when dismissing a trigger';
    end if;
    if target_status = 'pending'
       and not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can reset a trigger to pending';
    end if;
    if target_status = 'pending' and target_note is null then
        raise exception 'A disposition note is required when resetting a trigger';
    end if;

    select c.*
      into candidate
    from public.construction_collection_trigger_candidates c
    where c.trigger_key = target_trigger_key;

    if candidate.trigger_key is null then
        raise exception 'Active construction collection trigger does not exist';
    end if;

    insert into public.collection_construction_trigger_dispositions (
        trigger_key,
        unit_id,
        construction_progress_version_id,
        payment_plan_source_kind,
        payment_plan_row_id,
        created_by
    ) values (
        candidate.trigger_key,
        candidate.unit_id,
        candidate.construction_progress_version_id,
        candidate.payment_plan_source_kind,
        candidate.payment_plan_row_id,
        acting_user
    )
    on conflict (trigger_key) do nothing;

    perform 1
    from public.collection_construction_trigger_dispositions d
    where d.trigger_key = target_trigger_key
    for update;

    select v.*
      into current_version
    from public.collection_construction_trigger_disposition_versions v
    where v.trigger_key = target_trigger_key
      and v.version_status = 'active'
    for update;

    if current_version.id is not null
       and current_version.disposition_status = target_status
       and coalesce(current_version.disposition_note, '') = coalesce(target_note, '') then
        return current_version.id;
    end if;

    if current_version.id is not null then
        update public.collection_construction_trigger_disposition_versions
        set version_status = 'superseded',
            superseded_at = now()
        where id = current_version.id;
        next_version_no := current_version.version_no + 1;
    else
        next_version_no := 1;
    end if;

    insert into public.collection_construction_trigger_disposition_versions (
        trigger_key,
        version_no,
        supersedes_version_id,
        disposition_status,
        disposition_note,
        created_by
    ) values (
        target_trigger_key,
        next_version_no,
        current_version.id,
        target_status,
        target_note,
        acting_user
    )
    returning id into new_version_id;

    return new_version_id;
end;
$$;

revoke all on function public.save_collection_construction_trigger_disposition(jsonb) from public, anon, authenticated;
grant execute on function public.save_collection_construction_trigger_disposition(jsonb) to authenticated;

create or replace view public.collection_construction_trigger_workspace
with (security_invoker = true)
as
select
    c.trigger_key,
    c.unit_id,
    c.tower,
    c.floor_raw,
    c.milestone_id,
    c.milestone_code,
    c.milestone_label,
    c.payment_plan_source_kind,
    c.payment_plan_row_id,
    c.payment_plan_milestone_raw,
    c.due_percent,
    c.due_amount,
    c.construction_progress_version_id,
    c.construction_completed_at,
    c.became_eligible_at,
    coalesce(v.disposition_status, 'pending')::text as disposition_status,
    v.disposition_note,
    v.version_no as disposition_version_no,
    v.created_at as disposition_at,
    v.created_by as disposition_by,
    coalesce(nullif(p.display_name, ''), p.email, v.created_by::text) as disposition_by_name,
    l.current_status_raw,
    l.status_bucket,
    l.funding_raw,
    l.funding_bucket,
    coalesce(contact.customer_display_name, cr.name_masked) as customer_display_name,
    cr.name_masked as customer_name_masked,
    cr.city_raw as customer_city,
    contact.customer_mobile_raw,
    contact.customer_email_raw,
    l.demand_total,
    l.receipt_debit_total,
    l.receipt_credit_total,
    l.latest_receipt_date,
    l.balance_amount as ledger_balance_amount,
    case
        when coalesce(l.demand_total, 0) > 0
         and coalesce(l.receipt_credit_total, 0) <= coalesce(l.demand_total, 0)
            then greatest(coalesce(l.demand_total, 0) - coalesce(l.receipt_credit_total, 0), 0)
        else greatest(coalesce(l.balance_amount, 0), 0)
    end::numeric(14, 2) as financial_pending_amount,
    l.payment_plan_due_total,
    l.payment_plan_row_count,
    l.open_issue_count,
    l.source_file,
    l.source_sheet,
    l.source_row
from public.construction_collection_trigger_candidates c
join public.ledger_unit_summaries l on l.unit_id = c.unit_id
left join public.collection_construction_trigger_disposition_versions v
    on v.trigger_key = c.trigger_key
   and v.version_status = 'active'
left join public.app_profiles p on p.user_id = v.created_by
left join public.customer_redactions cr on cr.unit_id = c.unit_id
left join lateral crm_private.collection_customer_contact(c.unit_id) contact on true
where crm_private.has_app_role(array['admin', 'management', 'crm_staff']);

create or replace view public.collection_construction_trigger_history
with (security_invoker = true)
as
select
    d.trigger_key,
    d.unit_id,
    d.construction_progress_version_id,
    d.payment_plan_source_kind,
    d.payment_plan_row_id,
    v.id as disposition_version_id,
    v.version_no,
    v.version_status,
    v.supersedes_version_id,
    v.disposition_status,
    v.disposition_note,
    v.created_by,
    coalesce(nullif(p.display_name, ''), p.email, v.created_by::text) as created_by_name,
    v.created_at,
    v.superseded_at
from public.collection_construction_trigger_dispositions d
join public.collection_construction_trigger_disposition_versions v
    on v.trigger_key = d.trigger_key
left join public.app_profiles p on p.user_id = v.created_by
where crm_private.has_app_role(array['admin', 'management', 'crm_staff']);

revoke all on table public.collection_construction_trigger_workspace from public, anon, authenticated;
revoke all on table public.collection_construction_trigger_history from public, anon, authenticated;
grant select on table public.collection_construction_trigger_workspace to authenticated;
grant select on table public.collection_construction_trigger_history to authenticated;

comment on table public.collection_construction_trigger_dispositions is
    'Stable operational identity for a derived construction-to-collection trigger. Imported payment-plan data is never modified.';
comment on table public.collection_construction_trigger_disposition_versions is
    'Append-only CRM acknowledgement, dismissal, and management-reset history for construction collection triggers.';
comment on view public.collection_construction_trigger_workspace is
    'Collection Page inbox for active construction milestone triggers; no collection case, demand, receipt, or ledger posting is created automatically.';
