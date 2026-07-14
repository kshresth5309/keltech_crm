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
    coalesce(assigned_users.assigned_user_names, array[]::text[]) as assigned_user_names,
    coalesce(office_remarks.office_remark_count, 0)::integer as office_remark_count,
    coalesce(office_remarks.office_remarks, '[]'::jsonb) as office_remarks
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
left join lateral (
    select
        coalesce(max(remark_rows.total_count), 0)::integer as office_remark_count,
        coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'id', remark_rows.id,
                    'remark_text', remark_rows.remark_text,
                    'remark_source', remark_rows.remark_source,
                    'print_date', remark_rows.print_date,
                    'source_row', remark_rows.source_row
                )
                order by remark_rows.print_date desc nulls last,
                         remark_rows.imported_at desc nulls last,
                         remark_rows.source_row desc nulls last
            ) filter (where remark_rows.id is not null),
            '[]'::jsonb
        ) as office_remarks
    from (
        select
            r.id,
            r.remark_text,
            r.remark_source,
            r.print_date,
            r.source_row,
            r.imported_at,
            count(*) over () as total_count
        from public.office_remarks r
        where r.unit_id = l.unit_id
        order by r.print_date desc nulls last,
                 r.imported_at desc nulls last,
                 r.source_row desc nulls last
        limit 4
    ) remark_rows
) office_remarks on true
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

revoke all on table public.collection_worklist from public, anon, authenticated;
grant select on public.collection_worklist to authenticated;

comment on view public.collection_worklist is
    'Collection workspace read model with focused customer contact fields, active assignments, and latest imported office remarks. Imported source tables remain unchanged.';
