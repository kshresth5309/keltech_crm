-- Recover document-only payment-plan values from preserved import evidence.
-- Imported payment plans, receipts, demands, customers, bookings, and units remain immutable.

create or replace view public.document_payment_plan_rows
with (security_invoker = true)
as
with parsed as (
    select p.*,
        coalesce(
            case when coalesce(p.raw_values ->> 'c3','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c3')::numeric) between 0.001 and 1
                 then (p.raw_values ->> 'c3')::numeric end,
            case when coalesce(p.raw_values ->> 'c3','') ~ '^\s*[0-9]+(\.[0-9]+)?\s*%'
                 then substring(p.raw_values ->> 'c3' from '^\s*([0-9]+(\.[0-9]+)?)\s*%')::numeric / 100 end,
            case when coalesce(p.raw_values ->> 'c4','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c4')::numeric) between 0.001 and 1
                 then (p.raw_values ->> 'c4')::numeric end,
            case when coalesce(p.raw_values ->> 'c4','') ~ '^\s*[0-9]+(\.[0-9]+)?\s*%'
                 then substring(p.raw_values ->> 'c4' from '^\s*([0-9]+(\.[0-9]+)?)\s*%')::numeric / 100 end,
            case when coalesce(p.raw_values ->> 'c5','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c5')::numeric) between 0.001 and 1
                 then (p.raw_values ->> 'c5')::numeric end,
            case when coalesce(p.raw_values ->> 'c5','') ~ '^\s*[0-9]+(\.[0-9]+)?\s*%'
                 then substring(p.raw_values ->> 'c5' from '^\s*([0-9]+(\.[0-9]+)?)\s*%')::numeric / 100 end,
            case when coalesce(p.raw_values ->> 'c6','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c6')::numeric) between 0.001 and 1
                 then (p.raw_values ->> 'c6')::numeric end
            ,
            case when coalesce(p.raw_values ->> 'c6','') ~ '^\s*[0-9]+(\.[0-9]+)?\s*%'
                 then substring(p.raw_values ->> 'c6' from '^\s*([0-9]+(\.[0-9]+)?)\s*%')::numeric / 100 end
        ) as raw_due_fraction,
        coalesce(
            case when coalesce(p.raw_values ->> 'c7','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c7')::numeric) >= 1000
                 then (p.raw_values ->> 'c7')::numeric end,
            case when coalesce(p.raw_values ->> 'c9','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c9')::numeric) >= 1000
                 then (p.raw_values ->> 'c9')::numeric end,
            case when coalesce(p.raw_values ->> 'c6','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c6')::numeric) >= 1000
                 then (p.raw_values ->> 'c6')::numeric end,
            case when coalesce(p.raw_values ->> 'c8','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c8')::numeric) >= 1000
                 then (p.raw_values ->> 'c8')::numeric end,
            case when coalesce(p.raw_values ->> 'c5','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                      and abs((p.raw_values ->> 'c5')::numeric) >= 1000
                 then (p.raw_values ->> 'c5')::numeric end
        ) as raw_base_amount
    from public.effective_payment_plan_rows p
), unit_basis as (
    select p.unit_id,
        percentile_cont(0.5) within group (order by p.raw_base_amount / p.raw_due_fraction)::numeric
            as inferred_sales_basis
    from parsed p
    where p.source_kind = 'imported_excel'
      and p.raw_due_fraction is not null
      and p.raw_base_amount is not null
      and coalesce(p.raw_values ->> 'c5', '') !~ '\+'
      and coalesce(p.milestone_raw, '') !~* 'possession'
    group by p.unit_id
), resolved as (
    select p.*,
        coalesce(p.due_percent, p.raw_due_fraction * 100)::numeric(8,4) as resolved_due_percent,
        coalesce(
            p.base_amount,
            case when p.source_kind <> 'imported_excel' then p.due_amount end,
            p.raw_base_amount,
            case when p.raw_due_fraction is not null and b.inferred_sales_basis is not null
                 then round(p.raw_due_fraction * b.inferred_sales_basis, 2) end,
            case when p.raw_due_fraction is not null
                       and u.area_bba_sq_ft is not null and u.price_psf is not null
                 then round(p.raw_due_fraction * u.area_bba_sq_ft * u.price_psf, 2) end
        )::numeric(14,2) as resolved_base_amount,
        case when p.source_kind <> 'imported_excel' then p.service_tax_amount end::numeric(14,2)
            as resolved_service_tax_amount,
        case when p.source_kind <> 'imported_excel' then p.gst_percent end::numeric(8,4)
            as resolved_gst_percent,
        case when p.source_kind <> 'imported_excel' then p.gst_amount end::numeric(14,2)
            as resolved_gst_amount,
        case when p.source_kind <> 'imported_excel' then p.due_amount end::numeric(14,2)
            as resolved_total_amount,
        case
            when p.due_percent is not null then 'normalized'
            when p.raw_due_fraction is not null then 'raw_evidence'
            else 'unresolved'
        end::text as percent_source,
        case
            when p.base_amount is not null then 'normalized_base'
            when p.source_kind <> 'imported_excel' and p.due_amount is not null then 'normalized_total'
            when p.raw_base_amount is not null then 'raw_evidence'
            when p.raw_due_fraction is not null and b.inferred_sales_basis is not null then 'derived_unit_basis'
            when p.raw_due_fraction is not null
                 and u.area_bba_sq_ft is not null and u.price_psf is not null then 'derived_area_price'
            else 'unresolved'
        end::text as amount_source
    from parsed p
    left join unit_basis b on b.unit_id = p.unit_id
    left join public.units u on u.unit_id = p.unit_id and p.source_kind = 'imported_excel'
)
select r.*,
    (r.resolved_due_percent is null
     or r.resolved_base_amount is null
     or r.amount_source in ('derived_unit_basis','derived_area_price','unresolved')) as requires_review
from resolved r
where crm_private.has_app_role(array['admin','management','crm_staff','accounts']);

revoke all on table public.document_payment_plan_rows from public, anon, authenticated;
grant select on table public.document_payment_plan_rows to authenticated;

comment on view public.document_payment_plan_rows is
    'Document-only payment-plan normalization over immutable evidence. Raw cell recovery and derived fallbacks are labelled; imported rows are never updated.';

create or replace view public.document_generator_candidates
with (security_invoker = true)
as
select
    c.trigger_key, c.unit_id, c.tower, c.floor_raw, c.milestone_id, c.milestone_label,
    c.payment_plan_source_kind, c.payment_plan_row_id, c.payment_plan_milestone_raw,
    p.resolved_due_percent as due_percent,
    p.resolved_base_amount as due_amount,
    c.construction_progress_version_id, c.construction_completed_at, c.became_eligible_at,
    c.disposition_status, d.id as demand_case_id, d.workflow_status as demand_status,
    gd.id as generated_document_id, gdv.lifecycle_state as document_state,
    case
        when c.disposition_status='withdrawn' then 'withdrawn'
        when gdv.lifecycle_state='draft' then 'continue_draft'
        when gdv.lifecycle_state='pending_approval' then 'awaiting_approval'
        when gdv.lifecycle_state='approved' then 'issue'
        when gdv.lifecycle_state='issued' then 'view_issued'
        else 'generate_demand'
    end::text as next_action
from public.collection_construction_trigger_workspace c
left join public.document_payment_plan_rows p
    on p.id = c.payment_plan_row_id and p.source_kind = c.payment_plan_source_kind
left join public.operational_demand_cases d on d.trigger_key=c.trigger_key
left join public.generated_documents gd on gd.demand_case_id=d.id and gd.document_type='demand_letter'
left join public.generated_document_versions gdv on gdv.document_id=gd.id and gdv.version_status='active'
where crm_private.has_app_role(array['admin','management','crm_staff','accounts']);

create or replace view public.document_generator_context
with (security_invoker = true)
as
select c.*, cr.name_masked as customer_name_masked, cr.city_raw as customer_city,
    (
        select v.id
        from public.document_template_versions v
        join public.document_templates t on t.id = v.template_id
        where t.document_type = 'demand_letter' and v.version_status = 'development'
        order by v.version_no desc
        limit 1
    ) as development_template_version_id,
    true as development_only,
    'SOURCE-DERIVED CANDIDATE - NOT AN APPROVED LETTER'::text as preview_notice,
    greatest(coalesce(calculation.gross_due, 0) - coalesce(current_plan.resolved_base_amount, 0)
        - coalesce(receipts.received_amount, 0), 0)::numeric(14,2) as previous_unpaid_candidate,
    greatest(coalesce(calculation.gross_due, 0) - coalesce(receipts.received_amount, 0), 0)::numeric(14,2)
        as candidate_net_demand,
    (coalesce(calculation.unresolved_rows, 0) > 0
     or coalesce(calculation.review_rows, 0) > 0
     or calculation.summary_reconciled is not true) as calculation_review_required
from public.document_generator_candidates c
left join public.customer_redactions cr on cr.unit_id = c.unit_id
left join public.document_payment_plan_rows current_plan
    on current_plan.id = c.payment_plan_row_id and current_plan.source_kind = c.payment_plan_source_kind
left join public.units u on u.unit_id = c.unit_id and c.payment_plan_source_kind = 'imported_excel'
left join lateral (
    select
        case
            when c.payment_plan_source_kind='imported_excel' and u.total_due_with_tax is not null
                then u.total_due_with_tax
            else sum(coalesce(p.resolved_total_amount, p.resolved_base_amount, 0))
        end::numeric(14,2) as gross_due,
        count(*) filter (where p.resolved_due_percent is null or p.resolved_base_amount is null) as unresolved_rows,
        count(*) filter (where p.requires_review) as review_rows,
        (c.payment_plan_source_kind <> 'imported_excel' or u.total_due_with_tax is not null)
            as summary_reconciled
    from public.document_payment_plan_rows p
    where p.unit_id = c.unit_id and p.sequence_no <= current_plan.sequence_no
) calculation on true
left join lateral (
    select sum(greatest(coalesce(r.total_received_amount, r.credit_amount, 0), 0)) as received_amount
    from public.effective_receipt_rows r where r.unit_id = c.unit_id
) receipts on true
where crm_private.has_app_role(array['admin','management','crm_staff']);

revoke all on table public.document_generator_candidates, public.document_generator_context
    from public, anon, authenticated;
grant select on table public.document_generator_candidates, public.document_generator_context
    to authenticated;

create or replace function public.get_document_generation_autofill(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_trigger_key text := nullif(trim(request ->> 'trigger_key'), '');
    source_row record;
    customer_row record;
    unit_row record;
    current_plan record;
    plan_rows jsonb := '[]'::jsonb;
    current_sequence integer;
    summary_sequence integer;
    summary_target_percent numeric;
    summary_base_total numeric(14,2);
    inferred_summary_base numeric(14,2);
    ledger_base_total numeric(14,2);
    ledger_positive_tax_total numeric(14,2);
    ledger_due_total numeric(14,2);
    financial_base_source text;
    summary_effective_rate numeric(10,4);
    ledger_effective_rate numeric(10,4);
    inferred_effective_rate numeric(10,4);
    plan_base_total numeric(14,2) := 0;
    plan_percent_total numeric(14,4) := 0;
    explicit_total numeric(14,2) := 0;
    unresolved_count integer := 0;
    review_count integer := 0;
    receipt_count integer := 0;
    receipt_rows_total numeric(14,2) := 0;
    received_total numeric(14,2) := 0;
    tax_rate numeric(8,4);
    tax_source text;
    tax_total numeric(14,2);
    gross_tax_rate numeric(8,4);
    gross_tax_source text;
    gross_tax_total numeric(14,2);
    gross_total numeric(14,2);
    cumulative_due_after_credit numeric(14,2);
    input_credit_rate numeric(8,4);
    input_credit_total numeric(14,2);
    received_base numeric(14,2);
    received_tax numeric(14,2);
    current_total numeric(14,2);
    previous_unpaid numeric(14,2);
    candidate_net numeric(14,2);
    advance_credit numeric(14,2);
    financial_status text;
    financial_messages jsonb;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can load document autofill data';
    end if;
    if request is null or jsonb_typeof(request) <> 'object' or target_trigger_key is null then
        raise exception 'A JSON request with trigger_key is required';
    end if;

    select c.* into source_row
    from public.document_generator_context c
    where c.trigger_key = target_trigger_key;
    if source_row.trigger_key is null then raise exception 'Document generation source is not available'; end if;

    select p.* into current_plan
    from public.document_payment_plan_rows p
    where p.id = source_row.payment_plan_row_id
      and p.source_kind = source_row.payment_plan_source_kind;
    if current_plan.id is null then raise exception 'The linked payment-plan row is unavailable'; end if;
    current_sequence := current_plan.sequence_no;

    select person.* into customer_row
    from (
        select coalesce(e.name_raw,c.name_raw) as name_raw,
               coalesce(e.mobile_raw,c.mobile_raw) as mobile_raw,
               coalesce(e.address_raw,c.address_raw) as address_raw,
               coalesce(e.city_raw,c.city_raw) as city_raw, 1 as source_order
        from public.customers c
        left join public.customer_field_edits e on e.unit_id=c.unit_id
        where c.unit_id=source_row.unit_id
        union all
        select oc.name_raw,oc.mobile_raw,oc.address_raw,oc.city_raw,2
        from public.operational_booking_customers oc
        join public.operational_bookings ob on ob.id=oc.booking_id
        where oc.unit_id=source_row.unit_id and oc.applicant_kind='primary' and ob.workflow_status='active'
    ) person order by person.source_order limit 1;

    select u.* into unit_row from public.units u where u.unit_id = source_row.unit_id;

    select coalesce(sum(p.resolved_base_amount),0),
           coalesce(sum(p.resolved_due_percent),0),
           coalesce(sum(coalesce(p.resolved_total_amount,p.resolved_base_amount)),0),
           count(*) filter (where p.resolved_due_percent is null or p.resolved_base_amount is null),
           count(*) filter (where p.requires_review)
    into plan_base_total, plan_percent_total, explicit_total, unresolved_count, review_count
    from public.document_payment_plan_rows p
    where p.unit_id=source_row.unit_id and p.sequence_no <= current_sequence;

    if source_row.payment_plan_source_kind <> 'imported_excel' then
        gross_total := explicit_total;
        tax_total := greatest(gross_total - plan_base_total, 0);
        tax_rate := case when plan_base_total > 0 then round(tax_total / plan_base_total * 100, 4) end;
        tax_source := 'operational_payment_plan';
        gross_tax_rate := tax_rate;
        gross_tax_source := 'operational_payment_plan';
        gross_tax_total := tax_total;
        cumulative_due_after_credit := gross_total;
        input_credit_rate := 0;
        input_credit_total := 0;
    else
        summary_target_percent := case when abs(coalesce(unit_row.bsp_due_pct,0)) <= 1
            then coalesce(unit_row.bsp_due_pct,0) * 100 else unit_row.bsp_due_pct end;
        with running as (
            select p.sequence_no,
                sum(coalesce(p.resolved_due_percent,0)) over (order by p.sequence_no) as running_percent
            from public.document_payment_plan_rows p
            where p.unit_id = source_row.unit_id
        )
        select r.sequence_no into summary_sequence
        from running r
        where r.running_percent >= summary_target_percent - 0.05
        order by r.sequence_no limit 1;

        if summary_sequence is not null then
            select sum(p.resolved_base_amount) into summary_base_total
            from public.document_payment_plan_rows p
            where p.unit_id=source_row.unit_id and p.sequence_no <= summary_sequence;
        end if;

        select
            round((percentile_cont(0.5) within group (
                order by p.resolved_base_amount / (p.resolved_due_percent / 100)
            ))::numeric * summary_target_percent / 100, 2)
        into inferred_summary_base
        from public.document_payment_plan_rows p
        where p.unit_id=source_row.unit_id
          and p.resolved_base_amount > 0 and p.resolved_due_percent > 0
          and coalesce(p.milestone_raw,'') !~* 'possession'
          and coalesce(p.raw_values ->> 'c5','') !~ '\+';

        select
            sum(case when coalesce(d.raw_values ->> 'c2','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                     then (d.raw_values ->> 'c2')::numeric else 0 end),
            sum(
                case when coalesce(d.raw_values ->> 'c3','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                     then greatest((d.raw_values ->> 'c3')::numeric,0) else 0 end
                + case when coalesce(d.raw_values ->> 'c4','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                       then greatest((d.raw_values ->> 'c4')::numeric,0) else 0 end
            ),
            sum(coalesce(d.demand_amount,0))
        into ledger_base_total,ledger_positive_tax_total,ledger_due_total
        from public.demand_lines d where d.unit_id=source_row.unit_id;

        select round(tax_component / base_component * 100,4), 'latest_positive_basic_demand'
        into gross_tax_rate,gross_tax_source
        from (
            select
                case when coalesce(d.raw_values ->> 'c2','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                     then (d.raw_values ->> 'c2')::numeric end as base_component,
                coalesce(
                    case when coalesce(d.raw_values ->> 'c4','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                         then (d.raw_values ->> 'c4')::numeric end,
                    case when coalesce(d.raw_values ->> 'c3','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
                         then (d.raw_values ->> 'c3')::numeric end
                ) as tax_component
            from public.demand_lines d
            where d.unit_id=source_row.unit_id
              and upper(coalesce(d.section_raw,''))='BASIC'
              and coalesce(d.raw_values ->> 'c2','') ~ '^[-+]?[0-9]*\.?[0-9]+$'
              and (d.raw_values ->> 'c2')::numeric > 0
            order by d.demand_date desc nulls last,d.source_row desc
            limit 1
        ) latest_tax
        where base_component > 0 and tax_component >= 0;

        if gross_tax_rate is not null and (gross_tax_rate < 0 or gross_tax_rate > 18.01) then
            gross_tax_rate := null;
            gross_tax_source := null;
        end if;

        cumulative_due_after_credit := coalesce(unit_row.total_due_with_tax,ledger_due_total);

        summary_effective_rate := case when summary_base_total > 0
            then round((cumulative_due_after_credit/summary_base_total-1)*100,4) end;
        ledger_effective_rate := case when ledger_base_total > 0
            then round((cumulative_due_after_credit/ledger_base_total-1)*100,4) end;
        inferred_effective_rate := case when inferred_summary_base > 0
            then round((cumulative_due_after_credit/inferred_summary_base-1)*100,4) end;

        if (cumulative_due_after_credit is not null and summary_base_total > 0
           and summary_effective_rate >= -0.05
           and summary_effective_rate <= coalesce(gross_tax_rate,18)+0.05) then
            plan_base_total := summary_base_total;
            financial_base_source := 'payment_plan_summary_reconciled';
        elsif (cumulative_due_after_credit is not null and ledger_base_total > 0
           and ledger_effective_rate >= -0.05
           and ledger_effective_rate <= coalesce(gross_tax_rate,18)+0.05) then
            plan_base_total := ledger_base_total;
            financial_base_source := 'imported_demand_ledger_reconciled';
        elsif (cumulative_due_after_credit is not null and inferred_summary_base > 0
           and inferred_effective_rate >= -0.05
           and inferred_effective_rate <= coalesce(gross_tax_rate,18)+0.05) then
            plan_base_total := inferred_summary_base;
            financial_base_source := 'payment_plan_basis_summary_fallback';
            review_count := review_count + 1;
        elsif cumulative_due_after_credit is not null then
            plan_base_total := cumulative_due_after_credit;
            financial_base_source := 'unit_summary_total_only';
            review_count := review_count + 1;
        end if;

        if cumulative_due_after_credit is not null and plan_base_total > 0 then
            tax_total := cumulative_due_after_credit-plan_base_total;
            tax_rate := round(tax_total/plan_base_total*100,4);
            tax_source := financial_base_source;
            if gross_tax_rate is null or gross_tax_rate < greatest(tax_rate,0) then
                gross_tax_rate := greatest(tax_rate,0);
                gross_tax_source := 'effective_rate_fallback_review_required';
                review_count := review_count + 1;
            end if;
            gross_tax_total := round(plan_base_total * gross_tax_rate / 100,2);
            gross_total := plan_base_total + gross_tax_total;
            input_credit_total := greatest(gross_total-cumulative_due_after_credit,0);
            input_credit_rate := greatest(gross_tax_rate-tax_rate,0);
        end if;
    end if;

    select count(*), coalesce(sum(greatest(coalesce(r.total_received_amount,r.credit_amount,0),0)),0)
    into receipt_count, receipt_rows_total
    from public.effective_receipt_rows r where r.unit_id=source_row.unit_id;
    received_total := case when receipt_count > 0 then receipt_rows_total
        else coalesce(unit_row.amount_received_with_tax,0) end;
    received_base := case when tax_rate is not null then round(received_total / (1 + tax_rate/100),2) end;
    received_tax := case when received_base is not null then received_total - received_base end;
    candidate_net := case when cumulative_due_after_credit is not null
        then greatest(cumulative_due_after_credit-received_total,0) end;
    advance_credit := case when cumulative_due_after_credit is not null
        then greatest(received_total-cumulative_due_after_credit,0) end;

    current_total := case when current_plan.resolved_base_amount is not null and tax_rate is not null
        then round(current_plan.resolved_base_amount * (1 + tax_rate/100),2)
        else current_plan.resolved_total_amount end;
    previous_unpaid := case when cumulative_due_after_credit is not null then
        greatest(cumulative_due_after_credit - coalesce(current_total,0) - received_total,0) end;

    financial_status := case
        when plan_base_total <= 0 or cumulative_due_after_credit is null or tax_rate is null then 'blocked'
        when unresolved_count > 0 or review_count > 0 or gross_total is null or gross_tax_rate is null then 'review_required'
        else 'ready'
    end;
    financial_messages := to_jsonb(array_remove(array[
        case when unresolved_count > 0 then unresolved_count || ' selected payment-plan row(s) could not be resolved; the final amount still comes from preserved cumulative financial evidence.' end,
        case when tax_rate is null then 'GST could not be reconciled to the existing unit summary.' end,
        case when gross_tax_rate is null then 'Gross GST could not be recovered from existing demand tax columns.' end,
        case when review_count > 0 then review_count || ' amount(s) use a labelled derived fallback and require review.' end,
        case when receipt_count = 0 and coalesce(unit_row.amount_received_with_tax,0) > 0
             then 'Receipt total uses the unit summary because no receipt rows were available.' end
    ]::text[], null));

    select coalesce(jsonb_agg(jsonb_build_object(
        'sequence_no',p.sequence_no,
        'milestone',p.milestone_raw,
        'due_percent',p.resolved_due_percent,
        'base_amount',p.resolved_base_amount,
        'sgst_amount',case when gross_tax_rate is not null then round(p.resolved_base_amount*gross_tax_rate/200,2) end,
        'cgst_amount',case when gross_tax_rate is not null then round(p.resolved_base_amount*gross_tax_rate/200,2) end,
        'tax_amount',case when gross_tax_rate is not null then round(p.resolved_base_amount*gross_tax_rate/100,2) end,
        'total_amount',case when gross_tax_rate is not null then round(p.resolved_base_amount*(1+gross_tax_rate/100),2)
                            else p.resolved_total_amount end,
        'percent_source',p.percent_source,
        'amount_source',p.amount_source,
        'requires_review',p.requires_review
    ) order by p.sequence_no),'[]'::jsonb) into plan_rows
    from public.document_payment_plan_rows p
    where p.unit_id=source_row.unit_id and p.sequence_no <= current_sequence;

    return jsonb_build_object(
        'trigger_key',source_row.trigger_key,'unit_id',source_row.unit_id,'tower',source_row.tower,
        'floor',source_row.floor_raw,'milestone',source_row.payment_plan_milestone_raw,
        'due_percent',current_plan.resolved_due_percent,'current_due_amount',current_total,
        'previous_unpaid_candidate',previous_unpaid,'candidate_net_demand',candidate_net,
        'customer',jsonb_build_object('name',customer_row.name_raw,'mobile',customer_row.mobile_raw,
            'address',customer_row.address_raw,'city',customer_row.city_raw),
        'payment_plan_rows',plan_rows,'received_total',received_total,
        'financial_summary',jsonb_build_object(
            'status',financial_status,'messages',financial_messages,
            'base_due_total',plan_base_total,'tax_rate_percent',tax_rate,
            'sgst_rate_percent',case when gross_tax_rate is not null then gross_tax_rate/2 end,
            'cgst_rate_percent',case when gross_tax_rate is not null then gross_tax_rate/2 end,
            'gross_tax_rate_percent',gross_tax_rate,
            'gross_tax_total',gross_tax_total,'gross_due_total',gross_total,
            'observed_ledger_positive_tax_total',ledger_positive_tax_total,
            'effective_tax_total',tax_total,
            'cumulative_due_after_credit',cumulative_due_after_credit,
            'input_credit_rate_percent',input_credit_rate,
            'input_credit_total',input_credit_total,
            'received_base',received_base,
            'received_sgst',case when received_tax is not null then received_tax/2 end,
            'received_cgst',case when received_tax is not null then received_tax/2 end,
            'received_total',received_total,'net_base',case when gross_total is not null then greatest(plan_base_total-coalesce(received_base,0),0) end,
            'net_sgst',case when tax_total is not null then greatest(tax_total/2-coalesce(received_tax,0)/2,0) end,
            'net_cgst',case when tax_total is not null then greatest(tax_total/2-coalesce(received_tax,0)/2,0) end,
            'net_amount',candidate_net,'advance_credit',advance_credit,
            'interest',0,'tax_source',tax_source,'gross_tax_source',gross_tax_source,
            'financial_base_source',financial_base_source,
            'receipt_source',case when receipt_count>0 then 'receipt_rows' else 'unit_summary' end
        ),
        'defaults',jsonb_build_object(
            'project_name','Kumar Imperial Greens',
            'project_address','Plot No. GH-01B, Sector-16, Noida Extn. Greater Noida (West), U.P.',
            'crm_phone','9811914750','payment_days','7','payment_days_words','Seven','salutation','Sir'),
        'development_only',true,
        'preview_notice','DRAFT DOCX - SOURCE-DERIVED CANDIDATE - NOT FOR ISSUE'
    );
end;
$$;

revoke all on function public.get_document_generation_autofill(jsonb) from public, anon, authenticated;
grant execute on function public.get_document_generation_autofill(jsonb) to authenticated;

update public.document_template_versions
set version_status = 'superseded'
where template_id = '10000000-0000-4000-8000-000000000001'
  and version_status = 'development';

insert into public.document_template_versions (
    template_id, version_no, version_status, template_file_reference, template_checksum,
    placeholder_schema, numbering_configuration, calculation_configuration,
    approval_policy, reminder_configuration, is_development_placeholder
) values (
    '10000000-0000-4000-8000-000000000001', 2, 'development',
    'docs/document-generator/templates/demand-letter-template-v2.docx',
    '3aa75c96c609a611a0d9668c9133c408448b8eb617198f403ef288e8211dd305',
    '{"development_only":true,"mapping":"docs/document-generator/templates/placeholder-mapping.md","dynamic_payment_plan_particulars":true,"dynamic_gst_labels":true,"bank_selection":"versioned_required"}'::jsonb,
    '{"blocked":true}'::jsonb,
    '{"mode":"cumulative_tax_inclusive_due_less_receipts","interest_enabled":false,"missing_financial_data":"block_generation","source_recovery":"labelled_read_model"}'::jsonb,
    'approval_required',
    '{"days_after_issue":10,"next_stage":"reminder_1","requires_positive_balance":true,"issuance_blocked":true}'::jsonb,
    true
);

create or replace function public.create_demand_draft(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_trigger_key text := nullif(trim(request ->> 'trigger_key'), '');
    candidate record;
    autofill jsonb;
    demand_id uuid;
    document_id uuid;
    version_id uuid;
    existing_id uuid;
    template_id uuid;
    constants_id uuid;
    next_sequence integer;
    requested_values jsonb := coalesce(request -> 'final_values', '{}'::jsonb);
    requested_overrides jsonb := coalesce(request -> 'override_map', '{}'::jsonb);
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can create demand drafts';
    end if;
    if request is null or jsonb_typeof(request) <> 'object' or target_trigger_key is null then
        raise exception 'A JSON request with trigger_key is required';
    end if;
    if jsonb_typeof(requested_values) <> 'object' or jsonb_typeof(requested_overrides) <> 'object' then
        raise exception 'final_values and override_map must be objects';
    end if;

    select gd.id into existing_id from public.generated_documents gd
    where gd.source_trigger_key = target_trigger_key and gd.document_type = 'demand_letter';
    if existing_id is not null then
        return jsonb_build_object('result','existing','document_id',existing_id);
    end if;

    select c.* into candidate from public.document_generator_candidates c
    where c.trigger_key = target_trigger_key and c.disposition_status <> 'withdrawn';
    if candidate.trigger_key is null then raise exception 'Eligible demand trigger does not exist'; end if;
    autofill := public.get_document_generation_autofill(jsonb_build_object('trigger_key',target_trigger_key));
    if autofill #>> '{financial_summary,status}' = 'blocked' then
        raise exception 'Demand calculation is blocked because source financial data could not be resolved';
    end if;

    select v.id into template_id
    from public.document_template_versions v
    join public.document_templates t on t.id = v.template_id
    where t.document_type='demand_letter' and v.version_status='development'
    order by v.version_no desc limit 1;
    if template_id is null then raise exception 'A current development demand template is unavailable'; end if;

    select v.id into constants_id
    from public.document_generation_constant_versions v
    where v.configuration_key='dev_preview_only' and v.version_status='development'
    order by v.version_no desc limit 1;
    if constants_id is null then raise exception 'Current development document constants are unavailable'; end if;

    select coalesce(max(d.demand_sequence),0)+1 into next_sequence
    from public.operational_demand_cases d where d.unit_id=candidate.unit_id;
    insert into public.operational_demand_cases (
        unit_id,trigger_key,payment_plan_source_kind,payment_plan_row_id,
        construction_progress_version_id,demand_sequence,calculation_mode,
        workflow_status,created_by,updated_by
    ) values (
        candidate.unit_id,candidate.trigger_key,candidate.payment_plan_source_kind,
        candidate.payment_plan_row_id,candidate.construction_progress_version_id,
        next_sequence,'milestone_plus_previous_unpaid','drafting',acting_user,acting_user
    ) returning id into demand_id;

    insert into public.generated_documents (
        unit_id,document_type,demand_case_id,source_trigger_key,
        payment_plan_source_kind,payment_plan_row_id,created_by
    ) values (
        candidate.unit_id,'demand_letter',demand_id,candidate.trigger_key,
        candidate.payment_plan_source_kind,candidate.payment_plan_row_id,acting_user
    ) returning id into document_id;

    insert into public.generated_document_versions (
        document_id,unit_id,version_no,lifecycle_state,template_version_id,
        constants_version_id,source_snapshot,final_values,override_map,validation_state,
        validation_messages,calculation_snapshot,is_development_preview,created_by
    ) values (
        document_id,candidate.unit_id,1,'draft',template_id,
        constants_id,
        jsonb_build_object(
            'trigger_key',candidate.trigger_key,'unit_id',candidate.unit_id,'tower',candidate.tower,
            'milestone_label',candidate.milestone_label,
            'payment_plan_milestone_raw',candidate.payment_plan_milestone_raw,
            'construction_progress_version_id',candidate.construction_progress_version_id,
            'construction_completed_at',candidate.construction_completed_at,
            'financial_evidence',autofill -> 'financial_summary','development_only',true
        ),
        requested_values,requested_overrides,'warnings',
        '["Draft DOCX is for internal review only.","Financial values were recovered from labelled immutable evidence; interest is excluded and issuance remains blocked."]'::jsonb,
        autofill -> 'financial_summary',true,acting_user
    ) returning id into version_id;

    insert into public.operational_demand_events (
        demand_case_id,unit_id,generated_document_id,generated_document_version_id,
        event_type,event_reason,evidence_snapshot,actor_user_id
    ) values (
        demand_id,candidate.unit_id,document_id,version_id,'draft_created',
        'Development demand draft created from reconciled source evidence.',
        jsonb_build_object('trigger_key',candidate.trigger_key,'calculation',autofill -> 'financial_summary'),acting_user
    );
    return jsonb_build_object('result','created','demand_case_id',demand_id,
        'document_id',document_id,'version_id',version_id,'version_no',1);
end;
$$;

revoke all on function public.create_demand_draft(jsonb) from public, anon, authenticated;
grant execute on function public.create_demand_draft(jsonb) to authenticated;

create or replace function public.save_generated_document_draft(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_document_id uuid;
    current_version public.generated_document_versions%rowtype;
    document_row public.generated_documents%rowtype;
    next_version_id uuid;
    next_values jsonb := request -> 'final_values';
    next_overrides jsonb := coalesce(request -> 'override_map', '{}'::jsonb);
    next_source_snapshot jsonb;
    next_calculation_snapshot jsonb;
    next_template_id uuid;
    reconciled_autofill jsonb;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can edit document drafts';
    end if;
    begin target_document_id := (request ->> 'document_id')::uuid;
    exception when others then raise exception 'document_id must be a valid uuid'; end;
    if jsonb_typeof(next_values) <> 'object' or jsonb_typeof(next_overrides) <> 'object' then
        raise exception 'final_values and override_map must be objects';
    end if;

    select v.* into current_version from public.generated_document_versions v
    where v.document_id=target_document_id and v.version_status='active' for update;
    if current_version.id is null then raise exception 'Generated document does not exist'; end if;
    if current_version.lifecycle_state not in ('draft','rejected') then
        raise exception 'Only draft or rejected documents can be edited';
    end if;
    select gd.* into document_row from public.generated_documents gd where gd.id=target_document_id;

    next_source_snapshot := current_version.source_snapshot;
    next_calculation_snapshot := current_version.calculation_snapshot;
    next_template_id := current_version.template_version_id;
    if document_row.document_type='demand_letter' and document_row.source_trigger_key is not null then
        reconciled_autofill := public.get_document_generation_autofill(
            jsonb_build_object('trigger_key',document_row.source_trigger_key)
        );
        if reconciled_autofill #>> '{financial_summary,status}' = 'blocked' then
            raise exception 'Demand calculation is blocked because source financial data could not be resolved';
        end if;
        next_source_snapshot := current_version.source_snapshot || jsonb_build_object(
            'financial_evidence',reconciled_autofill -> 'financial_summary',
            'financial_evidence_reconciled_at',now(),
            'development_only',true
        );
        next_calculation_snapshot := reconciled_autofill -> 'financial_summary';
        select v.id into next_template_id
        from public.document_template_versions v
        join public.document_templates t on t.id=v.template_id
        where t.document_type='demand_letter' and v.version_status='development'
        order by v.version_no desc limit 1;
        if next_template_id is null then raise exception 'A current development demand template is unavailable'; end if;
    end if;

    if current_version.final_values=next_values
       and current_version.override_map=next_overrides
       and current_version.calculation_snapshot=next_calculation_snapshot
       and current_version.template_version_id=next_template_id then
        return jsonb_build_object('result','unchanged','document_id',target_document_id,
            'version_id',current_version.id,'version_no',current_version.version_no);
    end if;

    update public.generated_document_versions set version_status='superseded',superseded_at=now()
    where id=current_version.id;
    insert into public.generated_document_versions (
        document_id,unit_id,version_no,lifecycle_state,supersedes_version_id,
        template_version_id,constants_version_id,source_snapshot,final_values,
        override_map,validation_state,validation_messages,calculation_snapshot,
        is_development_preview,created_by
    ) values (
        current_version.document_id,current_version.unit_id,current_version.version_no+1,
        'draft',current_version.id,next_template_id,current_version.constants_version_id,
        next_source_snapshot,next_values,next_overrides,'warnings',
        '["Draft DOCX is for internal review only.","Financial snapshot was reconciled from labelled immutable evidence; interest is excluded and issuance remains blocked."]'::jsonb,
        next_calculation_snapshot,true,acting_user
    ) returning id into next_version_id;

    update public.operational_demand_cases d set updated_by=acting_user,updated_at=now()
    from public.generated_documents gd where gd.id=target_document_id and d.id=gd.demand_case_id;
    insert into public.operational_demand_events (
        demand_case_id,unit_id,generated_document_id,generated_document_version_id,
        event_type,evidence_snapshot,actor_user_id
    ) select gd.demand_case_id,gd.unit_id,gd.id,next_version_id,'draft_updated',
        jsonb_build_object('supersedes_version_id',current_version.id,
            'calculation',next_calculation_snapshot),acting_user
    from public.generated_documents gd
    where gd.id=target_document_id and gd.demand_case_id is not null;
    return jsonb_build_object('result','updated','document_id',target_document_id,
        'version_id',next_version_id,'version_no',current_version.version_no+1);
end;
$$;

revoke all on function public.save_generated_document_draft(jsonb) from public, anon, authenticated;
grant execute on function public.save_generated_document_draft(jsonb) to authenticated;

comment on function public.get_document_generation_autofill(jsonb) is
    'Role-guarded document autofill that reconciles immutable payment-plan, unit-summary, and receipt evidence and blocks unresolved financial drafts.';
comment on function public.create_demand_draft(jsonb) is
    'Creates a development demand draft only from a non-blocked reconciled financial snapshot; imported evidence remains unchanged.';
comment on function public.save_generated_document_draft(jsonb) is
    'Versions editable drafts and refreshes demand financial/template snapshots from guarded immutable evidence without mutating imported records.';
