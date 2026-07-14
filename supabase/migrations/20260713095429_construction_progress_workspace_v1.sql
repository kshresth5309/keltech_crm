-- Construction Progress v1 operational workspace.
-- Imported units and payment-plan rows remain immutable evidence.

alter table public.app_profiles
    drop constraint if exists app_profiles_role_check;

alter table public.app_profiles
    add constraint app_profiles_role_check
    check (role in ('admin', 'management', 'accounts', 'crm_staff', 'legal', 'construction_head'));

create table if not exists public.construction_milestones (
    id uuid primary key default gen_random_uuid(),
    code text not null unique,
    created_by uuid references auth.users(id),
    created_at timestamptz not null default now()
);

create table if not exists public.construction_milestone_versions (
    id uuid primary key default gen_random_uuid(),
    milestone_id uuid not null references public.construction_milestones(id) on delete cascade,
    version_no integer not null,
    version_status text not null default 'active'
        check (version_status in ('active', 'superseded')),
    label text not null,
    description text,
    display_order integer not null default 0,
    is_active boolean not null default true,
    collection_relevant boolean not null default false,
    change_note text,
    created_by uuid references auth.users(id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (milestone_id, version_no)
);

create unique index if not exists idx_construction_milestone_versions_one_active
    on public.construction_milestone_versions(milestone_id)
    where version_status = 'active';

create table if not exists public.construction_progress_batches (
    id uuid primary key default gen_random_uuid(),
    milestone_id uuid not null references public.construction_milestones(id),
    milestone_version_id uuid not null references public.construction_milestone_versions(id),
    action text not null check (action in ('complete', 'reopen')),
    tower_snapshot text not null,
    floor_raw_snapshot text,
    effective_at timestamptz not null,
    note text,
    reason text,
    selected_count integer not null check (selected_count > 0),
    changed_count integer not null default 0 check (changed_count >= 0),
    unchanged_count integer not null default 0 check (unchanged_count >= 0),
    submitted_by uuid not null references auth.users(id),
    created_at timestamptz not null default now()
);

create table if not exists public.construction_progress_batch_units (
    id uuid primary key default gen_random_uuid(),
    batch_id uuid not null references public.construction_progress_batches(id) on delete cascade,
    unit_id text not null references public.units(unit_id),
    tower_snapshot text not null,
    floor_raw_snapshot text,
    result text not null
        check (result in ('changed', 'already_complete', 'already_reopened', 'rejected')),
    result_note text,
    created_at timestamptz not null default now(),
    unique (batch_id, unit_id)
);

create table if not exists public.construction_unit_progress (
    id uuid primary key default gen_random_uuid(),
    milestone_id uuid not null references public.construction_milestones(id),
    unit_id text not null references public.units(unit_id),
    created_by uuid not null references auth.users(id),
    created_at timestamptz not null default now(),
    unique (milestone_id, unit_id)
);

create table if not exists public.construction_unit_progress_versions (
    id uuid primary key default gen_random_uuid(),
    progress_id uuid not null references public.construction_unit_progress(id) on delete cascade,
    batch_id uuid not null references public.construction_progress_batches(id),
    milestone_version_id uuid not null references public.construction_milestone_versions(id),
    version_no integer not null,
    version_status text not null default 'active'
        check (version_status in ('active', 'superseded')),
    progress_status text not null
        check (progress_status in ('completed', 'reopened')),
    effective_at timestamptz not null,
    progress_note text,
    correction_reason text,
    created_by uuid not null references auth.users(id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (progress_id, version_no)
);

create unique index if not exists idx_construction_progress_versions_one_active
    on public.construction_unit_progress_versions(progress_id)
    where version_status = 'active';

create table if not exists public.construction_payment_plan_links (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id),
    payment_plan_source_kind text not null
        check (payment_plan_source_kind in ('imported_excel', 'operational_booking')),
    payment_plan_row_id uuid not null,
    created_by uuid not null references auth.users(id),
    created_at timestamptz not null default now(),
    unique (payment_plan_source_kind, payment_plan_row_id)
);

create table if not exists public.construction_payment_plan_link_versions (
    id uuid primary key default gen_random_uuid(),
    link_id uuid not null references public.construction_payment_plan_links(id) on delete cascade,
    milestone_id uuid not null references public.construction_milestones(id),
    version_no integer not null,
    version_status text not null default 'active'
        check (version_status in ('active', 'superseded')),
    review_status text not null
        check (review_status in ('suggested', 'approved', 'rejected')),
    match_method text not null
        check (match_method in ('exact_rule', 'normalized_rule', 'manual')),
    confidence text not null
        check (confidence in ('exact', 'inferred', 'manual_review', 'unparsed')),
    review_note text,
    created_by uuid not null references auth.users(id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (link_id, version_no)
);

create unique index if not exists idx_construction_payment_link_versions_one_active
    on public.construction_payment_plan_link_versions(link_id)
    where version_status = 'active';

create index if not exists idx_construction_milestone_versions_milestone
    on public.construction_milestone_versions(milestone_id);
create index if not exists idx_construction_batches_milestone_created
    on public.construction_progress_batches(milestone_id, created_at desc);
create index if not exists idx_construction_batches_submitted_by
    on public.construction_progress_batches(submitted_by);
create index if not exists idx_construction_batch_units_unit
    on public.construction_progress_batch_units(unit_id);
create index if not exists idx_construction_unit_progress_unit
    on public.construction_unit_progress(unit_id);
create index if not exists idx_construction_unit_progress_created_by
    on public.construction_unit_progress(created_by);
create index if not exists idx_construction_progress_versions_batch
    on public.construction_unit_progress_versions(batch_id);
create index if not exists idx_construction_progress_versions_created_by
    on public.construction_unit_progress_versions(created_by);
create index if not exists idx_construction_payment_links_unit
    on public.construction_payment_plan_links(unit_id);
create index if not exists idx_construction_payment_links_created_by
    on public.construction_payment_plan_links(created_by);
create index if not exists idx_construction_payment_link_versions_milestone
    on public.construction_payment_plan_link_versions(milestone_id);
create index if not exists idx_construction_payment_link_versions_created_by
    on public.construction_payment_plan_link_versions(created_by);

alter table public.construction_milestones enable row level security;
alter table public.construction_milestone_versions enable row level security;
alter table public.construction_progress_batches enable row level security;
alter table public.construction_progress_batch_units enable row level security;
alter table public.construction_unit_progress enable row level security;
alter table public.construction_unit_progress_versions enable row level security;
alter table public.construction_payment_plan_links enable row level security;
alter table public.construction_payment_plan_link_versions enable row level security;

create or replace function crm_private.can_view_construction()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select crm_private.has_app_role(array['construction_head', 'admin', 'management', 'crm_staff'])
$$;

revoke all on function crm_private.can_view_construction() from public, anon, authenticated;
grant execute on function crm_private.can_view_construction() to authenticated;

create or replace function crm_private.construction_actor_display_name(target_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(nullif(p.display_name, ''), p.email)
    from public.app_profiles p
    where p.user_id = target_user_id
      and crm_private.can_view_construction()
    limit 1
$$;

revoke all on function crm_private.construction_actor_display_name(uuid) from public, anon, authenticated;
grant execute on function crm_private.construction_actor_display_name(uuid) to authenticated;

drop policy if exists "construction_milestones_select_roles" on public.construction_milestones;
create policy "construction_milestones_select_roles"
    on public.construction_milestones for select
    to authenticated
    using ((select crm_private.can_view_construction()));

drop policy if exists "construction_milestone_versions_select_roles" on public.construction_milestone_versions;
create policy "construction_milestone_versions_select_roles"
    on public.construction_milestone_versions for select
    to authenticated
    using ((select crm_private.can_view_construction()));

drop policy if exists "construction_batches_select_roles" on public.construction_progress_batches;
create policy "construction_batches_select_roles"
    on public.construction_progress_batches for select
    to authenticated
    using ((select crm_private.can_view_construction()));

drop policy if exists "construction_batch_units_select_roles" on public.construction_progress_batch_units;
create policy "construction_batch_units_select_roles"
    on public.construction_progress_batch_units for select
    to authenticated
    using ((select crm_private.can_view_construction()));

drop policy if exists "construction_unit_progress_select_roles" on public.construction_unit_progress;
create policy "construction_unit_progress_select_roles"
    on public.construction_unit_progress for select
    to authenticated
    using ((select crm_private.can_view_construction()));

drop policy if exists "construction_progress_versions_select_roles" on public.construction_unit_progress_versions;
create policy "construction_progress_versions_select_roles"
    on public.construction_unit_progress_versions for select
    to authenticated
    using ((select crm_private.can_view_construction()));

drop policy if exists "construction_payment_links_select_roles" on public.construction_payment_plan_links;
create policy "construction_payment_links_select_roles"
    on public.construction_payment_plan_links for select
    to authenticated
    using ((select crm_private.can_view_construction()));

drop policy if exists "construction_payment_link_versions_select_roles" on public.construction_payment_plan_link_versions;
create policy "construction_payment_link_versions_select_roles"
    on public.construction_payment_plan_link_versions for select
    to authenticated
    using ((select crm_private.can_view_construction()));

revoke all on table public.construction_milestones from public, anon, authenticated;
revoke all on table public.construction_milestone_versions from public, anon, authenticated;
revoke all on table public.construction_progress_batches from public, anon, authenticated;
revoke all on table public.construction_progress_batch_units from public, anon, authenticated;
revoke all on table public.construction_unit_progress from public, anon, authenticated;
revoke all on table public.construction_unit_progress_versions from public, anon, authenticated;
revoke all on table public.construction_payment_plan_links from public, anon, authenticated;
revoke all on table public.construction_payment_plan_link_versions from public, anon, authenticated;

grant select on table public.construction_milestones to authenticated;
grant select on table public.construction_milestone_versions to authenticated;
grant select on table public.construction_progress_batches to authenticated;
grant select on table public.construction_progress_batch_units to authenticated;
grant select on table public.construction_unit_progress to authenticated;
grant select on table public.construction_unit_progress_versions to authenticated;
grant select on table public.construction_payment_plan_links to authenticated;
grant select on table public.construction_payment_plan_link_versions to authenticated;

create or replace function crm_private.log_construction_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    row_data jsonb;
    old_data jsonb;
    new_data jsonb;
    target_unit_id text;
    target_actor uuid;
    target_row_id uuid;
begin
    old_data := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
    new_data := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
    row_data := coalesce(new_data, old_data, '{}'::jsonb);
    target_unit_id := nullif(row_data ->> 'unit_id', '');
    target_actor := coalesce(
        nullif(row_data ->> 'submitted_by', '')::uuid,
        nullif(row_data ->> 'created_by', '')::uuid,
        auth.uid()
    );
    target_row_id := nullif(row_data ->> 'id', '')::uuid;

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
    ) values (
        tg_table_name,
        target_unit_id,
        target_row_id,
        lower(tg_op),
        'record',
        old_data,
        new_data,
        target_actor,
        tg_table_schema || '.' || tg_table_name
    );

    return coalesce(new, old);
end;
$$;

revoke all on function crm_private.log_construction_change() from public, anon, authenticated;

drop trigger if exists audit_construction_milestones on public.construction_milestones;
create trigger audit_construction_milestones
    after insert or update or delete on public.construction_milestones
    for each row execute function crm_private.log_construction_change();
drop trigger if exists audit_construction_milestone_versions on public.construction_milestone_versions;
create trigger audit_construction_milestone_versions
    after insert or update or delete on public.construction_milestone_versions
    for each row execute function crm_private.log_construction_change();
drop trigger if exists audit_construction_progress_batches on public.construction_progress_batches;
create trigger audit_construction_progress_batches
    after insert or update or delete on public.construction_progress_batches
    for each row execute function crm_private.log_construction_change();
drop trigger if exists audit_construction_progress_batch_units on public.construction_progress_batch_units;
create trigger audit_construction_progress_batch_units
    after insert or update or delete on public.construction_progress_batch_units
    for each row execute function crm_private.log_construction_change();
drop trigger if exists audit_construction_unit_progress on public.construction_unit_progress;
create trigger audit_construction_unit_progress
    after insert or update or delete on public.construction_unit_progress
    for each row execute function crm_private.log_construction_change();
drop trigger if exists audit_construction_unit_progress_versions on public.construction_unit_progress_versions;
create trigger audit_construction_unit_progress_versions
    after insert or update or delete on public.construction_unit_progress_versions
    for each row execute function crm_private.log_construction_change();
drop trigger if exists audit_construction_payment_plan_links on public.construction_payment_plan_links;
create trigger audit_construction_payment_plan_links
    after insert or update or delete on public.construction_payment_plan_links
    for each row execute function crm_private.log_construction_change();
drop trigger if exists audit_construction_payment_plan_link_versions on public.construction_payment_plan_link_versions;
create trigger audit_construction_payment_plan_link_versions
    after insert or update or delete on public.construction_payment_plan_link_versions
    for each row execute function crm_private.log_construction_change();

insert into public.construction_milestones (code)
values
    ('floor_slab'),
    ('superstructure'),
    ('tile_work'),
    ('internal_painting'),
    ('possession_readiness')
on conflict (code) do nothing;

insert into public.construction_milestone_versions (
    milestone_id,
    version_no,
    label,
    description,
    display_order,
    is_active,
    collection_relevant,
    change_note
)
select
    m.id,
    1,
    seed.label,
    seed.description,
    seed.display_order,
    true,
    false,
    'Construction Progress v1 seed; collection triggering requires explicit approval.'
from (
    values
        ('floor_slab', 'Floor / Roof Slab', 'Floor or roof slab construction stage.', 10),
        ('superstructure', 'Superstructure Complete', 'Superstructure completion stage.', 20),
        ('tile_work', 'Tile Work', 'Tile work stage for the selected units.', 30),
        ('internal_painting', 'Internal Painting Done', 'Internal painting stage for the selected units.', 40),
        ('possession_readiness', 'Possession Readiness', 'Construction readiness before possession intimation.', 50)
) as seed(code, label, description, display_order)
join public.construction_milestones m on m.code = seed.code
where not exists (
    select 1
    from public.construction_milestone_versions mv
    where mv.milestone_id = m.id
      and mv.version_status = 'active'
);

create or replace function public.record_construction_progress(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_action text := nullif(trim(request ->> 'action'), '');
    target_milestone_id uuid;
    target_milestone_version_id uuid;
    target_tower text := nullif(trim(request ->> 'tower'), '');
    target_floor text := nullif(trim(request ->> 'floor_raw'), '');
    target_note text := nullif(trim(request ->> 'note'), '');
    target_reason text := nullif(trim(request ->> 'reason'), '');
    target_effective_at timestamptz := coalesce(nullif(request ->> 'effective_at', '')::timestamptz, now());
    selected_count integer;
    distinct_count integer;
    valid_count integer;
    changed_total integer := 0;
    unchanged_total integer := 0;
    target_batch_id uuid;
    target_progress_id uuid;
    current_version public.construction_unit_progress_versions%rowtype;
    next_version_no integer;
    target_status text;
    target_result text;
    target_unit record;
begin
    if acting_user is null
       or not crm_private.has_app_role(array['construction_head', 'admin', 'management']) then
        raise exception 'Only construction head, admin, or management can update construction progress';
    end if;

    if not (target_action = any (array['complete', 'reopen']::text[])) then
        raise exception 'action must be complete or reopen';
    end if;

    if target_action = 'reopen' and target_reason is null then
        raise exception 'reason is required when reopening construction progress';
    end if;

    if target_tower is null then
        raise exception 'tower is required';
    end if;

    if target_effective_at > now() + interval '5 minutes' then
        raise exception 'effective_at cannot be in the future';
    end if;

    begin
        target_milestone_id := (request ->> 'milestone_id')::uuid;
    exception when others then
        raise exception 'milestone_id must be a valid uuid';
    end;

    select mv.id
      into target_milestone_version_id
    from public.construction_milestone_versions mv
    where mv.milestone_id = target_milestone_id
      and mv.version_status = 'active'
      and mv.is_active;

    if target_milestone_version_id is null then
        raise exception 'Active construction milestone % does not exist', target_milestone_id;
    end if;

    if jsonb_typeof(coalesce(request -> 'unit_ids', 'null'::jsonb)) <> 'array' then
        raise exception 'unit_ids must be an array';
    end if;

    select count(*), count(distinct nullif(trim(value), ''))
      into selected_count, distinct_count
    from jsonb_array_elements_text(request -> 'unit_ids');

    if selected_count = 0 then
        raise exception 'At least one unit is required';
    end if;
    if selected_count > 250 then
        raise exception 'A construction batch cannot exceed 250 units';
    end if;
    if selected_count <> distinct_count then
        raise exception 'unit_ids must contain unique non-empty values';
    end if;

    select count(*)
      into valid_count
    from public.effective_units eu
    join (
        select value as unit_id
        from jsonb_array_elements_text(request -> 'unit_ids')
    ) selected on selected.unit_id = eu.unit_id
    where eu.tower = target_tower
      and (
          target_floor is null
          or (target_floor = '__missing__' and nullif(trim(eu.floor_raw), '') is null)
          or (target_floor <> '__missing__' and eu.floor_raw = target_floor)
      );

    if valid_count <> selected_count then
        raise exception 'Every selected unit must exist in the selected tower and floor';
    end if;

    insert into public.construction_progress_batches (
        milestone_id,
        milestone_version_id,
        action,
        tower_snapshot,
        floor_raw_snapshot,
        effective_at,
        note,
        reason,
        selected_count,
        submitted_by
    ) values (
        target_milestone_id,
        target_milestone_version_id,
        target_action,
        target_tower,
        case when target_floor = '__missing__' then null else target_floor end,
        target_effective_at,
        target_note,
        target_reason,
        selected_count,
        acting_user
    ) returning id into target_batch_id;

    target_status := case when target_action = 'complete' then 'completed' else 'reopened' end;

    for target_unit in
        select eu.unit_id, eu.tower, eu.floor_raw
        from public.effective_units eu
        join (
            select value as unit_id
            from jsonb_array_elements_text(request -> 'unit_ids')
        ) selected on selected.unit_id = eu.unit_id
        order by eu.unit_id
    loop
        insert into public.construction_unit_progress (milestone_id, unit_id, created_by)
        values (target_milestone_id, target_unit.unit_id, acting_user)
        on conflict (milestone_id, unit_id) do nothing;

        select p.id
          into target_progress_id
        from public.construction_unit_progress p
        where p.milestone_id = target_milestone_id
          and p.unit_id = target_unit.unit_id
        for update;

        select v.*
          into current_version
        from public.construction_unit_progress_versions v
        where v.progress_id = target_progress_id
          and v.version_status = 'active'
        for update;

        if current_version.id is not null and current_version.progress_status = target_status then
            target_result := case when target_status = 'completed' then 'already_complete' else 'already_reopened' end;
            unchanged_total := unchanged_total + 1;
        elsif current_version.id is null and target_status = 'reopened' then
            target_result := 'already_reopened';
            unchanged_total := unchanged_total + 1;
        else
            if current_version.id is not null then
                update public.construction_unit_progress_versions
                set version_status = 'superseded', superseded_at = now()
                where id = current_version.id;
            end if;

            select coalesce(max(v.version_no), 0) + 1
              into next_version_no
            from public.construction_unit_progress_versions v
            where v.progress_id = target_progress_id;

            insert into public.construction_unit_progress_versions (
                progress_id,
                batch_id,
                milestone_version_id,
                version_no,
                progress_status,
                effective_at,
                progress_note,
                correction_reason,
                created_by
            ) values (
                target_progress_id,
                target_batch_id,
                target_milestone_version_id,
                next_version_no,
                target_status,
                target_effective_at,
                target_note,
                case when target_status = 'reopened' then target_reason else null end,
                acting_user
            );

            target_result := 'changed';
            changed_total := changed_total + 1;
        end if;

        insert into public.construction_progress_batch_units (
            batch_id,
            unit_id,
            tower_snapshot,
            floor_raw_snapshot,
            result,
            result_note
        ) values (
            target_batch_id,
            target_unit.unit_id,
            target_unit.tower,
            target_unit.floor_raw,
            target_result,
            case when target_result = 'changed' then null else 'No state change was required.' end
        );

        current_version := null;
    end loop;

    update public.construction_progress_batches
    set changed_count = changed_total,
        unchanged_count = unchanged_total
    where id = target_batch_id;

    return jsonb_build_object(
        'batch_id', target_batch_id,
        'selected_count', selected_count,
        'changed_count', changed_total,
        'unchanged_count', unchanged_total
    );
end;
$$;

create or replace function public.save_construction_milestone(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_milestone_id uuid;
    target_code text := lower(regexp_replace(trim(coalesce(request ->> 'code', '')), '[^a-zA-Z0-9]+', '_', 'g'));
    target_label text := nullif(trim(request ->> 'label'), '');
    target_description text := nullif(trim(request ->> 'description'), '');
    target_change_note text := nullif(trim(request ->> 'change_note'), '');
    current_version public.construction_milestone_versions%rowtype;
    next_version_no integer;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can configure construction milestones';
    end if;
    if target_label is null then
        raise exception 'label is required';
    end if;

    if nullif(request ->> 'milestone_id', '') is null then
        if target_code is null or target_code = '' then
            raise exception 'code is required for a new milestone';
        end if;
        insert into public.construction_milestones (code, created_by)
        values (target_code, acting_user)
        returning id into target_milestone_id;
        next_version_no := 1;
    else
        target_milestone_id := (request ->> 'milestone_id')::uuid;
        select mv.*
          into current_version
        from public.construction_milestone_versions mv
        where mv.milestone_id = target_milestone_id
          and mv.version_status = 'active'
        for update;
        if current_version.id is null then
            raise exception 'Milestone % does not have an active version', target_milestone_id;
        end if;
        update public.construction_milestone_versions
        set version_status = 'superseded', superseded_at = now()
        where id = current_version.id;
        next_version_no := current_version.version_no + 1;
    end if;

    insert into public.construction_milestone_versions (
        milestone_id,
        version_no,
        label,
        description,
        display_order,
        is_active,
        collection_relevant,
        change_note,
        created_by
    ) values (
        target_milestone_id,
        next_version_no,
        target_label,
        target_description,
        coalesce((request ->> 'display_order')::integer, 0),
        coalesce((request ->> 'is_active')::boolean, true),
        coalesce((request ->> 'collection_relevant')::boolean, false),
        target_change_note,
        acting_user
    );

    return target_milestone_id;
end;
$$;

create or replace function public.review_construction_payment_link(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_source_kind text := nullif(trim(request ->> 'payment_plan_source_kind'), '');
    target_row_id uuid := (request ->> 'payment_plan_row_id')::uuid;
    target_milestone_id uuid := (request ->> 'milestone_id')::uuid;
    target_review_status text := nullif(trim(request ->> 'review_status'), '');
    target_match_method text := coalesce(nullif(trim(request ->> 'match_method'), ''), 'manual');
    target_confidence text := coalesce(nullif(trim(request ->> 'confidence'), ''), 'manual_review');
    target_review_note text := nullif(trim(request ->> 'review_note'), '');
    target_unit_id text;
    target_link_id uuid;
    current_version public.construction_payment_plan_link_versions%rowtype;
    next_version_no integer;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can review construction payment links';
    end if;
    if not (target_source_kind = any (array['imported_excel', 'operational_booking']::text[])) then
        raise exception 'Unsupported payment plan source kind';
    end if;
    if not (target_review_status = any (array['suggested', 'approved', 'rejected']::text[])) then
        raise exception 'Unsupported review status';
    end if;
    if target_review_status = 'rejected' and target_review_note is null then
        raise exception 'review_note is required when rejecting a link';
    end if;
    if not exists (
        select 1 from public.construction_milestones m where m.id = target_milestone_id
    ) then
        raise exception 'Construction milestone does not exist';
    end if;

    if target_source_kind = 'imported_excel' then
        select p.unit_id into target_unit_id
        from public.payment_plan_milestones p
        where p.id = target_row_id;
    else
        select l.unit_id into target_unit_id
        from public.operational_payment_plan_lines l
        join public.operational_payment_plan_versions v on v.id = l.plan_version_id
        join public.operational_bookings b on b.id = v.booking_id
        where l.id = target_row_id
          and v.version_status = 'active'
          and b.workflow_status = 'active';
    end if;

    if target_unit_id is null then
        raise exception 'Active payment plan row does not exist';
    end if;

    insert into public.construction_payment_plan_links (
        unit_id,
        payment_plan_source_kind,
        payment_plan_row_id,
        created_by
    ) values (
        target_unit_id,
        target_source_kind,
        target_row_id,
        acting_user
    )
    on conflict (payment_plan_source_kind, payment_plan_row_id) do nothing;

    select l.id into target_link_id
    from public.construction_payment_plan_links l
    where l.payment_plan_source_kind = target_source_kind
      and l.payment_plan_row_id = target_row_id
    for update;

    select lv.* into current_version
    from public.construction_payment_plan_link_versions lv
    where lv.link_id = target_link_id
      and lv.version_status = 'active'
    for update;

    if current_version.id is not null then
        update public.construction_payment_plan_link_versions
        set version_status = 'superseded', superseded_at = now()
        where id = current_version.id;
        next_version_no := current_version.version_no + 1;
    else
        next_version_no := 1;
    end if;

    insert into public.construction_payment_plan_link_versions (
        link_id,
        milestone_id,
        version_no,
        review_status,
        match_method,
        confidence,
        review_note,
        created_by
    ) values (
        target_link_id,
        target_milestone_id,
        next_version_no,
        target_review_status,
        target_match_method,
        target_confidence,
        target_review_note,
        acting_user
    );

    return target_link_id;
end;
$$;

revoke all on function public.record_construction_progress(jsonb) from public, anon, authenticated;
revoke all on function public.save_construction_milestone(jsonb) from public, anon, authenticated;
revoke all on function public.review_construction_payment_link(jsonb) from public, anon, authenticated;
grant execute on function public.record_construction_progress(jsonb) to authenticated;
grant execute on function public.save_construction_milestone(jsonb) to authenticated;
grant execute on function public.review_construction_payment_link(jsonb) to authenticated;

create or replace view public.construction_progress_workspace
with (security_invoker = true)
as
with active_milestones as (
    select
        m.id as milestone_id,
        m.code as milestone_code,
        mv.id as milestone_version_id,
        mv.label as milestone_label,
        mv.display_order,
        mv.collection_relevant
    from public.construction_milestones m
    join public.construction_milestone_versions mv on mv.milestone_id = m.id
    where mv.version_status = 'active'
      and mv.is_active
),
current_progress as (
    select
        p.id as progress_id,
        p.milestone_id,
        p.unit_id,
        v.id as progress_version_id,
        v.version_no as progress_version_no,
        v.progress_status,
        v.effective_at,
        v.progress_note,
        v.correction_reason,
        v.created_by as actor_user_id,
        v.batch_id
    from public.construction_unit_progress p
    join public.construction_unit_progress_versions v on v.progress_id = p.id
    where v.version_status = 'active'
),
link_counts as (
    select
        l.unit_id,
        lv.milestone_id,
        count(*) filter (where lv.review_status = 'approved')::integer as approved_count,
        count(*) filter (where lv.review_status = 'suggested')::integer as suggested_count
    from public.construction_payment_plan_links l
    join public.construction_payment_plan_link_versions lv on lv.link_id = l.id
    where lv.version_status = 'active'
    group by l.unit_id, lv.milestone_id
)
select
    am.milestone_id,
    am.milestone_version_id,
    am.milestone_code,
    am.milestone_label,
    am.display_order,
    am.collection_relevant,
    u.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw as unit_status_raw,
    cp.progress_id,
    cp.progress_version_id,
    cp.progress_version_no,
    coalesce(cp.progress_status, 'not_started')::text as progress_status,
    cp.effective_at,
    cp.progress_note,
    cp.correction_reason,
    cp.actor_user_id,
    crm_private.construction_actor_display_name(cp.actor_user_id) as actor_display_name,
    cp.batch_id,
    case
        when coalesce(lc.approved_count, 0) > 0 then 'approved'
        when coalesce(lc.suggested_count, 0) > 0 then 'suggested'
        else 'no_link'
    end::text as payment_link_status,
    coalesce(lc.approved_count, 0)::integer as approved_payment_link_count,
    coalesce(lc.suggested_count, 0)::integer as suggested_payment_link_count,
    case
        when cp.progress_status = 'completed'
         and am.collection_relevant
        then coalesce(lc.approved_count, 0)
        else 0
    end::integer as collection_trigger_count
from active_milestones am
cross join public.effective_units u
left join current_progress cp
    on cp.milestone_id = am.milestone_id
   and cp.unit_id = u.unit_id
left join link_counts lc
    on lc.milestone_id = am.milestone_id
   and lc.unit_id = u.unit_id
where crm_private.can_view_construction();

create or replace view public.construction_progress_history
with (security_invoker = true)
as
select
    p.unit_id,
    p.milestone_id,
    m.code as milestone_code,
    mv.label as milestone_label,
    v.id as progress_version_id,
    v.version_no,
    v.version_status,
    v.progress_status,
    v.effective_at,
    v.progress_note,
    v.correction_reason,
    v.created_by as actor_user_id,
    crm_private.construction_actor_display_name(v.created_by) as actor_display_name,
    v.batch_id,
    b.action as batch_action,
    b.tower_snapshot,
    b.floor_raw_snapshot,
    b.created_at as recorded_at,
    v.superseded_at
from public.construction_unit_progress p
join public.construction_milestones m on m.id = p.milestone_id
join public.construction_unit_progress_versions v on v.progress_id = p.id
join public.construction_milestone_versions mv on mv.id = v.milestone_version_id
join public.construction_progress_batches b on b.id = v.batch_id
where crm_private.can_view_construction();

create or replace view public.construction_progress_summary
with (security_invoker = true)
as
select
    milestone_id,
    milestone_code,
    milestone_label,
    display_order,
    collection_relevant,
    tower,
    floor_raw,
    count(*)::integer as eligible_unit_count,
    count(*) filter (where progress_status = 'completed')::integer as completed_unit_count,
    count(*) filter (where progress_status = 'reopened')::integer as reopened_unit_count,
    count(*) filter (where progress_status <> 'completed')::integer as remaining_unit_count,
    round(
        100.0 * count(*) filter (where progress_status = 'completed') / nullif(count(*), 0),
        2
    )::numeric(6, 2) as completion_percent,
    sum(collection_trigger_count)::integer as collection_trigger_count
from public.construction_progress_workspace
where crm_private.can_view_construction()
group by
    milestone_id,
    milestone_code,
    milestone_label,
    display_order,
    collection_relevant,
    tower,
    floor_raw;

create or replace view public.construction_collection_trigger_candidates
with (security_invoker = true)
as
select
    md5(concat_ws(':', l.id::text, pv.id::text)) as trigger_key,
    l.unit_id,
    u.tower,
    u.floor_raw,
    lv.milestone_id,
    m.code as milestone_code,
    mv.label as milestone_label,
    l.payment_plan_source_kind,
    l.payment_plan_row_id,
    pp.milestone_raw as payment_plan_milestone_raw,
    pp.due_percent,
    pp.due_amount,
    pv.id as construction_progress_version_id,
    pv.effective_at as construction_completed_at,
    pv.created_at as became_eligible_at
from public.construction_payment_plan_links l
join public.construction_payment_plan_link_versions lv
    on lv.link_id = l.id
   and lv.version_status = 'active'
   and lv.review_status = 'approved'
join public.construction_milestones m on m.id = lv.milestone_id
join public.construction_milestone_versions mv
    on mv.milestone_id = m.id
   and mv.version_status = 'active'
   and mv.is_active
   and mv.collection_relevant
join public.construction_unit_progress p
    on p.milestone_id = lv.milestone_id
   and p.unit_id = l.unit_id
join public.construction_unit_progress_versions pv
    on pv.progress_id = p.id
   and pv.version_status = 'active'
   and pv.progress_status = 'completed'
join public.effective_payment_plan_rows pp
    on pp.id = l.payment_plan_row_id
   and pp.unit_id = l.unit_id
   and pp.source_kind = l.payment_plan_source_kind
join public.effective_units u on u.unit_id = l.unit_id
where crm_private.can_view_construction();

create or replace view public.construction_payment_plan_mapping_review
with (security_invoker = true)
as
select
    pp.id as payment_plan_row_id,
    pp.source_kind as payment_plan_source_kind,
    pp.unit_id,
    u.tower,
    u.floor_raw,
    pp.sequence_no,
    pp.milestone_raw,
    pp.milestone_bucket,
    pp.due_percent,
    pp.due_amount,
    pp.source_file,
    pp.source_sheet,
    pp.source_row,
    l.id as link_id,
    lv.id as link_version_id,
    lv.milestone_id,
    m.code as milestone_code,
    mv.label as milestone_label,
    coalesce(lv.review_status, 'unreviewed')::text as review_status,
    lv.match_method,
    lv.confidence,
    lv.review_note,
    lv.created_at as reviewed_at,
    lv.created_by as reviewed_by
from public.effective_payment_plan_rows pp
join public.effective_units u on u.unit_id = pp.unit_id
left join public.construction_payment_plan_links l
    on l.payment_plan_row_id = pp.id
   and l.payment_plan_source_kind = pp.source_kind
left join public.construction_payment_plan_link_versions lv
    on lv.link_id = l.id
   and lv.version_status = 'active'
left join public.construction_milestones m on m.id = lv.milestone_id
left join public.construction_milestone_versions mv
    on mv.milestone_id = m.id
   and mv.version_status = 'active'
where crm_private.has_app_role(array['admin', 'management']);

create or replace view public.construction_milestone_catalog
with (security_invoker = true)
as
select
    m.id as milestone_id,
    m.code as milestone_code,
    mv.id as milestone_version_id,
    mv.version_no,
    mv.label as milestone_label,
    mv.description as milestone_description,
    mv.display_order,
    mv.is_active,
    mv.collection_relevant,
    mv.change_note,
    mv.created_at,
    mv.created_by
from public.construction_milestones m
join public.construction_milestone_versions mv
    on mv.milestone_id = m.id
   and mv.version_status = 'active'
where crm_private.has_app_role(array['admin', 'management']);

revoke all on table public.construction_progress_workspace from public, anon, authenticated;
revoke all on table public.construction_progress_history from public, anon, authenticated;
revoke all on table public.construction_progress_summary from public, anon, authenticated;
revoke all on table public.construction_collection_trigger_candidates from public, anon, authenticated;
revoke all on table public.construction_payment_plan_mapping_review from public, anon, authenticated;
revoke all on table public.construction_milestone_catalog from public, anon, authenticated;
grant select on public.construction_progress_workspace to authenticated;
grant select on public.construction_progress_history to authenticated;
grant select on public.construction_progress_summary to authenticated;
grant select on public.construction_collection_trigger_candidates to authenticated;
grant select on public.construction_payment_plan_mapping_review to authenticated;
grant select on public.construction_milestone_catalog to authenticated;

comment on table public.construction_progress_batches is
    'Immutable bulk construction progress submission envelope with tower/floor selection snapshots.';
comment on table public.construction_unit_progress_versions is
    'Append-only construction completion and reopening history; one active version per milestone/unit.';
comment on table public.construction_payment_plan_link_versions is
    'Versioned review decisions connecting canonical construction milestones to untouched payment-plan source rows.';
comment on view public.construction_collection_trigger_candidates is
    'Derived collection eligibility evidence only; does not create collection work, demands, receipts, or ledger postings.';
