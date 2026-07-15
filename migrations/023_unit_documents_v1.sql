-- Documents Page v1: per-unit Google Drive links with version history and deletion approval.
-- Imported evidence and file contents remain untouched.

create table if not exists public.unit_documents (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id),
    created_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now()
);

create index if not exists unit_documents_unit_idx on public.unit_documents(unit_id);
create index if not exists unit_documents_created_by_idx on public.unit_documents(created_by);

create table if not exists public.unit_document_versions (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references public.unit_documents(id),
    version_no integer not null check (version_no > 0),
    version_status text not null default 'active' check (version_status in ('active', 'superseded')),
    title text not null check (char_length(title) between 1 and 160),
    category text not null check (category in (
        'bba', 'allotment', 'kyc', 'demand_letter', 'receipt',
        'registry', 'loan', 'possession', 'legal', 'misc'
    )),
    document_url text not null check (char_length(document_url) between 1 and 2048),
    document_status text not null default 'active' check (document_status in ('active', 'needs_update', 'archived')),
    notes text check (notes is null or char_length(notes) <= 1000),
    created_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (document_id, version_no)
);

create unique index if not exists unit_document_versions_one_active_idx
    on public.unit_document_versions(document_id) where version_status = 'active';
create index if not exists unit_document_versions_document_idx on public.unit_document_versions(document_id);
create index if not exists unit_document_versions_current_filter_idx
    on public.unit_document_versions(category, document_status, created_at desc) where version_status = 'active';
create index if not exists unit_document_versions_created_by_idx on public.unit_document_versions(created_by);

create table if not exists public.unit_document_deletion_requests (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references public.unit_documents(id),
    request_status text not null default 'pending' check (request_status in ('pending', 'approved', 'rejected')),
    requested_by uuid not null references public.app_profiles(user_id),
    requested_at timestamptz not null default now(),
    reviewed_by uuid references public.app_profiles(user_id),
    reviewed_at timestamptz,
    review_note text check (review_note is null or char_length(review_note) <= 1000),
    check (
        (request_status = 'pending' and reviewed_by is null and reviewed_at is null)
        or (request_status in ('approved', 'rejected') and reviewed_by is not null and reviewed_at is not null)
    )
);

create unique index if not exists unit_document_deletion_one_pending_idx
    on public.unit_document_deletion_requests(document_id) where request_status = 'pending';
create index if not exists unit_document_deletion_document_idx on public.unit_document_deletion_requests(document_id, requested_at desc);
create index if not exists unit_document_deletion_requested_by_idx on public.unit_document_deletion_requests(requested_by);
create index if not exists unit_document_deletion_reviewed_by_idx on public.unit_document_deletion_requests(reviewed_by);

alter table public.unit_documents enable row level security;
alter table public.unit_document_versions enable row level security;
alter table public.unit_document_deletion_requests enable row level security;

create or replace function crm_private.can_contribute_documents()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts', 'legal'])
$$;

create or replace function crm_private.can_view_documents()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts', 'legal', 'construction_head'])
$$;

create or replace function crm_private.can_view_unit_document(target_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select crm_private.can_contribute_documents()
        or (
            crm_private.has_app_role(array['construction_head'])
            and exists (
                select 1
                from public.unit_document_versions v
                where v.document_id = target_document_id
                  and v.version_status = 'active'
                  and v.category = 'possession'
                  and v.document_status <> 'archived'
            )
        )
$$;

create or replace function crm_private.document_actor_display_name(target_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(nullif(p.display_name, ''), p.email)
    from public.app_profiles p
    where p.user_id = target_user_id
      and crm_private.can_view_documents()
    limit 1
$$;

revoke all on function crm_private.can_contribute_documents() from public, anon, authenticated;
revoke all on function crm_private.can_view_documents() from public, anon, authenticated;
revoke all on function crm_private.can_view_unit_document(uuid) from public, anon, authenticated;
revoke all on function crm_private.document_actor_display_name(uuid) from public, anon, authenticated;
grant execute on function crm_private.can_contribute_documents() to authenticated;
grant execute on function crm_private.can_view_documents() to authenticated;
grant execute on function crm_private.can_view_unit_document(uuid) to authenticated;
grant execute on function crm_private.document_actor_display_name(uuid) to authenticated;

drop policy if exists "unit_documents_select_roles" on public.unit_documents;
create policy "unit_documents_select_roles" on public.unit_documents for select to authenticated
    using ((select crm_private.can_view_unit_document(id)));

drop policy if exists "unit_document_versions_select_roles" on public.unit_document_versions;
create policy "unit_document_versions_select_roles" on public.unit_document_versions for select to authenticated
    using (
        (select crm_private.can_contribute_documents())
        or (
            (select crm_private.has_app_role(array['construction_head']))
            and version_status = 'active'
            and category = 'possession'
            and document_status <> 'archived'
        )
    );

drop policy if exists "unit_document_deletion_requests_select_contributors" on public.unit_document_deletion_requests;
create policy "unit_document_deletion_requests_select_contributors"
    on public.unit_document_deletion_requests for select to authenticated
    using ((select crm_private.can_contribute_documents()));

revoke all on table public.unit_documents from public, anon, authenticated;
revoke all on table public.unit_document_versions from public, anon, authenticated;
revoke all on table public.unit_document_deletion_requests from public, anon, authenticated;
grant select on table public.unit_documents to authenticated;
grant select on table public.unit_document_versions to authenticated;
grant select on table public.unit_document_deletion_requests to authenticated;

create or replace function crm_private.log_unit_document_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    row_data jsonb := coalesce(case when tg_op <> 'DELETE' then to_jsonb(new) end, to_jsonb(old));
    old_data jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
    new_data jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
    target_document_id uuid;
    target_unit_id text;
    target_actor uuid;
begin
    target_document_id := case
        when tg_table_name = 'unit_documents' then (row_data ->> 'id')::uuid
        else (row_data ->> 'document_id')::uuid
    end;

    select d.unit_id into target_unit_id
    from public.unit_documents d where d.id = target_document_id;

    target_actor := coalesce(
        nullif(row_data ->> 'reviewed_by', '')::uuid,
        nullif(row_data ->> 'requested_by', '')::uuid,
        nullif(row_data ->> 'created_by', '')::uuid,
        auth.uid()
    );

    insert into public.crm_change_log (
        entity_type, entity_unit_id, entity_row_id, action, field_name,
        old_value, new_value, actor_user_id, source_table
    ) values (
        tg_table_name, target_unit_id, (row_data ->> 'id')::uuid, lower(tg_op), 'record',
        old_data, new_data, target_actor, tg_table_schema || '.' || tg_table_name
    );
    return coalesce(new, old);
end;
$$;

revoke all on function crm_private.log_unit_document_change() from public, anon, authenticated;

drop trigger if exists audit_unit_documents on public.unit_documents;
create trigger audit_unit_documents after insert or update or delete on public.unit_documents
    for each row execute function crm_private.log_unit_document_change();
drop trigger if exists audit_unit_document_versions on public.unit_document_versions;
create trigger audit_unit_document_versions after insert or update or delete on public.unit_document_versions
    for each row execute function crm_private.log_unit_document_change();
drop trigger if exists audit_unit_document_deletion_requests on public.unit_document_deletion_requests;
create trigger audit_unit_document_deletion_requests after insert or update or delete on public.unit_document_deletion_requests
    for each row execute function crm_private.log_unit_document_change();

create or replace function public.save_unit_document(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_action text := nullif(trim(request ->> 'action'), '');
    target_document_id uuid;
    target_request_id uuid;
    target_unit_id text := nullif(trim(request ->> 'unit_id'), '');
    target_title text := nullif(trim(request ->> 'title'), '');
    target_category text := nullif(trim(request ->> 'category'), '');
    target_url text := nullif(trim(request ->> 'document_url'), '');
    target_status text := coalesce(nullif(trim(request ->> 'document_status'), ''), 'active');
    target_notes text := nullif(trim(request ->> 'notes'), '');
    target_decision text := nullif(trim(request ->> 'decision'), '');
    target_review_note text := nullif(trim(request ->> 'review_note'), '');
    current_version public.unit_document_versions%rowtype;
    deletion_request public.unit_document_deletion_requests%rowtype;
    next_version integer;
begin
    if acting_user is null or not crm_private.can_contribute_documents() then
        raise exception 'Only admin, management, CRM staff, Accounts, or Legal can manage documents';
    end if;

    if target_action not in ('create', 'update', 'request_delete', 'review_delete') then
        raise exception 'Unsupported document action';
    end if;

    if target_action in ('create', 'update') then
        if target_title is null or char_length(target_title) > 160 then raise exception 'Title is required and must be 160 characters or fewer'; end if;
        if target_category not in ('bba', 'allotment', 'kyc', 'demand_letter', 'receipt', 'registry', 'loan', 'possession', 'legal', 'misc') then raise exception 'Invalid document category'; end if;
        if target_status not in ('active', 'needs_update') then raise exception 'Document status must be active or needs_update'; end if;
        if target_url is null or char_length(target_url) > 2048 or target_url !~* '^https://(drive\.google\.com|docs\.google\.com)(/|$)' then raise exception 'A valid HTTPS Google Drive or Docs URL is required'; end if;
        if target_notes is not null and char_length(target_notes) > 1000 then raise exception 'Notes must be 1000 characters or fewer'; end if;
    end if;

    if target_action = 'create' then
        if target_unit_id is null or not exists (select 1 from public.effective_units u where u.unit_id = target_unit_id) then
            raise exception 'A valid unit is required';
        end if;
        insert into public.unit_documents(unit_id, created_by)
        values (target_unit_id, acting_user) returning id into target_document_id;
        insert into public.unit_document_versions(
            document_id, version_no, title, category, document_url, document_status, notes, created_by
        ) values (
            target_document_id, 1, target_title, target_category, target_url, target_status, target_notes, acting_user
        );
        return jsonb_build_object('result', 'created', 'document_id', target_document_id, 'version_no', 1);
    end if;

    begin target_document_id := (request ->> 'document_id')::uuid;
    exception when others then raise exception 'document_id must be a valid uuid'; end;

    select v.* into current_version
    from public.unit_document_versions v
    where v.document_id = target_document_id and v.version_status = 'active'
    for update;
    if current_version.id is null then raise exception 'Document does not exist'; end if;

    if target_action = 'update' then
        if current_version.document_status = 'archived' then raise exception 'Archived documents cannot be edited'; end if;
        if current_version.title = target_title
           and current_version.category = target_category
           and current_version.document_url = target_url
           and current_version.document_status = target_status
           and current_version.notes is not distinct from target_notes then
            return jsonb_build_object('result', 'unchanged', 'document_id', target_document_id, 'version_no', current_version.version_no);
        end if;
        next_version := current_version.version_no + 1;
        update public.unit_document_versions set version_status = 'superseded', superseded_at = now()
        where id = current_version.id;
        insert into public.unit_document_versions(
            document_id, version_no, title, category, document_url, document_status, notes, created_by
        ) values (
            target_document_id, next_version, target_title, target_category, target_url, target_status, target_notes, acting_user
        );
        return jsonb_build_object('result', 'updated', 'document_id', target_document_id, 'version_no', next_version);
    end if;

    if target_action = 'request_delete' then
        if current_version.document_status = 'archived' then raise exception 'Archived documents cannot be deleted again'; end if;
        if exists (select 1 from public.unit_document_deletion_requests r where r.document_id = target_document_id and r.request_status = 'pending') then
            raise exception 'A deletion request is already pending';
        end if;
        insert into public.unit_document_deletion_requests(document_id, requested_by)
        values (target_document_id, acting_user) returning id into target_request_id;
        return jsonb_build_object('result', 'deletion_requested', 'document_id', target_document_id, 'request_id', target_request_id);
    end if;

    if not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can review document deletion requests';
    end if;
    if target_decision not in ('approve', 'reject') then raise exception 'decision must be approve or reject'; end if;
    begin target_request_id := (request ->> 'request_id')::uuid;
    exception when others then raise exception 'request_id must be a valid uuid'; end;
    select r.* into deletion_request
    from public.unit_document_deletion_requests r
    where r.id = target_request_id and r.document_id = target_document_id
    for update;
    if deletion_request.id is null or deletion_request.request_status <> 'pending' then
        raise exception 'Pending deletion request does not exist';
    end if;

    if target_decision = 'approve' then
        if current_version.document_status <> 'archived' then
            next_version := current_version.version_no + 1;
            update public.unit_document_versions set version_status = 'superseded', superseded_at = now()
            where id = current_version.id;
            insert into public.unit_document_versions(
                document_id, version_no, title, category, document_url, document_status, notes, created_by
            ) values (
                target_document_id, next_version, current_version.title, current_version.category,
                current_version.document_url, 'archived', current_version.notes, acting_user
            );
        end if;
        update public.unit_document_deletion_requests
        set request_status = 'approved', reviewed_by = acting_user, reviewed_at = now(), review_note = target_review_note
        where id = target_request_id;
        return jsonb_build_object('result', 'deletion_approved', 'document_id', target_document_id, 'request_id', target_request_id);
    end if;

    update public.unit_document_deletion_requests
    set request_status = 'rejected', reviewed_by = acting_user, reviewed_at = now(), review_note = target_review_note
    where id = target_request_id;
    return jsonb_build_object('result', 'deletion_rejected', 'document_id', target_document_id, 'request_id', target_request_id);
end;
$$;

revoke all on function public.save_unit_document(jsonb) from public, anon, authenticated;
grant execute on function public.save_unit_document(jsonb) to authenticated;

create or replace view public.unit_document_workspace
with (security_invoker = true)
as
select
    d.id as document_id,
    d.unit_id,
    u.tower,
    u.floor_raw,
    v.id as version_id,
    v.version_no,
    v.title,
    v.category,
    v.document_url,
    v.document_status,
    v.notes,
    d.created_by as added_by,
    crm_private.document_actor_display_name(d.created_by) as added_by_name,
    d.created_at as added_at,
    v.created_by as updated_by,
    crm_private.document_actor_display_name(v.created_by) as updated_by_name,
    v.created_at as updated_at,
    deletion.id as deletion_request_id,
    deletion.request_status as deletion_request_status,
    deletion.requested_by as deletion_requested_by,
    crm_private.document_actor_display_name(deletion.requested_by) as deletion_requested_by_name,
    deletion.requested_at as deletion_requested_at
from public.unit_documents d
join public.unit_document_versions v on v.document_id = d.id and v.version_status = 'active'
join public.effective_units u on u.unit_id = d.unit_id
left join lateral (
    select r.* from public.unit_document_deletion_requests r
    where r.document_id = d.id
    order by r.requested_at desc limit 1
) deletion on crm_private.can_contribute_documents();

create or replace view public.unit_document_history
with (security_invoker = true)
as
select
    d.id as document_id,
    d.unit_id,
    v.id as version_id,
    v.version_no,
    v.version_status,
    v.title,
    v.category,
    v.document_url,
    v.document_status,
    v.notes,
    v.created_by,
    crm_private.document_actor_display_name(v.created_by) as created_by_name,
    v.created_at,
    v.superseded_at
from public.unit_documents d
join public.unit_document_versions v on v.document_id = d.id
where crm_private.can_contribute_documents();

create or replace view public.unit_document_deletion_queue
with (security_invoker = true)
as
select
    r.id as request_id,
    r.document_id,
    d.unit_id,
    u.tower,
    v.title,
    v.category,
    v.document_status,
    r.request_status,
    r.requested_by,
    crm_private.document_actor_display_name(r.requested_by) as requested_by_name,
    r.requested_at,
    r.reviewed_by,
    crm_private.document_actor_display_name(r.reviewed_by) as reviewed_by_name,
    r.reviewed_at,
    r.review_note
from public.unit_document_deletion_requests r
join public.unit_documents d on d.id = r.document_id
join public.unit_document_versions v on v.document_id = d.id and v.version_status = 'active'
join public.effective_units u on u.unit_id = d.unit_id
where crm_private.has_app_role(array['admin', 'management']);

revoke all on table public.unit_document_workspace from public, anon, authenticated;
revoke all on table public.unit_document_history from public, anon, authenticated;
revoke all on table public.unit_document_deletion_queue from public, anon, authenticated;
grant select on public.unit_document_workspace to authenticated;
grant select on public.unit_document_history to authenticated;
grant select on public.unit_document_deletion_queue to authenticated;

comment on table public.unit_documents is 'Stable per-unit operational document-link identities; no file content is stored.';
comment on table public.unit_document_versions is 'Append-only Google Drive link metadata and status history.';
comment on table public.unit_document_deletion_requests is 'Document deletion approval workflow; approval archives links without hard deletion.';
