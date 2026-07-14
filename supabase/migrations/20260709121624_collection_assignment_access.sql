-- Collection assignment access and focused contact fields.
-- Keeps imported financial/customer tables read-only while exposing collection-safe contact details.

create or replace function crm_private.collection_assignable_user_rows()
returns table (
    user_id uuid,
    display_name text,
    email text,
    role text
)
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        p.user_id,
        coalesce(nullif(p.display_name, ''), p.email) as display_name,
        p.email,
        p.role
    from public.app_profiles p
    where p.is_active
      and p.role in ('admin', 'management', 'crm_staff', 'accounts', 'legal')
      and crm_private.current_app_role() is not null
$$;

revoke all on function crm_private.collection_assignable_user_rows() from public, anon, authenticated;
grant execute on function crm_private.collection_assignable_user_rows() to authenticated;

create or replace view public.collection_assignable_users
with (security_invoker = true)
as
select
    user_id,
    display_name,
    email,
    role
from crm_private.collection_assignable_user_rows();

revoke all on table public.collection_assignable_users from public, anon, authenticated;
grant select on public.collection_assignable_users to authenticated;

create or replace function crm_private.can_access_collection_case(target_case_id uuid, owner_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        crm_private.current_app_role() in ('admin', 'management', 'crm_staff', 'accounts', 'legal')
        and (
            crm_private.has_app_role(array['admin', 'management'])
            or crm_private.has_app_role(array['crm_staff'])
            or owner_user_id = (select auth.uid())
            or exists (
                select 1
                from public.collection_follow_up_entries f
                where f.case_id = target_case_id
                  and f.assigned_to = (select auth.uid())
            )
        )
$$;

revoke all on function crm_private.can_access_collection_case(uuid, uuid) from public, anon, authenticated;
grant execute on function crm_private.can_access_collection_case(uuid, uuid) to authenticated;

create or replace function crm_private.collection_customer_display_name(target_unit_id text)
returns text
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select nullif(trim(coalesce(e.name_raw, c.name_raw)), '')
    from public.customers c
    left join public.customer_field_edits e on e.unit_id = c.unit_id
    where c.unit_id = target_unit_id
      and crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts', 'legal'])
    order by c.imported_at desc nulls last
    limit 1
$$;

revoke all on function crm_private.collection_customer_display_name(text) from public, anon, authenticated;
grant execute on function crm_private.collection_customer_display_name(text) to authenticated;

create or replace function crm_private.collection_customer_contact(target_unit_id text)
returns table (
    customer_display_name text,
    customer_mobile_raw text,
    customer_email_raw text
)
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        nullif(trim(coalesce(e.name_raw, c.name_raw)), '') as customer_display_name,
        nullif(trim(coalesce(e.mobile_raw, c.mobile_raw)), '') as customer_mobile_raw,
        nullif(trim(coalesce(e.email_raw, c.email_raw)), '') as customer_email_raw
    from public.customers c
    left join public.customer_field_edits e on e.unit_id = c.unit_id
    where c.unit_id = target_unit_id
      and crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts', 'legal'])
    order by c.imported_at desc nulls last
    limit 1
$$;

revoke all on function crm_private.collection_customer_contact(text) from public, anon, authenticated;
grant execute on function crm_private.collection_customer_contact(text) to authenticated;

drop policy if exists "collection_cases_select_collection_roles" on public.collection_cases;
create policy "collection_cases_select_collection_roles"
    on public.collection_cases for select
    to authenticated
    using (
        crm_private.can_access_collection_case(
            id,
            (
                select v.owner_user_id
                from public.collection_case_versions v
                where v.case_id = collection_cases.id
                  and v.version_status = 'active'
                limit 1
            )
        )
    );

drop policy if exists "collection_case_versions_select_collection_roles" on public.collection_case_versions;
create policy "collection_case_versions_select_collection_roles"
    on public.collection_case_versions for select
    to authenticated
    using (crm_private.can_access_collection_case(case_id, owner_user_id));

drop policy if exists "collection_interactions_select_collection_roles" on public.collection_interaction_entries;
create policy "collection_interactions_select_collection_roles"
    on public.collection_interaction_entries for select
    to authenticated
    using (
        crm_private.can_access_collection_case(
            case_id,
            (
                select v.owner_user_id
                from public.collection_case_versions v
                where v.case_id = collection_interaction_entries.case_id
                  and v.version_status = 'active'
                limit 1
            )
        )
    );

drop policy if exists "collection_followups_select_collection_roles" on public.collection_follow_up_entries;
create policy "collection_followups_select_collection_roles"
    on public.collection_follow_up_entries for select
    to authenticated
    using (
        crm_private.can_access_collection_case(
            case_id,
            (
                select v.owner_user_id
                from public.collection_case_versions v
                where v.case_id = collection_follow_up_entries.case_id
                  and v.version_status = 'active'
                limit 1
            )
        )
        or assigned_to = (select auth.uid())
    );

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
    coalesce(contact.customer_display_name, cr.name_masked) as customer_display_name,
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
    l.source_row,
    cr.name_masked as customer_name_masked,
    contact.customer_mobile_raw,
    contact.customer_email_raw,
    coalesce(assigned_users.assigned_user_ids, array[]::uuid[]) as assigned_user_ids,
    coalesce(assigned_users.assigned_user_names, array[]::text[]) as assigned_user_names
from public.ledger_unit_summaries l
left join public.customer_redactions cr on cr.unit_id = l.unit_id
left join lateral crm_private.collection_customer_contact(l.unit_id) contact on true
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
left join lateral (
    select
        array_remove(array_agg(distinct f.assigned_to), null::uuid) as assigned_user_ids,
        array_remove(array_agg(distinct coalesce(nullif(p.display_name, ''), p.email, f.assigned_to::text)), null::text) as assigned_user_names
    from public.collection_follow_up_entries f
    left join public.app_profiles p on p.user_id = f.assigned_to
    where f.case_id = c.id
      and f.workflow_status = 'active'
) assigned_users on true
where (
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
  )
  and (
      crm_private.can_access_collection_case(c.id, active_case.owner_user_id)
      or (
          c.id is null
          and crm_private.has_app_role(array['admin', 'management', 'crm_staff'])
      )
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
where crm_private.can_access_collection_case(v.case_id, v.owner_user_id);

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
left join public.collection_case_versions active_case
    on active_case.case_id = i.case_id
   and active_case.version_status = 'active'
where crm_private.can_access_collection_case(i.case_id, active_case.owner_user_id);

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
left join public.collection_case_versions active_case
    on active_case.case_id = f.case_id
   and active_case.version_status = 'active'
where crm_private.can_access_collection_case(f.case_id, active_case.owner_user_id)
   or f.assigned_to = (select auth.uid());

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
where crm_private.can_access_collection_case(v.case_id, v.owner_user_id)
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
left join public.collection_case_versions active_case
    on active_case.case_id = i.case_id
   and active_case.version_status = 'active'
where crm_private.can_access_collection_case(i.case_id, active_case.owner_user_id)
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
left join public.collection_case_versions active_case
    on active_case.case_id = f.case_id
   and active_case.version_status = 'active'
where crm_private.can_access_collection_case(f.case_id, active_case.owner_user_id)
   or f.assigned_to = (select auth.uid());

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

comment on view public.collection_assignable_users is
    'Active app users available for collection ownership and follow-up assignment.';
comment on function crm_private.can_access_collection_case(uuid, uuid) is
    'Checks broad collection visibility and assigned/owned collection case visibility for active app users.';
comment on function crm_private.collection_customer_contact(text) is
    'Returns collection-safe customer name, mobile, and email fields only.';
comment on view public.collection_worklist is
    'Ledger-connected collection queue with role-scoped visibility, assignment arrays, and focused contact fields.';
