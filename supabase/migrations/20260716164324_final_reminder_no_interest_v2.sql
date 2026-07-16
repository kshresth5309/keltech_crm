-- Version the final-reminder candidate after removing delayed-payment interest.
-- The original development template remains preserved as superseded version 1.

update public.document_template_versions
set version_status = 'superseded'
where id = '23000000-0000-4000-8000-000000000002'
  and version_status = 'development';

insert into public.document_template_versions (
    template_id, version_no, version_status, template_file_reference,
    template_checksum, placeholder_schema, numbering_configuration,
    calculation_configuration, approval_policy, reminder_configuration,
    is_development_placeholder
) values (
    '22000000-0000-4000-8000-000000000002',
    2,
    'development',
    'docs/document-generator/templates/final-reminder-template-v2.docx',
    '542d5dcde991bb71cae6b470321b12e847a173d7240b251a00b3d9b94712acae',
    '{"development_only":true,"mapping":"docs/document-generator/templates/placeholder-mapping.md","legal_wording_approved":false,"bank_selection":"versioned_required","interest_clause_removed":true}'::jsonb,
    '{"blocked":true}'::jsonb,
    '{"inherits_reviewed_demand_snapshot":true,"interest_enabled":false}'::jsonb,
    'restricted_issue',
    '{"terminal_stage":true,"issuance_blocked":true}'::jsonb,
    true
);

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

    select version.id into template_id
    from public.document_template_versions version
    join public.document_templates template on template.id = version.template_id
    where version.version_status = 'development'
      and template.document_type = case when requested_type = 'final_reminder' then 'final_reminder' else 'reminder_1' end
    order by version.version_no desc
    limit 1;
    if template_id is null then raise exception 'An active development reminder template is unavailable'; end if;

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
        '["Draft DOCX may be generated for internal review only.","Interest is excluded. GST/component review, legal wording, numbering, approval, and issuance remain blocked."]'::jsonb,
        previous_version.calculation_snapshot || jsonb_build_object('current_balance',eligible.current_balance,'interest',0),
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

revoke all on function public.create_reminder_draft(jsonb) from public, anon, authenticated;
grant execute on function public.create_reminder_draft(jsonb) to authenticated;
