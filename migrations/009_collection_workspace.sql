-- Collection workspace operational layer.
-- Imported Excel and ledger source tables remain immutable source evidence.

create table if not exists public.collection_cases (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id) on delete cascade,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (unit_id)
);

create table if not exists public.collection_case_versions (
    id uuid primary key default gen_random_uuid(),
    case_id uuid not null references public.collection_cases(id) on delete cascade,
    unit_id text not null references public.units(unit_id) on delete cascade,
    version_no integer not null,
    version_status text not null default 'active'
        check (version_status in ('active', 'superseded')),
    supersedes_version_id uuid references public.collection_case_versions(id),
    collection_status text not null default 'open'
        check (collection_status in ('open', 'in_progress', 'promise_to_pay', 'dispute', 'on_hold', 'escalated', 'resolved', 'closed')),
    collection_stage text not null default 'not_started'
        check (collection_stage in ('not_started', 'contacted', 'promise_received', 'partial_payment', 'payment_received', 'disputed', 'escalated', 'on_hold', 'closed')),
    priority text not null default 'normal'
        check (priority in ('low', 'normal', 'high', 'urgent')),
    owner_user_id uuid references auth.users(id),
    promised_amount numeric(14, 2),
    promised_date date,
    hot_reason text,
    progress_note text,
    source_kind text not null default 'manual_collection'
        check (source_kind in ('manual_collection', 'ledger_balance', 'construction_milestone')),
    source_ref_table text,
    source_ref_id text,
    raw_values jsonb not null default '{}'::jsonb,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (case_id, version_no)
);

create unique index if not exists idx_collection_case_versions_one_active
    on public.collection_case_versions(case_id)
    where version_status = 'active';

create index if not exists idx_collection_case_versions_unit
    on public.collection_case_versions(unit_id);

create index if not exists idx_collection_case_versions_priority
    on public.collection_case_versions(priority);

create index if not exists idx_collection_case_versions_owner
    on public.collection_case_versions(owner_user_id);

create table if not exists public.collection_interaction_entries (
    id uuid primary key default gen_random_uuid(),
    case_id uuid not null references public.collection_cases(id) on delete cascade,
    unit_id text not null references public.units(unit_id) on delete cascade,
    workflow_status text not null default 'active'
        check (workflow_status in ('active', 'superseded', 'cancelled')),
    supersedes_interaction_id uuid references public.collection_interaction_entries(id),
    contacted_at timestamptz not null,
    channel text not null
        check (channel in ('phone', 'whatsapp', 'email', 'sms', 'office_visit', 'site_visit', 'other')),
    direction text not null default 'outbound'
        check (direction in ('outbound', 'inbound')),
    contacted_party_raw text,
    outcome text not null
        check (outcome in ('connected', 'no_answer', 'switched_off', 'callback_requested', 'promise_to_pay', 'dispute', 'paid_claimed', 'wrong_number', 'other')),
    conversation_note text not null,
    promised_amount numeric(14, 2),
    promised_date date,
    follow_up_required boolean not null default false,
    suggested_follow_up_at timestamptz,
    source_kind text not null default 'manual_collection'
        check (source_kind in ('manual_collection', 'construction_milestone')),
    raw_values jsonb not null default '{}'::jsonb,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    cancelled_at timestamptz,
    cancelled_by uuid references auth.users(id),
    cancellation_note text
);

create index if not exists idx_collection_interactions_unit
    on public.collection_interaction_entries(unit_id);

create index if not exists idx_collection_interactions_case
    on public.collection_interaction_entries(case_id);

create index if not exists idx_collection_interactions_contacted
    on public.collection_interaction_entries(contacted_at desc);

create index if not exists idx_collection_interactions_status
    on public.collection_interaction_entries(workflow_status);

create table if not exists public.collection_follow_up_entries (
    id uuid primary key default gen_random_uuid(),
    case_id uuid not null references public.collection_cases(id) on delete cascade,
    unit_id text not null references public.units(unit_id) on delete cascade,
    workflow_status text not null default 'active'
        check (workflow_status in ('active', 'completed', 'cancelled', 'superseded')),
    supersedes_follow_up_id uuid references public.collection_follow_up_entries(id),
    due_at timestamptz not null,
    follow_up_type text not null default 'call'
        check (follow_up_type in ('call', 'whatsapp', 'email', 'visit', 'internal_review', 'other')),
    assigned_to uuid references auth.users(id),
    priority text not null default 'normal'
        check (priority in ('low', 'normal', 'high', 'urgent')),
    reason_note text,
    completion_note text,
    completed_at timestamptz,
    completed_by uuid references auth.users(id),
    source_kind text not null default 'manual_collection'
        check (source_kind in ('manual_collection', 'construction_milestone')),
    source_ref_table text,
    source_ref_id text,
    raw_values jsonb not null default '{}'::jsonb,
    created_by uuid not null default auth.uid() references auth.users(id),
    updated_by uuid not null default auth.uid() references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    cancelled_at timestamptz,
    cancelled_by uuid references auth.users(id),
    cancellation_note text
);

create index if not exists idx_collection_followups_unit
    on public.collection_follow_up_entries(unit_id);

create index if not exists idx_collection_followups_case
    on public.collection_follow_up_entries(case_id);

create index if not exists idx_collection_followups_assigned
    on public.collection_follow_up_entries(assigned_to);

create index if not exists idx_collection_followups_due
    on public.collection_follow_up_entries(due_at);

create index if not exists idx_collection_followups_status
    on public.collection_follow_up_entries(workflow_status);

create index if not exists idx_collection_followups_priority
    on public.collection_follow_up_entries(priority);

alter table public.collection_cases enable row level security;
alter table public.collection_case_versions enable row level security;
alter table public.collection_interaction_entries enable row level security;
alter table public.collection_follow_up_entries enable row level security;

drop policy if exists "collection_cases_select_collection_roles" on public.collection_cases;
create policy "collection_cases_select_collection_roles"
    on public.collection_cases for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']));

drop policy if exists "collection_case_versions_select_collection_roles" on public.collection_case_versions;
create policy "collection_case_versions_select_collection_roles"
    on public.collection_case_versions for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']));

drop policy if exists "collection_interactions_select_collection_roles" on public.collection_interaction_entries;
create policy "collection_interactions_select_collection_roles"
    on public.collection_interaction_entries for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']));

drop policy if exists "collection_followups_select_collection_roles" on public.collection_follow_up_entries;
create policy "collection_followups_select_collection_roles"
    on public.collection_follow_up_entries for select
    to authenticated
    using (crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']));

revoke all on table public.collection_cases from public, anon, authenticated;
revoke all on table public.collection_case_versions from public, anon, authenticated;
revoke all on table public.collection_interaction_entries from public, anon, authenticated;
revoke all on table public.collection_follow_up_entries from public, anon, authenticated;

grant select on table public.collection_cases to authenticated;
grant select on table public.collection_case_versions to authenticated;
grant select on table public.collection_interaction_entries to authenticated;
grant select on table public.collection_follow_up_entries to authenticated;

drop trigger if exists set_collection_cases_updated_at on public.collection_cases;
create trigger set_collection_cases_updated_at
    before update on public.collection_cases
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_collection_case_versions_updated_at on public.collection_case_versions;
create trigger set_collection_case_versions_updated_at
    before update on public.collection_case_versions
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_collection_interactions_updated_at on public.collection_interaction_entries;
create trigger set_collection_interactions_updated_at
    before update on public.collection_interaction_entries
    for each row execute function crm_private.set_updated_at();

drop trigger if exists set_collection_followups_updated_at on public.collection_follow_up_entries;
create trigger set_collection_followups_updated_at
    before update on public.collection_follow_up_entries
    for each row execute function crm_private.set_updated_at();

drop trigger if exists audit_collection_cases on public.collection_cases;
create trigger audit_collection_cases
    after insert or update or delete on public.collection_cases
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_collection_case_versions on public.collection_case_versions;
create trigger audit_collection_case_versions
    after insert or update or delete on public.collection_case_versions
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_collection_interactions on public.collection_interaction_entries;
create trigger audit_collection_interactions
    after insert or update or delete on public.collection_interaction_entries
    for each row execute function crm_private.log_app_change();

drop trigger if exists audit_collection_followups on public.collection_follow_up_entries;
create trigger audit_collection_followups
    after insert or update or delete on public.collection_follow_up_entries
    for each row execute function crm_private.log_app_change();

create or replace function crm_private.ensure_collection_case(target_unit_id text, acting_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    target_case_id uuid;
begin
    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if not exists (select 1 from public.units u where u.unit_id = target_unit_id) then
        raise exception 'Unit % does not exist', target_unit_id;
    end if;

    insert into public.collection_cases (unit_id, created_by, updated_by)
    values (target_unit_id, acting_user, acting_user)
    on conflict (unit_id) do update set updated_by = excluded.updated_by
    returning id into target_case_id;

    return target_case_id;
end;
$$;

revoke all on function crm_private.ensure_collection_case(text, uuid) from public, anon, authenticated;

create or replace function public.save_collection_case_update(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_unit_id text;
    target_case_id uuid;
    previous_version_id uuid;
    previous_owner uuid;
    next_version_no integer;
    requested_owner uuid;
    new_version_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can update collection progress';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    target_unit_id := nullif(trim(request ->> 'unit_id'), '');
    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if nullif(trim(request ->> 'collection_status'), '') is null then
        raise exception 'collection_status is required';
    end if;

    if nullif(trim(request ->> 'collection_stage'), '') is null then
        raise exception 'collection_stage is required';
    end if;

    if nullif(trim(request ->> 'priority'), '') is null then
        raise exception 'priority is required';
    end if;

    target_case_id := crm_private.ensure_collection_case(target_unit_id, acting_user);
    requested_owner := nullif(trim(request ->> 'owner_user_id'), '')::uuid;

    select v.id, v.owner_user_id
      into previous_version_id, previous_owner
    from public.collection_case_versions v
    where v.case_id = target_case_id
      and v.version_status = 'active'
    for update;

    if requested_owner is not null
       and requested_owner <> acting_user
       and not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'CRM staff can assign collection ownership only to themselves';
    end if;

    update public.collection_case_versions
       set version_status = 'superseded',
           superseded_at = coalesce(superseded_at, now()),
           updated_by = acting_user
     where id = previous_version_id;

    select coalesce(max(version_no), 0) + 1
      into next_version_no
    from public.collection_case_versions
    where case_id = target_case_id;

    insert into public.collection_case_versions (
        case_id,
        unit_id,
        version_no,
        supersedes_version_id,
        collection_status,
        collection_stage,
        priority,
        owner_user_id,
        promised_amount,
        promised_date,
        hot_reason,
        progress_note,
        source_kind,
        source_ref_table,
        source_ref_id,
        raw_values,
        created_by,
        updated_by
    )
    values (
        target_case_id,
        target_unit_id,
        next_version_no,
        previous_version_id,
        nullif(trim(request ->> 'collection_status'), ''),
        nullif(trim(request ->> 'collection_stage'), ''),
        nullif(trim(request ->> 'priority'), ''),
        coalesce(requested_owner, previous_owner, acting_user),
        nullif(request ->> 'promised_amount', '')::numeric,
        nullif(request ->> 'promised_date', '')::date,
        nullif(trim(request ->> 'hot_reason'), ''),
        nullif(trim(request ->> 'progress_note'), ''),
        coalesce(nullif(trim(request ->> 'source_kind'), ''), 'manual_collection'),
        nullif(trim(request ->> 'source_ref_table'), ''),
        nullif(trim(request ->> 'source_ref_id'), ''),
        coalesce(request -> 'raw_values', '{}'::jsonb),
        acting_user,
        acting_user
    )
    returning id into new_version_id;

    return new_version_id;
end;
$$;

create or replace function public.create_collection_interaction(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_unit_id text;
    target_case_id uuid;
    new_interaction_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can create collection conversations';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    target_unit_id := nullif(trim(request ->> 'unit_id'), '');
    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if nullif(request ->> 'contacted_at', '') is null then
        raise exception 'contacted_at is required';
    end if;

    if nullif(trim(request ->> 'conversation_note'), '') is null then
        raise exception 'conversation_note is required';
    end if;

    target_case_id := crm_private.ensure_collection_case(target_unit_id, acting_user);

    insert into public.collection_interaction_entries (
        case_id,
        unit_id,
        contacted_at,
        channel,
        direction,
        contacted_party_raw,
        outcome,
        conversation_note,
        promised_amount,
        promised_date,
        follow_up_required,
        suggested_follow_up_at,
        source_kind,
        raw_values,
        created_by,
        updated_by
    )
    values (
        target_case_id,
        target_unit_id,
        nullif(request ->> 'contacted_at', '')::timestamptz,
        coalesce(nullif(trim(request ->> 'channel'), ''), 'phone'),
        coalesce(nullif(trim(request ->> 'direction'), ''), 'outbound'),
        nullif(trim(request ->> 'contacted_party_raw'), ''),
        coalesce(nullif(trim(request ->> 'outcome'), ''), 'connected'),
        nullif(trim(request ->> 'conversation_note'), ''),
        nullif(request ->> 'promised_amount', '')::numeric,
        nullif(request ->> 'promised_date', '')::date,
        coalesce((request ->> 'follow_up_required')::boolean, false),
        nullif(request ->> 'suggested_follow_up_at', '')::timestamptz,
        coalesce(nullif(trim(request ->> 'source_kind'), ''), 'manual_collection'),
        coalesce(request -> 'raw_values', '{}'::jsonb),
        acting_user,
        acting_user
    )
    returning id into new_interaction_id;

    if coalesce((request ->> 'follow_up_required')::boolean, false)
       and nullif(request ->> 'suggested_follow_up_at', '') is not null then
        insert into public.collection_follow_up_entries (
            case_id,
            unit_id,
            due_at,
            follow_up_type,
            assigned_to,
            priority,
            reason_note,
            raw_values,
            created_by,
            updated_by
        )
        values (
            target_case_id,
            target_unit_id,
            nullif(request ->> 'suggested_follow_up_at', '')::timestamptz,
            'call',
            acting_user,
            'normal',
            nullif(trim(request ->> 'conversation_note'), ''),
            jsonb_build_object('createdFromInteractionId', new_interaction_id),
            acting_user,
            acting_user
        );
    end if;

    return new_interaction_id;
end;
$$;

create or replace function public.update_collection_interaction(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_interaction_id uuid;
    source_row public.collection_interaction_entries%rowtype;
    new_interaction_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can edit collection conversations';
    end if;

    target_interaction_id := nullif(request ->> 'interaction_id', '')::uuid;
    if target_interaction_id is null then
        raise exception 'interaction_id is required';
    end if;

    select *
      into source_row
    from public.collection_interaction_entries
    where id = target_interaction_id
      and workflow_status = 'active'
    for update;

    if source_row.id is null then
        raise exception 'Active collection interaction % does not exist', target_interaction_id;
    end if;

    if not crm_private.has_app_role(array['admin', 'management'])
       and source_row.created_by <> acting_user then
        raise exception 'CRM staff can edit only their own collection conversations';
    end if;

    update public.collection_interaction_entries
       set workflow_status = 'superseded',
           updated_by = acting_user
     where id = target_interaction_id;

    insert into public.collection_interaction_entries (
        case_id,
        unit_id,
        workflow_status,
        supersedes_interaction_id,
        contacted_at,
        channel,
        direction,
        contacted_party_raw,
        outcome,
        conversation_note,
        promised_amount,
        promised_date,
        follow_up_required,
        suggested_follow_up_at,
        source_kind,
        raw_values,
        created_by,
        updated_by
    )
    values (
        source_row.case_id,
        source_row.unit_id,
        'active',
        source_row.id,
        coalesce(nullif(request ->> 'contacted_at', '')::timestamptz, source_row.contacted_at),
        coalesce(nullif(trim(request ->> 'channel'), ''), source_row.channel),
        coalesce(nullif(trim(request ->> 'direction'), ''), source_row.direction),
        nullif(trim(request ->> 'contacted_party_raw'), ''),
        coalesce(nullif(trim(request ->> 'outcome'), ''), source_row.outcome),
        coalesce(nullif(trim(request ->> 'conversation_note'), ''), source_row.conversation_note),
        nullif(request ->> 'promised_amount', '')::numeric,
        nullif(request ->> 'promised_date', '')::date,
        coalesce((request ->> 'follow_up_required')::boolean, source_row.follow_up_required),
        nullif(request ->> 'suggested_follow_up_at', '')::timestamptz,
        coalesce(nullif(trim(request ->> 'source_kind'), ''), source_row.source_kind),
        coalesce(request -> 'raw_values', source_row.raw_values, '{}'::jsonb),
        acting_user,
        acting_user
    )
    returning id into new_interaction_id;

    return new_interaction_id;
end;
$$;

create or replace function public.cancel_collection_interaction(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_interaction_id uuid;
    note text;
    cancelled_id uuid;
    owner_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can cancel collection conversations';
    end if;

    target_interaction_id := nullif(request ->> 'interaction_id', '')::uuid;
    note := nullif(trim(request ->> 'cancellation_note'), '');

    if target_interaction_id is null then
        raise exception 'interaction_id is required';
    end if;

    if note is null then
        raise exception 'cancellation_note is required';
    end if;

    select created_by
      into owner_id
    from public.collection_interaction_entries
    where id = target_interaction_id
      and workflow_status = 'active'
    for update;

    if owner_id is null then
        raise exception 'Active collection interaction % does not exist', target_interaction_id;
    end if;

    if not crm_private.has_app_role(array['admin', 'management'])
       and owner_id <> acting_user then
        raise exception 'CRM staff can cancel only their own collection conversations';
    end if;

    update public.collection_interaction_entries
       set workflow_status = 'cancelled',
           cancelled_at = now(),
           cancelled_by = acting_user,
           cancellation_note = note,
           updated_by = acting_user
     where id = target_interaction_id
       and workflow_status = 'active'
    returning id into cancelled_id;

    return cancelled_id;
end;
$$;

create or replace function public.create_collection_follow_up(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_unit_id text;
    target_case_id uuid;
    requested_assignee uuid;
    new_follow_up_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can create collection follow-ups';
    end if;

    target_unit_id := nullif(trim(request ->> 'unit_id'), '');
    requested_assignee := nullif(trim(request ->> 'assigned_to'), '')::uuid;

    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if nullif(request ->> 'due_at', '') is null then
        raise exception 'due_at is required';
    end if;

    if requested_assignee is not null
       and requested_assignee <> acting_user
       and not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'CRM staff can assign follow-ups only to themselves';
    end if;

    target_case_id := crm_private.ensure_collection_case(target_unit_id, acting_user);

    insert into public.collection_follow_up_entries (
        case_id,
        unit_id,
        due_at,
        follow_up_type,
        assigned_to,
        priority,
        reason_note,
        source_kind,
        source_ref_table,
        source_ref_id,
        raw_values,
        created_by,
        updated_by
    )
    values (
        target_case_id,
        target_unit_id,
        nullif(request ->> 'due_at', '')::timestamptz,
        coalesce(nullif(trim(request ->> 'follow_up_type'), ''), 'call'),
        coalesce(requested_assignee, acting_user),
        coalesce(nullif(trim(request ->> 'priority'), ''), 'normal'),
        nullif(trim(request ->> 'reason_note'), ''),
        coalesce(nullif(trim(request ->> 'source_kind'), ''), 'manual_collection'),
        nullif(trim(request ->> 'source_ref_table'), ''),
        nullif(trim(request ->> 'source_ref_id'), ''),
        coalesce(request -> 'raw_values', '{}'::jsonb),
        acting_user,
        acting_user
    )
    returning id into new_follow_up_id;

    return new_follow_up_id;
end;
$$;

create or replace function public.update_collection_follow_up(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_follow_up_id uuid;
    source_row public.collection_follow_up_entries%rowtype;
    requested_assignee uuid;
    new_follow_up_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can edit collection follow-ups';
    end if;

    target_follow_up_id := nullif(request ->> 'follow_up_id', '')::uuid;
    requested_assignee := nullif(trim(request ->> 'assigned_to'), '')::uuid;

    if target_follow_up_id is null then
        raise exception 'follow_up_id is required';
    end if;

    select *
      into source_row
    from public.collection_follow_up_entries
    where id = target_follow_up_id
      and workflow_status = 'active'
    for update;

    if source_row.id is null then
        raise exception 'Active collection follow-up % does not exist', target_follow_up_id;
    end if;

    if not crm_private.has_app_role(array['admin', 'management'])
       and source_row.created_by <> acting_user
       and source_row.assigned_to <> acting_user then
        raise exception 'CRM staff can edit only their own or assigned collection follow-ups';
    end if;

    if requested_assignee is not null
       and requested_assignee <> acting_user
       and not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'CRM staff can assign follow-ups only to themselves';
    end if;

    update public.collection_follow_up_entries
       set workflow_status = 'superseded',
           updated_by = acting_user
     where id = target_follow_up_id;

    insert into public.collection_follow_up_entries (
        case_id,
        unit_id,
        workflow_status,
        supersedes_follow_up_id,
        due_at,
        follow_up_type,
        assigned_to,
        priority,
        reason_note,
        source_kind,
        source_ref_table,
        source_ref_id,
        raw_values,
        created_by,
        updated_by
    )
    values (
        source_row.case_id,
        source_row.unit_id,
        'active',
        source_row.id,
        coalesce(nullif(request ->> 'due_at', '')::timestamptz, source_row.due_at),
        coalesce(nullif(trim(request ->> 'follow_up_type'), ''), source_row.follow_up_type),
        coalesce(requested_assignee, source_row.assigned_to, acting_user),
        coalesce(nullif(trim(request ->> 'priority'), ''), source_row.priority),
        nullif(trim(request ->> 'reason_note'), ''),
        coalesce(nullif(trim(request ->> 'source_kind'), ''), source_row.source_kind),
        nullif(trim(request ->> 'source_ref_table'), ''),
        nullif(trim(request ->> 'source_ref_id'), ''),
        coalesce(request -> 'raw_values', source_row.raw_values, '{}'::jsonb),
        acting_user,
        acting_user
    )
    returning id into new_follow_up_id;

    return new_follow_up_id;
end;
$$;

create or replace function public.complete_collection_follow_up(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_follow_up_id uuid;
    note text;
    completed_id uuid;
    source_row public.collection_follow_up_entries%rowtype;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can complete collection follow-ups';
    end if;

    target_follow_up_id := nullif(request ->> 'follow_up_id', '')::uuid;
    note := nullif(trim(request ->> 'completion_note'), '');

    if target_follow_up_id is null then
        raise exception 'follow_up_id is required';
    end if;

    if note is null then
        raise exception 'completion_note is required';
    end if;

    select *
      into source_row
    from public.collection_follow_up_entries
    where id = target_follow_up_id
      and workflow_status = 'active'
    for update;

    if source_row.id is null then
        raise exception 'Active collection follow-up % does not exist', target_follow_up_id;
    end if;

    if not crm_private.has_app_role(array['admin', 'management'])
       and source_row.created_by <> acting_user
       and source_row.assigned_to <> acting_user then
        raise exception 'CRM staff can complete only their own or assigned collection follow-ups';
    end if;

    update public.collection_follow_up_entries
       set workflow_status = 'completed',
           completion_note = note,
           completed_at = now(),
           completed_by = acting_user,
           updated_by = acting_user
     where id = target_follow_up_id
       and workflow_status = 'active'
    returning id into completed_id;

    return completed_id;
end;
$$;

create or replace function public.cancel_collection_follow_up(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_follow_up_id uuid;
    note text;
    cancelled_id uuid;
    source_row public.collection_follow_up_entries%rowtype;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management', 'crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can cancel collection follow-ups';
    end if;

    target_follow_up_id := nullif(request ->> 'follow_up_id', '')::uuid;
    note := nullif(trim(request ->> 'cancellation_note'), '');

    if target_follow_up_id is null then
        raise exception 'follow_up_id is required';
    end if;

    if note is null then
        raise exception 'cancellation_note is required';
    end if;

    select *
      into source_row
    from public.collection_follow_up_entries
    where id = target_follow_up_id
      and workflow_status = 'active'
    for update;

    if source_row.id is null then
        raise exception 'Active collection follow-up % does not exist', target_follow_up_id;
    end if;

    if not crm_private.has_app_role(array['admin', 'management'])
       and source_row.created_by <> acting_user
       and source_row.assigned_to <> acting_user then
        raise exception 'CRM staff can cancel only their own or assigned collection follow-ups';
    end if;

    update public.collection_follow_up_entries
       set workflow_status = 'cancelled',
           cancelled_at = now(),
           cancelled_by = acting_user,
           cancellation_note = note,
           updated_by = acting_user
     where id = target_follow_up_id
       and workflow_status = 'active'
    returning id into cancelled_id;

    return cancelled_id;
end;
$$;

revoke all on function public.save_collection_case_update(jsonb) from public, anon, authenticated;
revoke all on function public.create_collection_interaction(jsonb) from public, anon, authenticated;
revoke all on function public.update_collection_interaction(jsonb) from public, anon, authenticated;
revoke all on function public.cancel_collection_interaction(jsonb) from public, anon, authenticated;
revoke all on function public.create_collection_follow_up(jsonb) from public, anon, authenticated;
revoke all on function public.update_collection_follow_up(jsonb) from public, anon, authenticated;
revoke all on function public.complete_collection_follow_up(jsonb) from public, anon, authenticated;
revoke all on function public.cancel_collection_follow_up(jsonb) from public, anon, authenticated;

grant execute on function public.save_collection_case_update(jsonb) to authenticated;
grant execute on function public.create_collection_interaction(jsonb) to authenticated;
grant execute on function public.update_collection_interaction(jsonb) to authenticated;
grant execute on function public.cancel_collection_interaction(jsonb) to authenticated;
grant execute on function public.create_collection_follow_up(jsonb) to authenticated;
grant execute on function public.update_collection_follow_up(jsonb) to authenticated;
grant execute on function public.complete_collection_follow_up(jsonb) to authenticated;
grant execute on function public.cancel_collection_follow_up(jsonb) to authenticated;

create or replace view public.collection_worklist
with (security_invoker = true)
as
select
    l.unit_id,
    l.tower,
    l.floor_raw,
    l.current_status_raw,
    l.status_bucket,
    l.funding_raw,
    l.funding_bucket,
    cr.name_masked as customer_display_name,
    cr.city_raw as customer_city,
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
    c.id as collection_case_id,
    active_case.id as collection_version_id,
    active_case.collection_status,
    active_case.collection_stage,
    active_case.priority,
    active_case.owner_user_id,
    active_case.promised_amount,
    active_case.promised_date,
    active_case.hot_reason,
    active_case.progress_note,
    latest_interaction.last_contacted_at,
    latest_interaction.latest_interaction_outcome,
    coalesce(interaction_counts.interaction_count, 0)::integer as interaction_count,
    followup_summary.next_follow_up_at,
    coalesce(followup_summary.active_follow_up_count, 0)::integer as active_follow_up_count,
    coalesce(followup_summary.overdue_follow_up_count, 0)::integer as overdue_follow_up_count,
    coalesce(followup_summary.today_follow_up_count, 0)::integer as today_follow_up_count,
    (
        case
            when coalesce(l.demand_total, 0) > 0
             and coalesce(l.receipt_credit_total, 0) <= coalesce(l.demand_total, 0)
                then greatest(coalesce(l.demand_total, 0) - coalesce(l.receipt_credit_total, 0), 0)
            else greatest(coalesce(l.balance_amount, 0), 0)
        end
    ) > 0 as is_pending_collection,
    (
        active_case.priority in ('high', 'urgent')
        or coalesce(followup_summary.overdue_follow_up_count, 0) > 0
        or (
            active_case.promised_date is not null
            and active_case.promised_date < current_date
            and (
                case
                    when coalesce(l.demand_total, 0) > 0
                     and coalesce(l.receipt_credit_total, 0) <= coalesce(l.demand_total, 0)
                        then greatest(coalesce(l.demand_total, 0) - coalesce(l.receipt_credit_total, 0), 0)
                    else greatest(coalesce(l.balance_amount, 0), 0)
                end
            ) > 0
        )
    ) as is_hot,
    l.source_file,
    l.source_sheet,
    l.source_row
from public.ledger_unit_summaries l
left join public.customer_redactions cr on cr.unit_id = l.unit_id
left join public.collection_cases c on c.unit_id = l.unit_id
left join public.collection_case_versions active_case
    on active_case.case_id = c.id
   and active_case.version_status = 'active'
left join lateral (
    select
        max(i.contacted_at) as last_contacted_at,
        (array_agg(i.outcome order by i.contacted_at desc, i.created_at desc))[1] as latest_interaction_outcome
    from public.collection_interaction_entries i
    where i.case_id = c.id
      and i.workflow_status = 'active'
) latest_interaction on true
left join lateral (
    select count(*) as interaction_count
    from public.collection_interaction_entries i
    where i.case_id = c.id
      and i.workflow_status = 'active'
) interaction_counts on true
left join lateral (
    select
        min(f.due_at) filter (where f.workflow_status = 'active') as next_follow_up_at,
        count(*) filter (where f.workflow_status = 'active') as active_follow_up_count,
        count(*) filter (where f.workflow_status = 'active' and f.due_at < now()) as overdue_follow_up_count,
        count(*) filter (where f.workflow_status = 'active' and f.due_at::date = current_date) as today_follow_up_count
    from public.collection_follow_up_entries f
    where f.case_id = c.id
) followup_summary on true
where crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts'])
  and (
      (
        case
            when coalesce(l.demand_total, 0) > 0
             and coalesce(l.receipt_credit_total, 0) <= coalesce(l.demand_total, 0)
                then greatest(coalesce(l.demand_total, 0) - coalesce(l.receipt_credit_total, 0), 0)
            else greatest(coalesce(l.balance_amount, 0), 0)
        end
      ) > 0
      or c.id is not null
      or coalesce(followup_summary.active_follow_up_count, 0) > 0
  );

create or replace view public.collection_case_history
with (security_invoker = true)
as
select
    v.id,
    v.case_id,
    v.unit_id,
    v.version_no,
    v.version_status,
    v.supersedes_version_id,
    v.collection_status,
    v.collection_stage,
    v.priority,
    v.owner_user_id,
    v.promised_amount,
    v.promised_date,
    v.hot_reason,
    v.progress_note,
    v.source_kind,
    v.source_ref_table,
    v.source_ref_id,
    v.raw_values,
    v.created_by,
    v.updated_by,
    v.created_at,
    v.updated_at,
    v.superseded_at
from public.collection_case_versions v
where crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']);

create or replace view public.collection_interaction_history
with (security_invoker = true)
as
select
    i.id,
    i.case_id,
    i.unit_id,
    i.workflow_status,
    i.supersedes_interaction_id,
    i.contacted_at,
    i.channel,
    i.direction,
    i.contacted_party_raw,
    i.outcome,
    i.conversation_note,
    i.promised_amount,
    i.promised_date,
    i.follow_up_required,
    i.suggested_follow_up_at,
    i.source_kind,
    i.raw_values,
    i.created_by,
    i.updated_by,
    i.created_at,
    i.updated_at,
    i.cancelled_at,
    i.cancelled_by,
    i.cancellation_note
from public.collection_interaction_entries i
where crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']);

create or replace view public.collection_follow_up_history
with (security_invoker = true)
as
select
    f.id,
    f.case_id,
    f.unit_id,
    f.workflow_status,
    f.supersedes_follow_up_id,
    f.due_at,
    f.follow_up_type,
    f.assigned_to,
    f.priority,
    f.reason_note,
    f.completion_note,
    f.completed_at,
    f.completed_by,
    f.source_kind,
    f.source_ref_table,
    f.source_ref_id,
    f.raw_values,
    f.created_by,
    f.updated_by,
    f.created_at,
    f.updated_at,
    f.cancelled_at,
    f.cancelled_by,
    f.cancellation_note
from public.collection_follow_up_entries f
where crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']);

create or replace view public.collection_timeline_history
with (security_invoker = true)
as
select
    v.id,
    v.unit_id,
    v.case_id,
    'case_update'::text as event_kind,
    v.version_status as event_status,
    v.updated_at as event_at,
    v.created_at,
    v.updated_at,
    v.updated_by as actor_user_id,
    ('Progress updated to ' || replace(v.collection_status, '_', ' '))::text as title,
    coalesce(v.progress_note, v.hot_reason, '')::text as body,
    jsonb_build_object(
        'versionNo', v.version_no,
        'stage', v.collection_stage,
        'priority', v.priority,
        'promisedAmount', v.promised_amount,
        'promisedDate', v.promised_date
    ) as metadata,
    v.source_kind
from public.collection_case_versions v
where crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts'])
union all
select
    i.id,
    i.unit_id,
    i.case_id,
    'conversation'::text as event_kind,
    i.workflow_status as event_status,
    i.updated_at as event_at,
    i.created_at,
    i.updated_at,
    i.updated_by as actor_user_id,
    (replace(i.channel, '_', ' ') || ' - ' || replace(i.outcome, '_', ' '))::text as title,
    i.conversation_note::text as body,
    jsonb_build_object(
        'contactedAt', i.contacted_at,
        'direction', i.direction,
        'contactedParty', i.contacted_party_raw,
        'promisedAmount', i.promised_amount,
        'promisedDate', i.promised_date,
        'followUpRequired', i.follow_up_required,
        'suggestedFollowUpAt', i.suggested_follow_up_at,
        'cancellationNote', i.cancellation_note
    ) as metadata,
    i.source_kind
from public.collection_interaction_entries i
where crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts'])
union all
select
    f.id,
    f.unit_id,
    f.case_id,
    'follow_up'::text as event_kind,
    f.workflow_status as event_status,
    f.updated_at as event_at,
    f.created_at,
    f.updated_at,
    f.updated_by as actor_user_id,
    (replace(f.follow_up_type, '_', ' ') || ' follow-up ' || f.workflow_status)::text as title,
    coalesce(f.completion_note, f.cancellation_note, f.reason_note, '')::text as body,
    jsonb_build_object(
        'dueAt', f.due_at,
        'priority', f.priority,
        'assignedTo', f.assigned_to,
        'completedAt', f.completed_at,
        'completedBy', f.completed_by,
        'sourceRefTable', f.source_ref_table,
        'sourceRefId', f.source_ref_id
    ) as metadata,
    f.source_kind
from public.collection_follow_up_entries f
where crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts']);

revoke all on table public.collection_worklist from public, anon, authenticated;
revoke all on table public.collection_case_history from public, anon, authenticated;
revoke all on table public.collection_interaction_history from public, anon, authenticated;
revoke all on table public.collection_follow_up_history from public, anon, authenticated;
revoke all on table public.collection_timeline_history from public, anon, authenticated;

grant select on public.collection_worklist to authenticated;
grant select on public.collection_case_history to authenticated;
grant select on public.collection_interaction_history to authenticated;
grant select on public.collection_follow_up_history to authenticated;
grant select on public.collection_timeline_history to authenticated;

comment on table public.collection_cases is
    'Stable per-unit collection case header. Imported source evidence remains unchanged.';
comment on table public.collection_case_versions is
    'Versioned collection progress state. Superseded rows preserve update history.';
comment on table public.collection_interaction_entries is
    'Collection conversation/contact records with supersede and cancellation history.';
comment on table public.collection_follow_up_entries is
    'Collection follow-up task records with active, completed, cancelled, and superseded history.';
comment on view public.collection_worklist is
    'Ledger-connected collection queue for pending units and active collection work.';
comment on view public.collection_timeline_history is
    'Unified timestamped vertical history feed for collection progress, conversations, and follow-ups.';
