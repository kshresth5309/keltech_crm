create or replace view public.management_collection_summary
with (security_invoker = true)
as
with management_gate as (
    select 1 as allowed
    where crm_private.has_app_role(array['admin', 'management'])
),
collection_rows as (
    select w.*
    from public.collection_worklist w
    join management_gate on true
),
receipt_rows as (
    select r.*
    from public.ledger_receipt_rows r
    join management_gate on true
),
collection_summary as (
    select
        coalesce(sum(greatest(coalesce(financial_pending_amount, 0), 0)), 0)::numeric(14, 2) as pending_amount_total,
        count(*) filter (where greatest(coalesce(financial_pending_amount, 0), 0) > 0)::integer as pending_unit_count,
        count(*) filter (where coalesce(is_hot, false))::integer as hot_count,
        coalesce(sum(coalesce(overdue_follow_up_count, 0)), 0)::integer as overdue_follow_up_count,
        count(*) filter (
            where promised_date is not null
              and promised_date >= current_date
              and greatest(coalesce(financial_pending_amount, 0), 0) > 0
        )::integer as promise_due_count,
        count(*) filter (
            where promised_date is not null
              and promised_date < current_date
              and greatest(coalesce(financial_pending_amount, 0), 0) > 0
        )::integer as promise_missed_count,
        coalesce(sum(coalesce(today_follow_up_count, 0)), 0)::integer as today_follow_up_count,
        count(*)::integer as collection_row_count
    from collection_rows
),
receipt_summary as (
    select
        coalesce(sum(coalesce(credit_amount, 0)) filter (
            where receipt_date >= date_trunc('month', current_date)::date
              and receipt_date < (date_trunc('month', current_date) + interval '1 month')::date
        ), 0)::numeric(14, 2) as receipts_this_month
    from receipt_rows
)
select
    collection_summary.pending_amount_total,
    collection_summary.pending_unit_count,
    collection_summary.hot_count,
    collection_summary.overdue_follow_up_count,
    collection_summary.promise_due_count,
    collection_summary.promise_missed_count,
    collection_summary.today_follow_up_count,
    collection_summary.collection_row_count,
    receipt_summary.receipts_this_month
from collection_summary
cross join management_gate
cross join receipt_summary;

create or replace view public.management_tower_collection_summary
with (security_invoker = true)
as
with collection_rows as (
    select *
    from public.collection_worklist
    where crm_private.has_app_role(array['admin', 'management'])
),
receipt_rows as (
    select *
    from public.ledger_receipt_rows
    where crm_private.has_app_role(array['admin', 'management'])
),
collection_by_tower as (
    select
        coalesce(nullif(tower, ''), 'Unassigned') as tower,
        coalesce(sum(greatest(coalesce(financial_pending_amount, 0), 0)), 0)::numeric(14, 2) as pending_amount_total,
        count(*) filter (where greatest(coalesce(financial_pending_amount, 0), 0) > 0)::integer as pending_unit_count,
        count(*) filter (where coalesce(is_hot, false))::integer as hot_count,
        coalesce(sum(coalesce(overdue_follow_up_count, 0)), 0)::integer as overdue_follow_up_count,
        coalesce(sum(coalesce(today_follow_up_count, 0)), 0)::integer as today_follow_up_count,
        count(*) filter (
            where promised_date is not null
              and promised_date >= current_date
              and greatest(coalesce(financial_pending_amount, 0), 0) > 0
        )::integer as promise_due_count,
        count(*) filter (
            where promised_date is not null
              and promised_date < current_date
              and greatest(coalesce(financial_pending_amount, 0), 0) > 0
        )::integer as promise_missed_count
    from collection_rows
    group by coalesce(nullif(tower, ''), 'Unassigned')
),
receipt_by_tower as (
    select
        coalesce(nullif(tower, ''), 'Unassigned') as tower,
        coalesce(sum(coalesce(credit_amount, 0)) filter (
            where receipt_date >= date_trunc('month', current_date)::date
              and receipt_date < (date_trunc('month', current_date) + interval '1 month')::date
        ), 0)::numeric(14, 2) as receipts_this_month
    from receipt_rows
    group by coalesce(nullif(tower, ''), 'Unassigned')
)
select
    coalesce(collection_by_tower.tower, receipt_by_tower.tower) as tower,
    coalesce(collection_by_tower.pending_amount_total, 0)::numeric(14, 2) as pending_amount_total,
    coalesce(collection_by_tower.pending_unit_count, 0)::integer as pending_unit_count,
    coalesce(collection_by_tower.hot_count, 0)::integer as hot_count,
    coalesce(collection_by_tower.overdue_follow_up_count, 0)::integer as overdue_follow_up_count,
    coalesce(collection_by_tower.today_follow_up_count, 0)::integer as today_follow_up_count,
    coalesce(collection_by_tower.promise_due_count, 0)::integer as promise_due_count,
    coalesce(collection_by_tower.promise_missed_count, 0)::integer as promise_missed_count,
    coalesce(receipt_by_tower.receipts_this_month, 0)::numeric(14, 2) as receipts_this_month
from collection_by_tower
full join receipt_by_tower on receipt_by_tower.tower = collection_by_tower.tower;

create or replace view public.management_staff_collection_summary
with (security_invoker = true)
as
with collection_rows as (
    select *
    from public.collection_worklist
    where crm_private.has_app_role(array['admin', 'management'])
),
users as (
    select *
    from public.collection_assignable_users
    where crm_private.has_app_role(array['admin', 'management'])
)
select
    users.user_id,
    users.display_name,
    users.email,
    users.role,
    count(distinct collection_rows.collection_case_id) filter (
        where collection_rows.owner_user_id = users.user_id
    )::integer as owned_case_count,
    count(distinct collection_rows.collection_case_id) filter (
        where users.user_id = any(collection_rows.assigned_user_ids)
    )::integer as assigned_work_count,
    coalesce(sum(greatest(coalesce(collection_rows.financial_pending_amount, 0), 0)) filter (
        where collection_rows.owner_user_id = users.user_id
           or users.user_id = any(collection_rows.assigned_user_ids)
    ), 0)::numeric(14, 2) as pending_amount_total,
    count(*) filter (
        where coalesce(collection_rows.is_hot, false)
          and (
              collection_rows.owner_user_id = users.user_id
              or users.user_id = any(collection_rows.assigned_user_ids)
          )
    )::integer as hot_count,
    coalesce(sum(coalesce(collection_rows.overdue_follow_up_count, 0)) filter (
        where collection_rows.owner_user_id = users.user_id
           or users.user_id = any(collection_rows.assigned_user_ids)
    ), 0)::integer as overdue_follow_up_count,
    coalesce(sum(coalesce(collection_rows.today_follow_up_count, 0)) filter (
        where collection_rows.owner_user_id = users.user_id
           or users.user_id = any(collection_rows.assigned_user_ids)
    ), 0)::integer as today_follow_up_count,
    min(collection_rows.next_follow_up_at) filter (
        where collection_rows.next_follow_up_at is not null
          and (
              collection_rows.owner_user_id = users.user_id
              or users.user_id = any(collection_rows.assigned_user_ids)
          )
    ) as next_follow_up_at
from users
left join collection_rows
    on collection_rows.owner_user_id = users.user_id
    or users.user_id = any(collection_rows.assigned_user_ids)
group by users.user_id, users.display_name, users.email, users.role;

create or replace view public.management_hot_collection_rows
with (security_invoker = true)
as
select
    unit_id,
    tower,
    customer_display_name,
    customer_city,
    financial_pending_amount,
    collection_status,
    collection_stage,
    priority,
    owner_user_id,
    assigned_user_names,
    promised_amount,
    promised_date,
    hot_reason,
    next_follow_up_at,
    overdue_follow_up_count,
    today_follow_up_count,
    is_hot
from public.collection_worklist
where crm_private.has_app_role(array['admin', 'management'])
  and (
      coalesce(is_hot, false)
      or coalesce(overdue_follow_up_count, 0) > 0
      or (
          promised_date is not null
          and promised_date < current_date
          and greatest(coalesce(financial_pending_amount, 0), 0) > 0
      )
  )
order by
    coalesce(is_hot, false) desc,
    coalesce(overdue_follow_up_count, 0) desc,
    greatest(coalesce(financial_pending_amount, 0), 0) desc,
    unit_id
limit 50;

revoke all on table public.management_collection_summary from public, anon, authenticated;
revoke all on table public.management_tower_collection_summary from public, anon, authenticated;
revoke all on table public.management_staff_collection_summary from public, anon, authenticated;
revoke all on table public.management_hot_collection_rows from public, anon, authenticated;

grant select on public.management_collection_summary to authenticated;
grant select on public.management_tower_collection_summary to authenticated;
grant select on public.management_staff_collection_summary to authenticated;
grant select on public.management_hot_collection_rows to authenticated;

comment on view public.management_collection_summary is
    'Admin/management dashboard rollup for collection status and monthly ledger receipts.';
comment on view public.management_tower_collection_summary is
    'Admin/management tower-wise collection workload and current-month receipts.';
comment on view public.management_staff_collection_summary is
    'Admin/management staff workload rollup across collection owners and active assignees.';
comment on view public.management_hot_collection_rows is
    'Admin/management hot and urgent collection queue sourced from the operational collection worklist.';
