-- Apply the user-approved cumulative demand rule to development demand drafts.
-- Net demand = max(current milestone + earlier dues - realised receipts, 0).
-- Interest is not charged. Imported financial evidence remains read-only.

create or replace view public.document_generator_context
with (security_invoker = true)
as
select c.*, cr.name_masked as customer_name_masked, cr.city_raw as customer_city,
    '10000000-0000-4000-8000-000000000002'::uuid as development_template_version_id,
    true as development_only,
    'SOURCE-DERIVED CANDIDATE - NOT AN APPROVED LETTER'::text as preview_notice,
    greatest(
        coalesce(prior.prior_due_amount, 0) - coalesce(receipts.received_amount, 0),
        0
    )::numeric(14,2) as previous_unpaid_candidate,
    greatest(
        coalesce(c.due_amount, 0)
        + coalesce(prior.prior_due_amount, 0)
        - coalesce(receipts.received_amount, 0),
        0
    )::numeric(14,2) as candidate_net_demand,
    true as calculation_review_required
from public.document_generator_candidates c
left join public.customer_redactions cr on cr.unit_id = c.unit_id
left join lateral (
    select sum(coalesce(p.due_amount, 0)) as prior_due_amount
    from public.effective_payment_plan_rows p
    where p.unit_id = c.unit_id
      and p.sequence_no < (
          select current_row.sequence_no
          from public.effective_payment_plan_rows current_row
          where current_row.id = c.payment_plan_row_id
            and current_row.source_kind = c.payment_plan_source_kind
      )
) prior on true
left join lateral (
    select sum(greatest(coalesce(r.total_received_amount, r.credit_amount, 0), 0)) as received_amount
    from public.effective_receipt_rows r
    where r.unit_id = c.unit_id
) receipts on true
where crm_private.has_app_role(array['admin','management','crm_staff']);

insert into public.document_generation_constant_versions (
    configuration_key,
    version_no,
    version_status,
    values_snapshot,
    is_development_placeholder
) values (
    'demand_financial_policy',
    1,
    'development',
    '{"source":"user_provided_2026_07_16","calculation_mode":"cumulative_tax_inclusive_due_less_receipts","negative_demand_floor":0,"excess_receipts_treatment":"advance_credit","interest_enabled":false,"gst_source":"existing_unit_and_charge_evidence","component_review_required":true}'::jsonb,
    false
);

revoke all on table public.document_generator_context from public, anon, authenticated;
grant select on table public.document_generator_context to authenticated;

comment on view public.document_generator_context is
    'Masked source-derived demand context. Candidate net demand is cumulative due through the current milestone less realised unit receipts, floored at zero; excess receipts remain advance credit and interest is excluded.';
