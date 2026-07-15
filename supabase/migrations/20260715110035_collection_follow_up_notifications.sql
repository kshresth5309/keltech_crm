-- Assigned collection follow-up reminders in the CRM notification inbox.
-- Follow-up history remains in collection_follow_up_entries; this view exposes only active work.

create index if not exists idx_collection_followups_active_assignee_due
    on public.collection_follow_up_entries (assigned_to, due_at)
    where workflow_status = 'active';

create or replace view public.collection_follow_up_notification_inbox
with (security_invoker = true)
as
select
    'follow_up:' || f.id::text as notification_id,
    'collection_follow_up'::text as notification_kind,
    f.id as follow_up_id,
    f.case_id,
    f.unit_id,
    u.tower,
    u.floor_raw,
    f.due_at,
    f.follow_up_type,
    f.priority,
    f.reason_note,
    f.assigned_to,
    coalesce(nullif(assignee.display_name, ''), assignee.email, f.assigned_to::text) as assigned_to_name,
    f.created_by,
    coalesce(nullif(creator.display_name, ''), creator.email, f.created_by::text) as created_by_name,
    coalesce(contact.customer_display_name, cr.name_masked) as customer_display_name,
    cr.city_raw as customer_city,
    case
        when f.due_at < date_trunc('day', now()) then 'overdue'
        when f.due_at < date_trunc('day', now()) + interval '1 day' then 'due_today'
        else 'scheduled'
    end::text as reminder_status,
    f.created_at as notification_created_at
from public.collection_follow_up_entries f
join public.effective_units u on u.unit_id = f.unit_id
left join public.app_profiles assignee on assignee.user_id = f.assigned_to
left join public.app_profiles creator on creator.user_id = f.created_by
left join public.customer_redactions cr on cr.unit_id = f.unit_id
left join lateral crm_private.collection_customer_contact(f.unit_id) contact on true
where f.workflow_status = 'active'
  and (
      crm_private.has_app_role(array['admin', 'management'])
      or (
          crm_private.has_app_role(array['crm_staff', 'accounts', 'legal'])
          and f.assigned_to = (select auth.uid())
      )
  );

revoke all on table public.collection_follow_up_notification_inbox from public, anon, authenticated;
grant select on table public.collection_follow_up_notification_inbox to authenticated;

comment on view public.collection_follow_up_notification_inbox is
    'Active collection follow-up reminders. Admin and management see all; assigned CRM, accounts, and legal users see only their own reminders.';
