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

revoke all on table public.management_collection_summary from public, anon, authenticated;
grant select on public.management_collection_summary to authenticated;

comment on view public.management_collection_summary is
    'Admin/management dashboard rollup for collection status and monthly ledger receipts. Emits no row without an admin/management app role.';
