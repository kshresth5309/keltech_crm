-- Collection-specific customer names.
-- Keeps full contact/PAN/UID access restricted while allowing collection roles to see the customer name.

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
      and crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts'])
    order by c.imported_at desc nulls last
    limit 1
$$;

revoke all on function crm_private.collection_customer_display_name(text) from public, anon, authenticated;
grant execute on function crm_private.collection_customer_display_name(text) to authenticated;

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
    coalesce(crm_private.collection_customer_display_name(l.unit_id), cr.name_masked) as customer_display_name,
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
    cr.name_masked as customer_name_masked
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

revoke all on table public.collection_worklist from public, anon, authenticated;
grant select on public.collection_worklist to authenticated;

comment on function crm_private.collection_customer_display_name(text) is
    'Returns only the customer name for collection-capable roles; does not expose contact, PAN, UID, or address fields.';
comment on view public.collection_worklist is
    'Ledger-connected collection queue with role-gated customer display names for collection work.';
