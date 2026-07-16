-- Guarded autofill and draft-render metadata for source-derived demand/reminder letters.
-- This migration does not enable approval or issuance and does not mutate imported evidence.

create unique index generated_documents_one_demand_stage_idx
    on public.generated_documents(demand_case_id, document_type)
    where demand_case_id is not null
      and document_type in ('reminder_1','reminder_2','reminder_3','final_reminder');

create or replace function public.get_document_generation_autofill(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_trigger_key text := nullif(trim(request ->> 'trigger_key'), '');
    target_unit_id text;
    source_row record;
    customer_row record;
    plan_rows jsonb := '[]'::jsonb;
    received_total numeric(14,2) := 0;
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
    target_unit_id := source_row.unit_id;

    select person.* into customer_row
    from (
        select coalesce(e.name_raw,c.name_raw) as name_raw,
               coalesce(e.mobile_raw,c.mobile_raw) as mobile_raw,
               coalesce(e.address_raw,c.address_raw) as address_raw,
               coalesce(e.city_raw,c.city_raw) as city_raw,
               1 as source_order
        from public.customers c
        left join public.customer_field_edits e on e.unit_id=c.unit_id
        where c.unit_id=target_unit_id
        union all
        select oc.name_raw,oc.mobile_raw,oc.address_raw,oc.city_raw,2
        from public.operational_booking_customers oc
        join public.operational_bookings ob on ob.id=oc.booking_id
        where oc.unit_id=target_unit_id and oc.applicant_kind='primary' and ob.workflow_status='active'
    ) person
    order by person.source_order
    limit 1;

    select coalesce(jsonb_agg(jsonb_build_object(
        'sequence_no',p.sequence_no,
        'milestone',p.milestone_raw,
        'due_percent',p.due_percent,
        'due_amount',p.due_amount
    ) order by p.sequence_no),'[]'::jsonb) into plan_rows
    from public.effective_payment_plan_rows p
    where p.unit_id=target_unit_id
      and p.sequence_no <= (
        select current_row.sequence_no
        from public.effective_payment_plan_rows current_row
        where current_row.id=source_row.payment_plan_row_id
          and current_row.source_kind=source_row.payment_plan_source_kind
      );

    select coalesce(sum(greatest(coalesce(r.total_received_amount,r.credit_amount,0),0)),0)
    into received_total
    from public.effective_receipt_rows r where r.unit_id=target_unit_id;

    return jsonb_build_object(
        'trigger_key',source_row.trigger_key,
        'unit_id',source_row.unit_id,
        'tower',source_row.tower,
        'floor',source_row.floor_raw,
        'milestone',source_row.payment_plan_milestone_raw,
        'due_percent',source_row.due_percent,
        'current_due_amount',source_row.due_amount,
        'previous_unpaid_candidate',source_row.previous_unpaid_candidate,
        'candidate_net_demand',source_row.candidate_net_demand,
        'customer',jsonb_build_object(
            'name',customer_row.name_raw,
            'mobile',customer_row.mobile_raw,
            'address',customer_row.address_raw,
            'city',customer_row.city_raw
        ),
        'payment_plan_rows',plan_rows,
        'received_total',received_total,
        'defaults',jsonb_build_object(
            'project_name','Kumar Imperial Greens',
            'project_address','Plot No. GH-01B, Sector-16, Noida Extn. Greater Noida (West), U.P.',
            'crm_phone','9811914750',
            'payment_days','7',
            'payment_days_words','Seven',
            'salutation','Sir'
        ),
        'development_only',true,
        'preview_notice','DRAFT DOCX - SOURCE-DERIVED CANDIDATE - NOT FOR ISSUE'
    );
end;
$$;

create or replace function public.create_reminder_draft(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_case_id uuid;
    requested_type text := nullif(trim(request ->> 'document_type'),'');
    requested_values jsonb := coalesce(request -> 'final_values','{}'::jsonb);
    eligible record;
    existing_id uuid;
    document_id uuid;
    version_id uuid;
    previous_version public.generated_document_versions%rowtype;
    template_id uuid;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can create reminder drafts';
    end if;
    begin target_case_id := (request ->> 'demand_case_id')::uuid;
    exception when others then raise exception 'demand_case_id must be a valid uuid'; end;
    if requested_type not in ('reminder_1','reminder_2','reminder_3','final_reminder') then
        raise exception 'A supported reminder document_type is required';
    end if;
    if jsonb_typeof(requested_values) <> 'object' then raise exception 'final_values must be an object'; end if;

    select n.* into eligible
    from public.document_workflow_notification_inbox n
    where n.demand_case_id=target_case_id and n.next_document_type=requested_type
      and n.due_at <= now() and coalesce(n.current_balance,0) > 0;
    if eligible.demand_case_id is null then raise exception 'Reminder is not eligible yet or the balance is satisfied'; end if;

    select gd.id into existing_id from public.generated_documents gd
    where gd.demand_case_id=target_case_id and gd.document_type=requested_type;
    if existing_id is not null then
        return jsonb_build_object('result','existing','demand_case_id',target_case_id,'document_id',existing_id);
    end if;

    select v.* into previous_version from public.generated_document_versions v
    where v.document_id=eligible.previous_document_id and v.version_status='active';
    if previous_version.id is null then raise exception 'Issued predecessor snapshot is unavailable'; end if;
    template_id := case when requested_type='final_reminder'
        then '23000000-0000-4000-8000-000000000002'::uuid
        else '23000000-0000-4000-8000-000000000001'::uuid end;

    insert into public.generated_documents (
        unit_id,document_type,demand_case_id,source_trigger_key,
        payment_plan_source_kind,payment_plan_row_id,previous_document_id,created_by
    ) select d.unit_id,requested_type,d.id,d.trigger_key,d.payment_plan_source_kind,
        d.payment_plan_row_id,eligible.previous_document_id,acting_user
    from public.operational_demand_cases d where d.id=target_case_id
    returning id into document_id;

    insert into public.generated_document_versions (
        document_id,unit_id,version_no,lifecycle_state,template_version_id,constants_version_id,
        source_snapshot,final_values,validation_state,validation_messages,calculation_snapshot,
        is_development_preview,created_by
    ) values (
        document_id,eligible.unit_id,1,'draft',template_id,previous_version.constants_version_id,
        previous_version.source_snapshot || jsonb_build_object(
            'previous_document_id',eligible.previous_document_id,
            'previous_document_type',eligible.previous_document_type,
            'previous_issued_at',eligible.issued_at,
            'reminder_due_at',eligible.due_at,
            'current_balance',eligible.current_balance
        ),requested_values,'warnings',
        '["Draft DOCX may be generated for internal review only.","Legal wording, numbering, calculations, approval, and issuance remain blocked."]'::jsonb,
        previous_version.calculation_snapshot || jsonb_build_object('current_balance',eligible.current_balance),
        true,acting_user
    ) returning id into version_id;

    insert into public.operational_demand_events (
        demand_case_id,unit_id,generated_document_id,generated_document_version_id,
        event_type,event_reason,evidence_snapshot,actor_user_id
    ) values (
        target_case_id,eligible.unit_id,document_id,version_id,'draft_created',
        'Development reminder draft created from an eligible issued predecessor.',
        jsonb_build_object('document_type',requested_type,'previous_document_id',eligible.previous_document_id),acting_user
    );
    return jsonb_build_object('result','created','demand_case_id',target_case_id,'document_id',document_id,'version_id',version_id,'version_no',1);
end;
$$;

create or replace function public.record_generated_document_render(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_document_id uuid;
    filename text := nullif(trim(request ->> 'rendered_filename'),'');
    checksum text := lower(nullif(trim(request ->> 'rendered_checksum'),''));
    current_version public.generated_document_versions%rowtype;
    next_id uuid;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can record draft renders';
    end if;
    begin target_document_id := (request ->> 'document_id')::uuid;
    exception when others then raise exception 'document_id must be a valid uuid'; end;
    if filename is null or filename !~* '^[^/\\]+\.docx$' then raise exception 'A safe DOCX filename is required'; end if;
    if checksum is null or checksum !~ '^[0-9a-f]{64}$' then raise exception 'A SHA-256 checksum is required'; end if;

    select v.* into current_version from public.generated_document_versions v
    where v.document_id=target_document_id and v.version_status='active' for update;
    if current_version.id is null or current_version.lifecycle_state not in ('draft','rejected') then
        raise exception 'Only draft or rejected documents can be rendered';
    end if;
    update public.generated_document_versions set version_status='superseded',superseded_at=now()
    where id=current_version.id;
    insert into public.generated_document_versions (
        document_id,unit_id,version_no,lifecycle_state,supersedes_version_id,
        template_version_id,constants_version_id,source_snapshot,final_values,override_map,
        validation_state,validation_messages,calculation_snapshot,rendered_filename,
        rendered_checksum,is_development_preview,created_by
    ) values (
        current_version.document_id,current_version.unit_id,current_version.version_no+1,'draft',current_version.id,
        current_version.template_version_id,current_version.constants_version_id,current_version.source_snapshot,
        current_version.final_values,current_version.override_map,'warnings',
        '["Draft DOCX generated for internal review only.","Approval and issuance remain blocked for this development template."]'::jsonb,
        current_version.calculation_snapshot,filename,checksum,true,acting_user
    ) returning id into next_id;
    insert into public.operational_demand_events (
        demand_case_id,unit_id,generated_document_id,generated_document_version_id,
        event_type,event_reason,evidence_snapshot,actor_user_id
    ) select gd.demand_case_id,gd.unit_id,gd.id,next_id,'draft_updated',
        'Draft DOCX rendered for internal review.',jsonb_build_object('filename',filename,'sha256',checksum),acting_user
    from public.generated_documents gd where gd.id=target_document_id and gd.demand_case_id is not null;
    return jsonb_build_object('result','rendered','document_id',target_document_id,'version_id',next_id,'version_no',current_version.version_no+1);
end;
$$;

revoke all on function public.get_document_generation_autofill(jsonb) from public,anon,authenticated;
revoke all on function public.create_reminder_draft(jsonb) from public,anon,authenticated;
revoke all on function public.record_generated_document_render(jsonb) from public,anon,authenticated;
grant execute on function public.get_document_generation_autofill(jsonb) to authenticated;
grant execute on function public.create_reminder_draft(jsonb) to authenticated;
grant execute on function public.record_generated_document_render(jsonb) to authenticated;

comment on function public.get_document_generation_autofill(jsonb) is 'Role-guarded autofill snapshot for editable demand/reminder form fields; no imported source is modified.';
comment on function public.create_reminder_draft(jsonb) is 'Creates one development reminder draft only when the prior issued stage, cadence, and positive balance make it eligible.';
comment on function public.record_generated_document_render(jsonb) is 'Appends draft DOCX filename/checksum metadata without approval or issuance.';
