-- Read-only management reporting surfaces. This migration is intentionally not applied automatically.

create or replace view public.management_reporting_units
with (security_invoker = true)
as
select
    u.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    b.booking_date,
    l.latest_demand_date,
    l.latest_receipt_date,
    greatest(coalesce(w.financial_pending_amount, 0), 0)::numeric(14, 2) as pending_amount,
    case
        when greatest(coalesce(w.financial_pending_amount, 0), 0) <= 0 then 'not_pending'
        when coalesce(l.latest_demand_date, b.booking_date) is null then 'unaged'
        when current_date - coalesce(l.latest_demand_date, b.booking_date) <= 30 then '0_30'
        when current_date - coalesce(l.latest_demand_date, b.booking_date) <= 60 then '31_60'
        when current_date - coalesce(l.latest_demand_date, b.booking_date) <= 90 then '61_90'
        else '91_plus'
    end::text as ageing_band,
    case
        when coalesce(l.latest_demand_date, b.booking_date) is null then null
        else greatest(current_date - coalesce(l.latest_demand_date, b.booking_date), 0)
    end::integer as age_days,
    w.collection_status,
    w.collection_stage,
    w.priority,
    w.owner_user_id,
    w.assigned_user_ids,
    w.assigned_user_names,
    w.promised_amount,
    w.promised_date,
    w.next_follow_up_at,
    coalesce(w.overdue_follow_up_count, 0)::integer as overdue_follow_up_count,
    coalesce(w.today_follow_up_count, 0)::integer as today_follow_up_count,
    coalesce(w.is_hot, false) as is_hot,
    coalesce(l.open_issue_count, 0)::integer as open_issue_count,
    array_remove(array[
        case when coalesce(w.is_hot, false) then 'hot_collection' end,
        case when coalesce(w.overdue_follow_up_count, 0) > 0 then 'overdue_follow_up' end,
        case when w.promised_date < current_date and greatest(coalesce(w.financial_pending_amount, 0), 0) > 0 then 'missed_promise' end,
        case when coalesce(l.open_issue_count, 0) > 0 then 'data_issue' end,
        case when u.status_bucket is null or nullif(u.current_status_raw, '') is null then 'missing_status' end,
        case when nullif(u.tower, '') is null then 'missing_tower' end
    ], null)::text[] as attention_reasons
from public.effective_units u
left join public.ledger_unit_summaries l on l.unit_id = u.unit_id
left join public.collection_worklist w on w.unit_id = u.unit_id
left join lateral (
    select eb.booking_date
    from public.effective_bookings eb
    where eb.unit_id = u.unit_id
    order by eb.booking_date desc, eb.created_at desc
    limit 1
) b on true
where crm_private.has_app_role(array['admin', 'management']);

create or replace view public.management_issued_demand_report
with (security_invoker = true)
as
select
    d.id as demand_case_id,
    d.unit_id,
    u.tower,
    u.status_bucket,
    c.milestone_id,
    c.milestone_label,
    d.workflow_status,
    d.issued_net_amount,
    d.current_balance,
    v.issued_at,
    d.next_action_at,
    case
        when d.workflow_status = 'final_escalation' then 'final_escalation'
        when inbox.next_action = 'generate_reminder' and inbox.action_due_at <= now() then 'reminder_due'
        when d.workflow_status = 'overdue' or (d.next_action_at is not null and d.next_action_at < now()) then 'overdue'
        else 'current'
    end::text as demand_stage
from public.operational_demand_cases d
join public.effective_units u on u.unit_id = d.unit_id
join public.collection_construction_trigger_workspace c on c.trigger_key = d.trigger_key
left join public.generated_documents gd
    on gd.demand_case_id = d.id and gd.document_type = 'demand_letter'
left join public.generated_document_versions v
    on v.document_id = gd.id and v.version_status = 'active' and v.lifecycle_state = 'issued'
left join public.demand_action_inbox inbox on inbox.demand_case_id = d.id
where crm_private.has_app_role(array['admin', 'management'])
  and d.workflow_status in ('issued', 'partially_paid', 'overdue', 'final_escalation');

create or replace view public.management_receipt_report
with (security_invoker = true)
as
select
    r.id as receipt_id,
    r.unit_id,
    r.tower,
    r.status_bucket,
    r.funding_bucket,
    r.receipt_date,
    date_trunc('month', r.receipt_date)::date as receipt_month,
    coalesce(nullif(r.mode_of_payment_raw, ''), nullif(r.funding_bucket, ''), 'Unspecified')::text as payment_source,
    greatest(coalesce(r.total_received_amount, r.credit_amount, 0), 0)::numeric(14, 2) as received_amount,
    r.source_kind
from public.ledger_receipt_rows r
where crm_private.has_app_role(array['admin', 'management']);

create or replace view public.management_construction_report
with (security_invoker = true)
as
select *
from public.construction_progress_summary
where crm_private.has_app_role(array['admin', 'management']);

revoke all on table public.management_reporting_units from public, anon, authenticated;
revoke all on table public.management_issued_demand_report from public, anon, authenticated;
revoke all on table public.management_receipt_report from public, anon, authenticated;
revoke all on table public.management_construction_report from public, anon, authenticated;
grant select on table public.management_reporting_units to authenticated;
grant select on table public.management_issued_demand_report to authenticated;
grant select on table public.management_receipt_report to authenticated;
grant select on table public.management_construction_report to authenticated;

comment on view public.management_reporting_units is 'Admin/management unit-level reporting base. Pending is reconciled to collection_worklist; age starts at latest demand date, then booking date.';
comment on view public.management_issued_demand_report is 'Admin/management issued operational demands classified into mutually exclusive current, overdue, reminder_due, and final_escalation stages.';
comment on view public.management_receipt_report is 'Admin/management effective receipt facts using total_received_amount with credit_amount fallback.';
comment on view public.management_construction_report is 'Admin/management construction completion by tower, floor, and milestone.';
