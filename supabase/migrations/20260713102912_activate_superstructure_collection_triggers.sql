-- Controlled Collection trigger activation for one-to-one Superstructure completion milestones.
-- Raw imported payment-plan values remain unchanged and are exposed as evidence for UI normalization.

create or replace view public.construction_collection_trigger_candidates
with (security_invoker = true)
as
select
    md5(concat_ws(':', l.id::text, pv.id::text)) as trigger_key,
    l.unit_id,
    u.tower,
    u.floor_raw,
    lv.milestone_id,
    m.code as milestone_code,
    mv.label as milestone_label,
    l.payment_plan_source_kind,
    l.payment_plan_row_id,
    pp.milestone_raw as payment_plan_milestone_raw,
    pp.due_percent,
    pp.due_amount,
    pv.id as construction_progress_version_id,
    pv.effective_at as construction_completed_at,
    pv.created_at as became_eligible_at,
    pp.raw_values as payment_plan_raw_values
from public.construction_payment_plan_links l
join public.construction_payment_plan_link_versions lv
    on lv.link_id = l.id
   and lv.version_status = 'active'
   and lv.review_status = 'approved'
join public.construction_milestones m on m.id = lv.milestone_id
join public.construction_milestone_versions mv
    on mv.milestone_id = m.id
   and mv.version_status = 'active'
   and mv.is_active
   and mv.collection_relevant
join public.construction_unit_progress p
    on p.milestone_id = lv.milestone_id
   and p.unit_id = l.unit_id
join public.construction_unit_progress_versions pv
    on pv.progress_id = p.id
   and pv.version_status = 'active'
   and pv.progress_status = 'completed'
join public.effective_payment_plan_rows pp
    on pp.id = l.payment_plan_row_id
   and pp.unit_id = l.unit_id
   and pp.source_kind = l.payment_plan_source_kind
join public.effective_units u on u.unit_id = l.unit_id
where crm_private.can_view_construction();

create or replace view public.collection_construction_trigger_workspace
with (security_invoker = true)
as
select
    c.trigger_key,
    c.unit_id,
    c.tower,
    c.floor_raw,
    c.milestone_id,
    c.milestone_code,
    c.milestone_label,
    c.payment_plan_source_kind,
    c.payment_plan_row_id,
    c.payment_plan_milestone_raw,
    c.due_percent,
    c.due_amount,
    c.construction_progress_version_id,
    c.construction_completed_at,
    c.became_eligible_at,
    coalesce(v.disposition_status, 'pending')::text as disposition_status,
    v.disposition_note,
    v.version_no as disposition_version_no,
    v.created_at as disposition_at,
    v.created_by as disposition_by,
    coalesce(nullif(p.display_name, ''), p.email, v.created_by::text) as disposition_by_name,
    l.current_status_raw,
    l.status_bucket,
    l.funding_raw,
    l.funding_bucket,
    coalesce(contact.customer_display_name, cr.name_masked) as customer_display_name,
    cr.name_masked as customer_name_masked,
    cr.city_raw as customer_city,
    contact.customer_mobile_raw,
    contact.customer_email_raw,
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
    l.source_file,
    l.source_sheet,
    l.source_row,
    c.payment_plan_raw_values
from public.construction_collection_trigger_candidates c
join public.ledger_unit_summaries l on l.unit_id = c.unit_id
left join public.collection_construction_trigger_disposition_versions v
    on v.trigger_key = c.trigger_key
   and v.version_status = 'active'
left join public.app_profiles p on p.user_id = v.created_by
left join public.customer_redactions cr on cr.unit_id = c.unit_id
left join lateral crm_private.collection_customer_contact(c.unit_id) contact on true
where crm_private.has_app_role(array['admin', 'management', 'crm_staff']);

revoke all on table public.construction_collection_trigger_candidates from public, anon, authenticated;
revoke all on table public.collection_construction_trigger_workspace from public, anon, authenticated;
grant select on table public.construction_collection_trigger_candidates to authenticated;
grant select on table public.collection_construction_trigger_workspace to authenticated;

do $$
declare
    acting_user uuid;
    milestone record;
    payment_row record;
begin
    select p.user_id
      into acting_user
    from public.app_profiles p
    where p.role = 'admin'
      and p.is_active
    order by p.created_at, p.user_id
    limit 1;

    if acting_user is null then
        raise exception 'An active admin profile is required to activate Superstructure collection triggers';
    end if;

    perform set_config(
        'request.jwt.claims',
        jsonb_build_object('sub', acting_user, 'role', 'authenticated')::text,
        true
    );

    select
        m.id as milestone_id,
        mv.label,
        mv.description,
        mv.display_order,
        mv.is_active,
        mv.collection_relevant
      into milestone
    from public.construction_milestones m
    join public.construction_milestone_versions mv
      on mv.milestone_id = m.id
     and mv.version_status = 'active'
    where m.code = 'superstructure';

    if milestone.milestone_id is null then
        raise exception 'Superstructure construction milestone is not configured';
    end if;

    if not milestone.collection_relevant then
        perform public.save_construction_milestone(jsonb_build_object(
            'milestone_id', milestone.milestone_id,
            'label', milestone.label,
            'description', milestone.description,
            'display_order', milestone.display_order,
            'is_active', milestone.is_active,
            'collection_relevant', true,
            'change_note', 'Controlled v1.1 activation for one-to-one Superstructure completion payment milestones.'
        ));
    end if;

    for payment_row in
        select pp.id, pp.source_kind
        from public.effective_payment_plan_rows pp
        where lower(coalesce(pp.milestone_raw, '')) ~ 'super[[:space:]]*structure|superstructure'
          and lower(coalesce(pp.milestone_raw, '')) ~ 'completion|completon'
    loop
        if not exists (
            select 1
            from public.construction_payment_plan_links l
            join public.construction_payment_plan_link_versions lv
              on lv.link_id = l.id
             and lv.version_status = 'active'
            where l.payment_plan_source_kind = payment_row.source_kind
              and l.payment_plan_row_id = payment_row.id
              and lv.milestone_id = milestone.milestone_id
              and lv.review_status = 'approved'
        ) then
            perform public.review_construction_payment_link(jsonb_build_object(
                'payment_plan_source_kind', payment_row.source_kind,
                'payment_plan_row_id', payment_row.id,
                'milestone_id', milestone.milestone_id,
                'review_status', 'approved',
                'match_method', 'normalized_rule',
                'confidence', 'exact',
                'review_note', 'Controlled v1.1 rule: explicit Superstructure completion wording.'
            ));
        end if;
    end loop;
end;
$$;

comment on view public.construction_collection_trigger_candidates is
    'Derived collection eligibility evidence with untouched payment-plan raw values; does not create financial or collection records.';
