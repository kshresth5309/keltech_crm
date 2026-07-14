-- Collection assigned-work permissions.
-- Keeps progress/owner/priority changes with CRM/management while allowing assigned legal/accounts users to work conversations and follow-ups.

create or replace function crm_private.can_update_collection_progress(target_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select crm_private.has_app_role(array['admin', 'management', 'crm_staff'])
$$;

revoke all on function crm_private.can_update_collection_progress(uuid) from public, anon, authenticated;
grant execute on function crm_private.can_update_collection_progress(uuid) to authenticated;

create or replace function crm_private.can_create_collection_timeline_entry(target_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        crm_private.has_app_role(array['admin', 'management', 'crm_staff'])
        or (
            crm_private.has_app_role(array['accounts', 'legal'])
            and crm_private.can_access_collection_case(
                target_case_id,
                (
                    select v.owner_user_id
                    from public.collection_case_versions v
                    where v.case_id = target_case_id
                      and v.version_status = 'active'
                    limit 1
                )
            )
        )
$$;

revoke all on function crm_private.can_create_collection_timeline_entry(uuid) from public, anon, authenticated;
grant execute on function crm_private.can_create_collection_timeline_entry(uuid) to authenticated;

create or replace function crm_private.can_manage_collection_follow_up(target_follow_up_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        crm_private.has_app_role(array['admin', 'management', 'crm_staff'])
        or (
            crm_private.has_app_role(array['accounts', 'legal'])
            and exists (
                select 1
                from public.collection_follow_up_entries f
                where f.id = target_follow_up_id
                  and f.workflow_status = 'active'
                  and f.assigned_to = (select auth.uid())
            )
        )
$$;

revoke all on function crm_private.can_manage_collection_follow_up(uuid) from public, anon, authenticated;
grant execute on function crm_private.can_manage_collection_follow_up(uuid) to authenticated;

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

    if not crm_private.can_update_collection_progress(null::uuid) then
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

    select c.id
      into target_case_id
    from public.collection_cases c
    where c.unit_id = target_unit_id;

    if crm_private.can_update_collection_progress(target_case_id) then
        target_case_id := crm_private.ensure_collection_case(target_unit_id, acting_user);
    elsif target_case_id is null or not crm_private.can_create_collection_timeline_entry(target_case_id) then
        raise exception 'Only assigned collection users can create collection conversations';
    end if;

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

    if not crm_private.can_create_collection_timeline_entry(source_row.case_id) then
        raise exception 'Only assigned collection users can edit collection conversations';
    end if;

    if not crm_private.has_app_role(array['admin', 'management'])
       and source_row.created_by <> acting_user then
        raise exception 'CRM staff and assigned users can edit only their own collection conversations';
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
    source_row public.collection_interaction_entries%rowtype;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    target_interaction_id := nullif(request ->> 'interaction_id', '')::uuid;
    note := nullif(trim(request ->> 'cancellation_note'), '');

    if target_interaction_id is null then
        raise exception 'interaction_id is required';
    end if;

    if note is null then
        raise exception 'cancellation_note is required';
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

    if not crm_private.can_create_collection_timeline_entry(source_row.case_id) then
        raise exception 'Only assigned collection users can cancel collection conversations';
    end if;

    if not crm_private.has_app_role(array['admin', 'management'])
       and source_row.created_by <> acting_user then
        raise exception 'CRM staff and assigned users can cancel only their own collection conversations';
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

    target_unit_id := nullif(trim(request ->> 'unit_id'), '');
    requested_assignee := nullif(trim(request ->> 'assigned_to'), '')::uuid;

    if target_unit_id is null then
        raise exception 'unit_id is required';
    end if;

    if nullif(request ->> 'due_at', '') is null then
        raise exception 'due_at is required';
    end if;

    select c.id
      into target_case_id
    from public.collection_cases c
    where c.unit_id = target_unit_id;

    if crm_private.can_update_collection_progress(target_case_id) then
        target_case_id := crm_private.ensure_collection_case(target_unit_id, acting_user);
    elsif target_case_id is null or not crm_private.can_create_collection_timeline_entry(target_case_id) then
        raise exception 'Only assigned collection users can create collection follow-ups';
    end if;

    if requested_assignee is not null
       and requested_assignee <> acting_user
       and not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only management can assign follow-ups to other users';
    end if;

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

    if not crm_private.can_manage_collection_follow_up(target_follow_up_id) then
        raise exception 'Only assigned collection users can edit collection follow-ups';
    end if;

    if requested_assignee is not null
       and requested_assignee <> acting_user
       and not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only management can assign follow-ups to other users';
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

    if not crm_private.can_manage_collection_follow_up(target_follow_up_id) then
        raise exception 'Only assigned collection users can complete collection follow-ups';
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

    if not crm_private.can_manage_collection_follow_up(target_follow_up_id) then
        raise exception 'Only assigned collection users can cancel collection follow-ups';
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

comment on function crm_private.can_update_collection_progress(uuid) is
    'Allows collection progress, owner, priority, and promise updates only for admin, management, and CRM staff.';
comment on function crm_private.can_create_collection_timeline_entry(uuid) is
    'Allows conversations and follow-up scheduling for collection managers or accounts/legal users assigned to an existing case.';
comment on function crm_private.can_manage_collection_follow_up(uuid) is
    'Allows follow-up edit/complete/cancel for collection managers or accounts/legal users assigned to that follow-up.';
