-- Admin and permissions module.
-- Browser access is limited to read-only admin views and guarded RPCs. Auth user
-- invitations are performed separately by the admin-invite-user Edge Function.

create table public.app_role_capabilities (
    role text not null,
    module_key text not null,
    module_label text not null,
    can_view boolean not null default false,
    can_edit boolean not null default false,
    can_approve boolean not null default false,
    display_order integer not null,
    primary key (role, module_key),
    constraint app_role_capabilities_role_check
        check (role in ('admin', 'management', 'crm_staff', 'accounts', 'legal', 'construction_head')),
    constraint app_role_capabilities_module_key_check
        check (module_key ~ '^[a-z][a-z0-9_]*$')
);

create table public.admin_access_change_log (
    id uuid primary key default gen_random_uuid(),
    target_user_id uuid not null references auth.users(id) on delete restrict,
    actor_user_id uuid not null references auth.users(id) on delete restrict,
    action text not null check (action in ('invite', 'profile_update', 'role_change', 'activate', 'deactivate')),
    reason text not null check (length(trim(reason)) >= 10),
    old_role text,
    new_role text,
    old_is_active boolean,
    new_is_active boolean,
    old_display_name text,
    new_display_name text,
    created_at timestamptz not null default now(),
    constraint admin_access_change_log_old_role_check
        check (old_role is null or old_role in ('admin', 'management', 'crm_staff', 'accounts', 'legal', 'construction_head')),
    constraint admin_access_change_log_new_role_check
        check (new_role is null or new_role in ('admin', 'management', 'crm_staff', 'accounts', 'legal', 'construction_head'))
);

create index admin_access_change_log_target_created_idx
    on public.admin_access_change_log (target_user_id, created_at desc);
create index admin_access_change_log_actor_created_idx
    on public.admin_access_change_log (actor_user_id, created_at desc);

insert into public.app_role_capabilities
    (role, module_key, module_label, can_view, can_edit, can_approve, display_order)
values
    ('admin', 'dashboard', 'Dashboard', true, true, true, 10),
    ('admin', 'units', 'Units', true, true, true, 20),
    ('admin', 'ledger', 'Ledger', true, true, true, 30),
    ('admin', 'bookings', 'Bookings', true, true, true, 40),
    ('admin', 'receipts', 'Receipts', true, true, true, 50),
    ('admin', 'collections', 'Collections', true, true, true, 60),
    ('admin', 'construction', 'Construction', true, true, true, 70),
    ('admin', 'notifications', 'Notifications', true, true, true, 80),
    ('admin', 'documents', 'Documents', true, true, true, 90),
    ('admin', 'document_generator', 'Document Generator', true, true, true, 100),
    ('admin', 'admin', 'Users & Roles', true, true, true, 110),
    ('management', 'dashboard', 'Dashboard', true, true, true, 10),
    ('management', 'units', 'Units', true, true, true, 20),
    ('management', 'ledger', 'Ledger', true, true, true, 30),
    ('management', 'bookings', 'Bookings', true, true, true, 40),
    ('management', 'receipts', 'Receipts', true, true, true, 50),
    ('management', 'collections', 'Collections', true, true, true, 60),
    ('management', 'construction', 'Construction', true, true, true, 70),
    ('management', 'notifications', 'Notifications', true, true, false, 80),
    ('management', 'documents', 'Documents', true, true, true, 90),
    ('management', 'document_generator', 'Document Generator', true, true, true, 100),
    ('management', 'admin', 'Users & Roles', false, false, false, 110),
    ('crm_staff', 'dashboard', 'Dashboard', false, false, false, 10),
    ('crm_staff', 'units', 'Units', true, true, false, 20),
    ('crm_staff', 'ledger', 'Ledger', true, false, false, 30),
    ('crm_staff', 'bookings', 'Bookings', true, false, false, 40),
    ('crm_staff', 'receipts', 'Receipts', true, false, false, 50),
    ('crm_staff', 'collections', 'Collections', true, true, false, 60),
    ('crm_staff', 'construction', 'Construction', true, false, false, 70),
    ('crm_staff', 'notifications', 'Notifications', true, true, false, 80),
    ('crm_staff', 'documents', 'Documents', true, true, false, 90),
    ('crm_staff', 'document_generator', 'Document Generator', true, true, false, 100),
    ('crm_staff', 'admin', 'Users & Roles', false, false, false, 110),
    ('accounts', 'dashboard', 'Dashboard', false, false, false, 10),
    ('accounts', 'units', 'Units', true, true, false, 20),
    ('accounts', 'ledger', 'Ledger', true, true, false, 30),
    ('accounts', 'bookings', 'Bookings', true, false, false, 40),
    ('accounts', 'receipts', 'Receipts', true, true, true, 50),
    ('accounts', 'collections', 'Collections', true, true, false, 60),
    ('accounts', 'construction', 'Construction', false, false, false, 70),
    ('accounts', 'notifications', 'Notifications', true, true, false, 80),
    ('accounts', 'documents', 'Documents', true, true, false, 90),
    ('accounts', 'document_generator', 'Document Generator', true, false, false, 100),
    ('accounts', 'admin', 'Users & Roles', false, false, false, 110),
    ('legal', 'dashboard', 'Dashboard', false, false, false, 10),
    ('legal', 'units', 'Units', true, false, false, 20),
    ('legal', 'ledger', 'Ledger', true, false, false, 30),
    ('legal', 'bookings', 'Bookings', true, false, false, 40),
    ('legal', 'receipts', 'Receipts', true, false, false, 50),
    ('legal', 'collections', 'Collections', true, true, false, 60),
    ('legal', 'construction', 'Construction', false, false, false, 70),
    ('legal', 'notifications', 'Notifications', true, true, false, 80),
    ('legal', 'documents', 'Documents', true, true, false, 90),
    ('legal', 'document_generator', 'Document Generator', false, false, false, 100),
    ('legal', 'admin', 'Users & Roles', false, false, false, 110),
    ('construction_head', 'dashboard', 'Dashboard', false, false, false, 10),
    ('construction_head', 'units', 'Units', true, false, false, 20),
    ('construction_head', 'ledger', 'Ledger', true, false, false, 30),
    ('construction_head', 'bookings', 'Bookings', true, false, false, 40),
    ('construction_head', 'receipts', 'Receipts', true, false, false, 50),
    ('construction_head', 'collections', 'Collections', false, false, false, 60),
    ('construction_head', 'construction', 'Construction', true, true, false, 70),
    ('construction_head', 'notifications', 'Notifications', false, false, false, 80),
    ('construction_head', 'documents', 'Documents', true, false, false, 90),
    ('construction_head', 'document_generator', 'Document Generator', false, false, false, 100),
    ('construction_head', 'admin', 'Users & Roles', false, false, false, 110);

create or replace view public.admin_user_directory
with (security_invoker = true)
as
select
    p.user_id,
    p.email,
    p.display_name,
    p.role,
    p.is_active,
    p.created_at,
    p.updated_at,
    latest_change.action as last_access_action,
    latest_change.created_at as last_access_changed_at,
    latest_change.actor_user_id as last_access_changed_by
from public.app_profiles p
left join lateral (
    select l.action, l.created_at, l.actor_user_id
    from public.admin_access_change_log l
    where l.target_user_id = p.user_id
    order by l.created_at desc
    limit 1
) latest_change on true
where crm_private.has_app_role(array['admin']);

create or replace view public.admin_capability_matrix
with (security_invoker = true)
as
select role, module_key, module_label, can_view, can_edit, can_approve, display_order
from public.app_role_capabilities
where crm_private.has_app_role(array['admin']);

create or replace view public.admin_user_audit_history
with (security_invoker = true)
as
select
    l.id,
    l.target_user_id,
    l.actor_user_id,
    l.action,
    l.reason,
    l.old_role,
    l.new_role,
    l.old_is_active,
    l.new_is_active,
    l.old_display_name,
    l.new_display_name,
    l.created_at
from public.admin_access_change_log l
where crm_private.has_app_role(array['admin']);

create or replace function crm_private.require_admin_actor()
returns uuid
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
    acting_user uuid := (select auth.uid());
begin
    if acting_user is null
       or not crm_private.has_app_role(array['admin']) then
        raise exception 'Admin access is required.' using errcode = '42501';
    end if;
    return acting_user;
end;
$$;

create or replace function crm_private.validate_access_change(
    target_email text,
    reason text,
    confirmation text
)
returns void
language plpgsql
set search_path = ''
immutable
as $$
begin
    if nullif(trim(reason), '') is null or length(trim(reason)) < 10 then
        raise exception 'A reason of at least 10 characters is required.' using errcode = '22023';
    end if;
    if lower(trim(coalesce(confirmation, ''))) <> lower(trim(coalesce(target_email, '')))
       or nullif(trim(target_email), '') is null then
        raise exception 'Confirmation must match the user email.' using errcode = '22023';
    end if;
end;
$$;

create or replace function public.admin_validate_user_invitation(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := crm_private.require_admin_actor();
    requested_email text := lower(trim(request ->> 'email'));
    requested_role text := request ->> 'role';
begin
    if requested_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
        raise exception 'A valid email is required.' using errcode = '22023';
    end if;
    if requested_role is null or requested_role not in
        ('admin', 'management', 'crm_staff', 'accounts', 'legal', 'construction_head') then
        raise exception 'A valid role is required.' using errcode = '22023';
    end if;
    perform crm_private.validate_access_change(
        requested_email,
        request ->> 'reason',
        request ->> 'confirmation'
    );
    if exists (select 1 from public.app_profiles p where lower(p.email) = requested_email) then
        raise exception 'A CRM user with this email already exists.' using errcode = '23505';
    end if;
    return jsonb_build_object('valid', true, 'actor_user_id', acting_user);
end;
$$;

create or replace function public.admin_register_invited_user(request jsonb)
returns public.app_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := crm_private.require_admin_actor();
    target_id uuid := (request ->> 'target_user_id')::uuid;
    target_profile public.app_profiles%rowtype;
    requested_role text := request ->> 'role';
    requested_active boolean := coalesce((request ->> 'is_active')::boolean, true);
    requested_name text := nullif(trim(request ->> 'display_name'), '');
begin
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('keltech.crm.active_admin', 0));
    select * into target_profile from public.app_profiles where user_id = target_id for update;
    if not found then
        raise exception 'Invited user profile was not created.' using errcode = 'P0002';
    end if;
    if target_profile.is_active
       or target_profile.role <> 'crm_staff'
       or exists (select 1 from public.admin_access_change_log where target_user_id = target_id) then
        raise exception 'Only a new inactive invitation profile can be registered.' using errcode = '23514';
    end if;
    if requested_role is null or requested_role not in
        ('admin', 'management', 'crm_staff', 'accounts', 'legal', 'construction_head') then
        raise exception 'A valid role is required.' using errcode = '22023';
    end if;
    perform crm_private.validate_access_change(
        target_profile.email,
        request ->> 'reason',
        request ->> 'confirmation'
    );

    update public.app_profiles
    set role = requested_role,
        is_active = requested_active,
        display_name = coalesce(requested_name, display_name),
        updated_at = now()
    where user_id = target_id
    returning * into target_profile;

    insert into public.admin_access_change_log (
        target_user_id, actor_user_id, action, reason,
        old_role, new_role, old_is_active, new_is_active,
        old_display_name, new_display_name
    ) values (
        target_id, acting_user, 'invite', trim(request ->> 'reason'),
        'crm_staff', target_profile.role, false, target_profile.is_active,
        null, target_profile.display_name
    );
    return target_profile;
end;
$$;

create or replace function public.admin_update_user_access(request jsonb)
returns public.app_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := crm_private.require_admin_actor();
    target_id uuid := (request ->> 'target_user_id')::uuid;
    before_profile public.app_profiles%rowtype;
    after_profile public.app_profiles%rowtype;
    requested_role text;
    requested_active boolean;
    requested_name text;
    action_name text;
begin
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('keltech.crm.active_admin', 0));
    select * into before_profile from public.app_profiles where user_id = target_id for update;
    if not found then
        raise exception 'CRM user was not found.' using errcode = 'P0002';
    end if;

    requested_role := coalesce(request ->> 'role', before_profile.role);
    requested_active := coalesce((request ->> 'is_active')::boolean, before_profile.is_active);
    requested_name := coalesce(nullif(trim(request ->> 'display_name'), ''), before_profile.display_name);
    if requested_role not in ('admin', 'management', 'crm_staff', 'accounts', 'legal', 'construction_head') then
        raise exception 'A valid role is required.' using errcode = '22023';
    end if;
    if requested_role = before_profile.role
       and requested_active = before_profile.is_active
       and requested_name is not distinct from before_profile.display_name then
        raise exception 'No profile change was requested.' using errcode = '22023';
    end if;

    if requested_role <> before_profile.role or requested_active <> before_profile.is_active then
        perform crm_private.validate_access_change(
            before_profile.email,
            request ->> 'reason',
            request ->> 'confirmation'
        );
    elsif nullif(trim(request ->> 'reason'), '') is null or length(trim(request ->> 'reason')) < 10 then
        raise exception 'A reason of at least 10 characters is required.' using errcode = '22023';
    end if;

    if before_profile.role = 'admin' and before_profile.is_active
       and (requested_role <> 'admin' or not requested_active)
       and (select count(*) from public.app_profiles where role = 'admin' and is_active) <= 1 then
        raise exception 'The final active admin cannot be disabled or assigned another role.' using errcode = '23514';
    end if;

    update public.app_profiles
    set role = requested_role,
        is_active = requested_active,
        display_name = requested_name,
        updated_at = now()
    where user_id = target_id
    returning * into after_profile;

    action_name := case
        when before_profile.role <> after_profile.role then 'role_change'
        when before_profile.is_active and not after_profile.is_active then 'deactivate'
        when not before_profile.is_active and after_profile.is_active then 'activate'
        else 'profile_update'
    end;
    insert into public.admin_access_change_log (
        target_user_id, actor_user_id, action, reason,
        old_role, new_role, old_is_active, new_is_active,
        old_display_name, new_display_name
    ) values (
        target_id, acting_user, action_name, trim(request ->> 'reason'),
        before_profile.role, after_profile.role,
        before_profile.is_active, after_profile.is_active,
        before_profile.display_name, after_profile.display_name
    );
    return after_profile;
end;
$$;

alter table public.app_role_capabilities enable row level security;
alter table public.admin_access_change_log enable row level security;

create policy "capabilities_select_admin"
    on public.app_role_capabilities for select to authenticated
    using (crm_private.has_app_role(array['admin']));
create policy "admin_access_log_select_admin"
    on public.admin_access_change_log for select to authenticated
    using (crm_private.has_app_role(array['admin']));

-- app_profiles mutations are RPC-only for browser clients. This closes the older
-- direct-write policies that could not safely serialize final-admin checks.
drop policy if exists "profiles_admin_insert" on public.app_profiles;
drop policy if exists "profiles_admin_update" on public.app_profiles;
drop policy if exists "profiles_admin_delete" on public.app_profiles;
revoke insert, update, delete on table public.app_profiles from authenticated;

revoke all on table public.app_role_capabilities from public, anon, authenticated;
revoke all on table public.admin_access_change_log from public, anon, authenticated;
revoke all on table public.admin_user_directory from public, anon, authenticated;
revoke all on table public.admin_capability_matrix from public, anon, authenticated;
revoke all on table public.admin_user_audit_history from public, anon, authenticated;
grant select on table public.app_role_capabilities to authenticated;
grant select on table public.admin_access_change_log to authenticated;
grant select on table public.admin_user_directory to authenticated;
grant select on table public.admin_capability_matrix to authenticated;
grant select on table public.admin_user_audit_history to authenticated;

revoke all on function crm_private.require_admin_actor() from public, anon, authenticated;
revoke all on function crm_private.validate_access_change(text, text, text) from public, anon, authenticated;
revoke all on function public.admin_validate_user_invitation(jsonb) from public, anon, authenticated;
revoke all on function public.admin_register_invited_user(jsonb) from public, anon, authenticated;
revoke all on function public.admin_update_user_access(jsonb) from public, anon, authenticated;
grant execute on function public.admin_validate_user_invitation(jsonb) to authenticated;
grant execute on function public.admin_register_invited_user(jsonb) to authenticated;
grant execute on function public.admin_update_user_access(jsonb) to authenticated;

comment on table public.app_role_capabilities is
    'Authoritative display matrix for module-level role capabilities; RLS remains the enforcement boundary.';
comment on table public.admin_access_change_log is
    'Immutable audit history for invitations, role changes, activation, deactivation, and profile changes.';
comment on function public.admin_update_user_access(jsonb) is
    'Admin-only guarded access mutation. Actor is always derived from auth.uid().';
