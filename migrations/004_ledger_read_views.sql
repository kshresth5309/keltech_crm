-- Read-only ledger surfaces for the dedicated Ledger page.
-- Imported ledger tables remain the source of truth and are not mutated here.

create or replace view public.ledger_unit_summaries
with (security_invoker = true)
as
select
    u.id,
    u.import_batch_id,
    u.unit_id,
    u.tower,
    u.floor_raw,
    u.raw_flat_no,
    u.unit_type_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.super_area_sq_ft,
    u.total_due_with_tax,
    u.amount_received_with_tax,
    u.balance_amount,
    u.source_file,
    u.source_sheet,
    u.source_row,
    u.imported_at,
    coalesce(demand_rows.row_count, 0)::integer as demand_row_count,
    demand_rows.latest_demand_date,
    coalesce(demand_rows.demand_total, 0)::numeric(14, 2) as demand_total,
    coalesce(receipt_rows.row_count, 0)::integer as receipt_row_count,
    receipt_rows.latest_receipt_date,
    coalesce(receipt_rows.receipt_debit_total, 0)::numeric(14, 2) as receipt_debit_total,
    coalesce(receipt_rows.receipt_credit_total, 0)::numeric(14, 2) as receipt_credit_total,
    coalesce(payment_plan_rows.row_count, 0)::integer as payment_plan_row_count,
    coalesce(payment_plan_rows.payment_plan_due_total, 0)::numeric(14, 2) as payment_plan_due_total,
    coalesce(issue_rows.open_issue_count, 0)::integer as open_issue_count
from public.effective_units u
left join (
    select
        unit_id,
        count(*) as row_count,
        max(demand_date) as latest_demand_date,
        sum(coalesce(demand_amount, 0)) as demand_total
    from public.demand_lines
    group by unit_id
) demand_rows on demand_rows.unit_id = u.unit_id
left join (
    select
        unit_id,
        count(*) as row_count,
        max(receipt_date) as latest_receipt_date,
        sum(coalesce(debit_amount, 0)) as receipt_debit_total,
        sum(coalesce(credit_amount, 0)) as receipt_credit_total
    from public.receipt_lines
    group by unit_id
) receipt_rows on receipt_rows.unit_id = u.unit_id
left join (
    select
        unit_id,
        count(*) as row_count,
        sum(coalesce(due_amount, 0)) as payment_plan_due_total
    from public.payment_plan_milestones
    group by unit_id
) payment_plan_rows on payment_plan_rows.unit_id = u.unit_id
left join (
    select
        unit_id,
        count(*) filter (where status = 'open') as open_issue_count
    from public.import_issues
    where unit_id is not null
    group by unit_id
) issue_rows on issue_rows.unit_id = u.unit_id;

create or replace view public.ledger_demand_rows
with (security_invoker = true)
as
select
    d.id,
    d.import_batch_id,
    d.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.balance_amount,
    d.sequence_no,
    d.section_raw,
    d.demand_date,
    d.demand_amount,
    d.raw_values,
    d.source_file,
    d.source_sheet,
    d.source_row,
    d.imported_at
from public.demand_lines d
join public.effective_units u on u.unit_id = d.unit_id;

create or replace view public.ledger_receipt_rows
with (security_invoker = true)
as
select
    r.id,
    r.import_batch_id,
    r.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.balance_amount,
    r.sequence_no,
    r.receipt_date,
    r.receipt_no_raw,
    r.debit_amount,
    r.credit_amount,
    r.raw_values,
    r.source_file,
    r.source_sheet,
    r.source_row,
    r.imported_at
from public.receipt_lines r
join public.effective_units u on u.unit_id = r.unit_id;

create or replace view public.ledger_payment_plan_rows
with (security_invoker = true)
as
select
    p.id,
    p.import_batch_id,
    p.unit_id,
    u.tower,
    u.floor_raw,
    u.current_status_raw,
    u.status_bucket,
    u.funding_raw,
    u.funding_bucket,
    u.balance_amount,
    p.sequence_no,
    p.milestone_raw,
    p.milestone_bucket,
    p.due_percent,
    p.due_amount,
    p.raw_values,
    p.source_file,
    p.source_sheet,
    p.source_row,
    p.imported_at
from public.payment_plan_milestones p
join public.effective_units u on u.unit_id = p.unit_id;

grant select on public.ledger_unit_summaries to authenticated;
grant select on public.ledger_demand_rows to authenticated;
grant select on public.ledger_receipt_rows to authenticated;
grant select on public.ledger_payment_plan_rows to authenticated;

comment on view public.ledger_unit_summaries is
    'Read-only unit-level ledger summary for the CRM Ledger page. Imported source rows remain unchanged.';
comment on view public.ledger_demand_rows is
    'Read-only demand rows enriched with unit context for the CRM Ledger page.';
comment on view public.ledger_receipt_rows is
    'Read-only receipt rows enriched with unit context for the CRM Ledger page.';
comment on view public.ledger_payment_plan_rows is
    'Read-only payment-plan rows enriched with unit context for the CRM Ledger page.';
