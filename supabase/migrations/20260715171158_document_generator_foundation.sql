-- Document Generator foundation v1.
-- DEVELOPMENT ONLY: no approved DOCX, placeholder mapping, calculation rule,
-- numbering pattern, legal wording, or render contract is included here.
-- Imported evidence tables remain immutable. All writes are operational overlays.

create table public.document_templates (
    id uuid primary key default gen_random_uuid(),
    document_type text not null check (document_type in (
        'demand_letter', 'reminder_1', 'reminder_2', 'final_reminder',
        'cancellation_review', 'bba', 'allotment_letter', 'other'
    )),
    template_key text not null unique check (template_key ~ '^[a-z0-9_]+$'),
    name text not null check (char_length(name) between 1 and 160),
    business_owner text,
    is_active boolean not null default true,
    is_development_placeholder boolean not null default false,
    created_by uuid references public.app_profiles(user_id),
    created_at timestamptz not null default now()
);

create table public.document_template_versions (
    id uuid primary key default gen_random_uuid(),
    template_id uuid not null references public.document_templates(id),
    version_no integer not null check (version_no > 0),
    version_status text not null check (version_status in ('development', 'approved', 'superseded', 'retired')),
    effective_date date,
    template_file_reference text,
    template_checksum text,
    placeholder_schema jsonb not null default '{}'::jsonb check (jsonb_typeof(placeholder_schema) = 'object'),
    numbering_configuration jsonb not null default '{}'::jsonb check (jsonb_typeof(numbering_configuration) = 'object'),
    calculation_configuration jsonb not null default '{}'::jsonb check (jsonb_typeof(calculation_configuration) = 'object'),
    approval_policy text not null check (approval_policy in ('direct_issue', 'approval_required', 'restricted_issue')),
    reminder_configuration jsonb not null default '{}'::jsonb check (jsonb_typeof(reminder_configuration) = 'object'),
    is_development_placeholder boolean not null default false,
    approved_by uuid references public.app_profiles(user_id),
    approved_at timestamptz,
    created_by uuid references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    unique (template_id, version_no),
    check (version_status <> 'approved' or (approved_by is not null and approved_at is not null)),
    check (not (version_status = 'approved' and is_development_placeholder))
);

create unique index document_template_versions_one_current_idx
    on public.document_template_versions(template_id)
    where version_status in ('development', 'approved');
create index document_template_versions_status_idx
    on public.document_template_versions(version_status, created_at desc);

create table public.document_generation_constant_versions (
    id uuid primary key default gen_random_uuid(),
    configuration_key text not null,
    version_no integer not null check (version_no > 0),
    version_status text not null check (version_status in ('development', 'approved', 'superseded', 'retired')),
    values_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(values_snapshot) = 'object'),
    is_development_placeholder boolean not null default false,
    approved_by uuid references public.app_profiles(user_id),
    approved_at timestamptz,
    created_by uuid references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    unique (configuration_key, version_no),
    check (version_status <> 'approved' or (approved_by is not null and approved_at is not null)),
    check (not (version_status = 'approved' and is_development_placeholder))
);

create unique index document_generation_constants_one_current_idx
    on public.document_generation_constant_versions(configuration_key)
    where version_status in ('development', 'approved');

create table public.operational_demand_cases (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id),
    trigger_key text not null references public.collection_construction_trigger_dispositions(trigger_key),
    payment_plan_source_kind text not null check (payment_plan_source_kind in ('imported_excel', 'operational_booking')),
    payment_plan_row_id uuid not null,
    construction_progress_version_id uuid not null references public.construction_unit_progress_versions(id),
    demand_sequence integer not null check (demand_sequence > 0),
    calculation_mode text not null check (calculation_mode in ('milestone_only', 'milestone_plus_previous_unpaid', 'manual_review')),
    workflow_status text not null default 'eligible' check (workflow_status in (
        'eligible', 'drafting', 'pending_approval', 'ready_to_issue', 'issued',
        'partially_paid', 'satisfied', 'overdue', 'final_escalation',
        'cancelled', 'voided', 'withdrawn'
    )),
    issued_net_amount numeric(14,2) check (issued_net_amount is null or issued_net_amount >= 0),
    current_balance numeric(14,2) check (current_balance is null or current_balance >= 0),
    next_action_at timestamptz,
    created_by uuid not null references public.app_profiles(user_id),
    updated_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (trigger_key),
    unique (unit_id, demand_sequence)
);

create index operational_demand_cases_action_idx
    on public.operational_demand_cases(workflow_status, next_action_at);
create index operational_demand_cases_payment_plan_idx
    on public.operational_demand_cases(payment_plan_source_kind, payment_plan_row_id);

create table public.generated_documents (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null references public.units(unit_id),
    document_type text not null check (document_type in (
        'demand_letter', 'reminder_1', 'reminder_2', 'final_reminder',
        'cancellation_review', 'bba', 'allotment_letter', 'other'
    )),
    demand_case_id uuid references public.operational_demand_cases(id),
    source_trigger_key text references public.collection_construction_trigger_dispositions(trigger_key),
    payment_plan_source_kind text check (payment_plan_source_kind in ('imported_excel', 'operational_booking')),
    payment_plan_row_id uuid,
    previous_document_id uuid references public.generated_documents(id),
    created_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    check ((payment_plan_source_kind is null) = (payment_plan_row_id is null))
);

create index generated_documents_unit_idx on public.generated_documents(unit_id, created_at desc);
create unique index generated_documents_one_demand_letter_idx
    on public.generated_documents(demand_case_id)
    where document_type = 'demand_letter';

create table public.generated_document_versions (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references public.generated_documents(id),
    unit_id text not null references public.units(unit_id),
    version_no integer not null check (version_no > 0),
    version_status text not null default 'active' check (version_status in ('active', 'superseded')),
    lifecycle_state text not null check (lifecycle_state in (
        'draft', 'pending_approval', 'approved', 'rejected', 'issued',
        'superseded', 'voided', 'withdrawn'
    )),
    supersedes_version_id uuid references public.generated_document_versions(id),
    template_version_id uuid not null references public.document_template_versions(id),
    constants_version_id uuid references public.document_generation_constant_versions(id),
    source_snapshot jsonb not null check (jsonb_typeof(source_snapshot) = 'object'),
    final_values jsonb not null check (jsonb_typeof(final_values) = 'object'),
    override_map jsonb not null default '{}'::jsonb check (jsonb_typeof(override_map) = 'object'),
    validation_state text not null check (validation_state in ('incomplete', 'warnings', 'valid', 'blocked_template')),
    validation_messages jsonb not null default '[]'::jsonb check (jsonb_typeof(validation_messages) = 'array'),
    calculation_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(calculation_snapshot) = 'object'),
    rendered_filename text,
    rendered_checksum text,
    document_number text,
    drive_url text check (drive_url is null or drive_url ~* '^https://(drive\.google\.com|docs\.google\.com)(/|$)'),
    approval_note text,
    approved_by uuid references public.app_profiles(user_id),
    approved_at timestamptz,
    rejection_note text,
    rejected_by uuid references public.app_profiles(user_id),
    rejected_at timestamptz,
    issued_by uuid references public.app_profiles(user_id),
    issued_at timestamptz,
    delivery_method text,
    delivery_recipient text,
    dispatch_reference text,
    void_reason text,
    is_development_preview boolean not null default false,
    created_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (document_id, version_no),
    check ((lifecycle_state = 'issued') = (issued_by is not null and issued_at is not null)),
    check (not (lifecycle_state = 'issued' and is_development_preview))
);

create unique index generated_document_versions_one_active_idx
    on public.generated_document_versions(document_id) where version_status = 'active';
create index generated_document_versions_state_idx
    on public.generated_document_versions(lifecycle_state, created_at desc);
create unique index generated_document_versions_number_idx
    on public.generated_document_versions(document_number) where document_number is not null;

create table public.operational_demand_events (
    id uuid primary key default gen_random_uuid(),
    demand_case_id uuid not null references public.operational_demand_cases(id),
    unit_id text not null references public.units(unit_id),
    generated_document_id uuid references public.generated_documents(id),
    generated_document_version_id uuid references public.generated_document_versions(id),
    event_type text not null check (event_type in (
        'eligible', 'draft_created', 'draft_updated', 'submitted', 'approved',
        'rejected', 'issued', 'reminder_eligible', 'receipt_allocated',
        'allocation_reversed', 'partially_paid', 'satisfied', 'voided',
        'withdrawn', 'cancellation_reviewed'
    )),
    event_reason text,
    evidence_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence_snapshot) = 'object'),
    actor_user_id uuid not null references public.app_profiles(user_id),
    event_at timestamptz not null default now()
);

create index operational_demand_events_case_idx
    on public.operational_demand_events(demand_case_id, event_at desc);

create table public.demand_receipt_allocations (
    id uuid primary key default gen_random_uuid(),
    demand_case_id uuid not null references public.operational_demand_cases(id),
    unit_id text not null references public.units(unit_id),
    receipt_source_kind text not null check (receipt_source_kind in ('imported_excel', 'operational_receipt')),
    receipt_row_id uuid not null,
    created_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now()
);

create index demand_receipt_allocations_case_idx on public.demand_receipt_allocations(demand_case_id);
create index demand_receipt_allocations_receipt_idx on public.demand_receipt_allocations(receipt_source_kind, receipt_row_id);

create table public.demand_receipt_allocation_versions (
    id uuid primary key default gen_random_uuid(),
    allocation_id uuid not null references public.demand_receipt_allocations(id),
    demand_case_id uuid not null references public.operational_demand_cases(id),
    unit_id text not null references public.units(unit_id),
    version_no integer not null check (version_no > 0),
    version_status text not null default 'active' check (version_status in ('active', 'superseded')),
    supersedes_version_id uuid references public.demand_receipt_allocation_versions(id),
    allocation_state text not null check (allocation_state in ('confirmed', 'reversed')),
    allocated_amount numeric(14,2) not null check (allocated_amount > 0),
    matching_source text not null check (matching_source in ('manual_confirmed', 'suggested_reviewed', 'correction')),
    confirmation_note text,
    reversal_reason text,
    confirmed_by uuid not null references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (allocation_id, version_no),
    check ((allocation_state = 'reversed') = (reversal_reason is not null))
);

create unique index demand_receipt_allocation_versions_one_active_idx
    on public.demand_receipt_allocation_versions(allocation_id) where version_status = 'active';

-- Exposed public tables are read-only to clients; all writes go through guarded RPCs.
alter table public.document_templates enable row level security;
alter table public.document_template_versions enable row level security;
alter table public.document_generation_constant_versions enable row level security;
alter table public.operational_demand_cases enable row level security;
alter table public.generated_documents enable row level security;
alter table public.generated_document_versions enable row level security;
alter table public.operational_demand_events enable row level security;
alter table public.demand_receipt_allocations enable row level security;
alter table public.demand_receipt_allocation_versions enable row level security;

create policy "Document templates visible to document roles" on public.document_templates
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal'])));
create policy "Document template versions visible to document roles" on public.document_template_versions
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal'])));
create policy "Document constants visible to document roles" on public.document_generation_constant_versions
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal'])));
create policy "Demand cases visible to workflow roles" on public.operational_demand_cases
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts'])));
create policy "Generated documents visible to workflow roles" on public.generated_documents
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts'])));
create policy "Generated document versions visible to workflow roles" on public.generated_document_versions
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts'])));
create policy "Demand events visible to workflow roles" on public.operational_demand_events
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts'])));
create policy "Demand allocations visible to workflow roles" on public.demand_receipt_allocations
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts'])));
create policy "Demand allocation versions visible to workflow roles" on public.demand_receipt_allocation_versions
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts'])));

revoke all on table public.document_templates, public.document_template_versions,
    public.document_generation_constant_versions, public.operational_demand_cases,
    public.generated_documents, public.generated_document_versions,
    public.operational_demand_events, public.demand_receipt_allocations,
    public.demand_receipt_allocation_versions from public, anon, authenticated;
grant select on table public.document_templates, public.document_template_versions,
    public.document_generation_constant_versions, public.operational_demand_cases,
    public.generated_documents, public.generated_document_versions,
    public.operational_demand_events, public.demand_receipt_allocations,
    public.demand_receipt_allocation_versions to authenticated;

create or replace function crm_private.log_document_generator_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    row_data jsonb := coalesce(case when tg_op <> 'DELETE' then to_jsonb(new) end, to_jsonb(old));
    actor_id uuid := coalesce(
        nullif(row_data ->> 'updated_by', '')::uuid,
        nullif(row_data ->> 'actor_user_id', '')::uuid,
        nullif(row_data ->> 'confirmed_by', '')::uuid,
        nullif(row_data ->> 'created_by', '')::uuid,
        (select auth.uid())
    );
begin
    insert into public.crm_change_log (
        entity_type, entity_unit_id, entity_row_id, action, field_name,
        old_value, new_value, actor_user_id, source_table
    ) values (
        tg_table_name, nullif(row_data ->> 'unit_id', ''),
        nullif(row_data ->> 'id', '')::uuid, lower(tg_op), 'record',
        case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
        case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end,
        actor_id, tg_table_schema || '.' || tg_table_name
    );
    return coalesce(new, old);
end;
$$;

revoke all on function crm_private.log_document_generator_change() from public, anon, authenticated;

create trigger audit_document_templates after insert or update or delete on public.document_templates
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_document_template_versions after insert or update or delete on public.document_template_versions
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_document_generation_constants after insert or update or delete on public.document_generation_constant_versions
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_operational_demand_cases after insert or update or delete on public.operational_demand_cases
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_generated_documents after insert or update or delete on public.generated_documents
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_generated_document_versions after insert or update or delete on public.generated_document_versions
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_operational_demand_events after insert or update or delete on public.operational_demand_events
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_demand_receipt_allocations after insert or update or delete on public.demand_receipt_allocations
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_demand_receipt_allocation_versions after insert or update or delete on public.demand_receipt_allocation_versions
    for each row execute function crm_private.log_document_generator_change();

-- Development fixture only. This is a structured preview schema, not an approved letter.
insert into public.document_templates (
    id, document_type, template_key, name, business_owner, is_development_placeholder
) values (
    '10000000-0000-4000-8000-000000000001', 'demand_letter',
    'dev_demand_preview_only', 'DEVELOPMENT PREVIEW - Demand workflow shell',
    'Unapproved development fixture', true
);

insert into public.document_template_versions (
    id, template_id, version_no, version_status, placeholder_schema,
    numbering_configuration, calculation_configuration, approval_policy,
    reminder_configuration, is_development_placeholder
) values (
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001', 1, 'development',
    '{"development_only":true,"notice":"NOT AN APPROVED LETTER","fields":[{"key":"unit.unit_id","label":"Unit","required":true,"editable":false},{"key":"customer.display_name","label":"Customer display name","required":true,"editable":true},{"key":"payment_plan.milestone_raw","label":"Payment milestone","required":true,"editable":true},{"key":"demand.manual_note","label":"Draft note","required":false,"editable":true}]}'::jsonb,
    '{"blocked":true,"reason":"Approved numbering pattern pending"}'::jsonb,
    '{"mode":"manual_review","blocked":true,"reason":"Approved financial calculation rules pending"}'::jsonb,
    'approval_required',
    '{"blocked":true,"reason":"Approved reminder cadence pending"}'::jsonb,
    true
);

insert into public.document_generation_constant_versions (
    id, configuration_key, version_no, version_status, values_snapshot, is_development_placeholder
) values (
    '10000000-0000-4000-8000-000000000003', 'dev_preview_only', 1, 'development',
    '{"development_only":true,"notice":"No approved project, bank, signatory, legal, numbering, or delivery constants supplied"}'::jsonb,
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
    demand_id uuid;
    document_id uuid;
    version_id uuid;
    next_sequence integer;
    requested_values jsonb := coalesce(request -> 'final_values', '{}'::jsonb);
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then
        raise exception 'Only admin, management, or CRM staff can create demand drafts';
    end if;
    if request is null or jsonb_typeof(request) <> 'object' or target_trigger_key is null then
        raise exception 'A JSON request with trigger_key is required';
    end if;
    if jsonb_typeof(requested_values) <> 'object' then raise exception 'final_values must be an object'; end if;

    select c.* into candidate
    from public.collection_construction_trigger_workspace c
    where c.trigger_key = target_trigger_key
      and c.disposition_status in ('pending','acknowledged');
    if candidate.trigger_key is null then raise exception 'Eligible construction trigger does not exist'; end if;

    select d.id into demand_id from public.operational_demand_cases d where d.trigger_key = target_trigger_key;
    if demand_id is not null then
        select gd.id into document_id from public.generated_documents gd
        where gd.demand_case_id = demand_id and gd.document_type = 'demand_letter';
        return jsonb_build_object('result','existing','demand_case_id',demand_id,'document_id',document_id);
    end if;

    perform 1 from public.units u where u.unit_id = candidate.unit_id for update;
    select coalesce(max(d.demand_sequence),0) + 1 into next_sequence
    from public.operational_demand_cases d where d.unit_id = candidate.unit_id;

    insert into public.operational_demand_cases (
        unit_id, trigger_key, payment_plan_source_kind, payment_plan_row_id,
        construction_progress_version_id, demand_sequence, calculation_mode,
        workflow_status, created_by, updated_by
    ) values (
        candidate.unit_id, candidate.trigger_key, candidate.payment_plan_source_kind,
        candidate.payment_plan_row_id, candidate.construction_progress_version_id,
        next_sequence, 'manual_review', 'drafting', acting_user, acting_user
    ) returning id into demand_id;

    insert into public.generated_documents (
        unit_id, document_type, demand_case_id, source_trigger_key,
        payment_plan_source_kind, payment_plan_row_id, created_by
    ) values (
        candidate.unit_id, 'demand_letter', demand_id, candidate.trigger_key,
        candidate.payment_plan_source_kind, candidate.payment_plan_row_id, acting_user
    ) returning id into document_id;

    insert into public.generated_document_versions (
        document_id, unit_id, version_no, lifecycle_state, template_version_id,
        constants_version_id, source_snapshot, final_values, validation_state,
        validation_messages, calculation_snapshot, is_development_preview, created_by
    ) values (
        document_id, candidate.unit_id, 1, 'draft',
        '10000000-0000-4000-8000-000000000002',
        '10000000-0000-4000-8000-000000000003',
        jsonb_build_object(
            'trigger_key', candidate.trigger_key,
            'unit_id', candidate.unit_id,
            'tower', candidate.tower,
            'milestone_label', candidate.milestone_label,
            'payment_plan_milestone_raw', candidate.payment_plan_milestone_raw,
            'due_percent', candidate.due_percent,
            'due_amount', candidate.due_amount,
            'construction_progress_version_id', candidate.construction_progress_version_id,
            'construction_completed_at', candidate.construction_completed_at,
            'customer_display_name', candidate.customer_display_name,
            'development_only', true
        ),
        requested_values,
        'blocked_template',
        '["Approved DOCX template and placeholder mapping are required before generation or issuance.","Approved calculation, numbering, legal wording, and reminder rules are pending."]'::jsonb,
        jsonb_build_object('mode','manual_review','blocked',true,'base_milestone_amount',candidate.due_amount),
        true, acting_user
    ) returning id into version_id;

    insert into public.operational_demand_events (
        demand_case_id, unit_id, generated_document_id, generated_document_version_id,
        event_type, event_reason, evidence_snapshot, actor_user_id
    ) values (
        demand_id, candidate.unit_id, document_id, version_id, 'draft_created',
        'Development-only draft created; approved template package is pending.',
        jsonb_build_object('trigger_key', candidate.trigger_key, 'development_only', true), acting_user
    );

    return jsonb_build_object('result','created','demand_case_id',demand_id,'document_id',document_id,'version_id',version_id,'version_no',1);
end;
$$;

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
    next_version_id uuid;
    next_values jsonb := request -> 'final_values';
    next_overrides jsonb := coalesce(request -> 'override_map', '{}'::jsonb);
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
    where v.document_id = target_document_id and v.version_status = 'active' for update;
    if current_version.id is null then raise exception 'Generated document does not exist'; end if;
    if current_version.lifecycle_state not in ('draft','rejected') then raise exception 'Only draft or rejected documents can be edited'; end if;
    if current_version.final_values = next_values and current_version.override_map = next_overrides then
        return jsonb_build_object('result','unchanged','document_id',target_document_id,'version_id',current_version.id,'version_no',current_version.version_no);
    end if;
    update public.generated_document_versions set version_status='superseded', superseded_at=now()
    where id=current_version.id;
    insert into public.generated_document_versions (
        document_id, unit_id, version_no, lifecycle_state, supersedes_version_id,
        template_version_id, constants_version_id, source_snapshot, final_values,
        override_map, validation_state, validation_messages, calculation_snapshot,
        is_development_preview, created_by
    ) values (
        current_version.document_id, current_version.unit_id, current_version.version_no+1,
        'draft', current_version.id, current_version.template_version_id,
        current_version.constants_version_id, current_version.source_snapshot, next_values,
        next_overrides, current_version.validation_state, current_version.validation_messages,
        current_version.calculation_snapshot, current_version.is_development_preview, acting_user
    ) returning id into next_version_id;
    update public.operational_demand_cases d set updated_by=acting_user, updated_at=now()
    from public.generated_documents gd where gd.id=target_document_id and d.id=gd.demand_case_id;
    insert into public.operational_demand_events (
        demand_case_id, unit_id, generated_document_id, generated_document_version_id,
        event_type, evidence_snapshot, actor_user_id
    ) select gd.demand_case_id, gd.unit_id, gd.id, next_version_id, 'draft_updated',
        jsonb_build_object('supersedes_version_id',current_version.id), acting_user
    from public.generated_documents gd where gd.id=target_document_id and gd.demand_case_id is not null;
    return jsonb_build_object('result','updated','document_id',target_document_id,'version_id',next_version_id,'version_no',current_version.version_no+1);
end;
$$;

create or replace function public.submit_generated_document(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_document_id uuid;
    current_version public.generated_document_versions%rowtype;
    template public.document_template_versions%rowtype;
    next_id uuid;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then raise exception 'Not permitted to submit documents'; end if;
    begin target_document_id := (request ->> 'document_id')::uuid; exception when others then raise exception 'document_id must be a valid uuid'; end;
    select v.* into current_version from public.generated_document_versions v where v.document_id=target_document_id and v.version_status='active' for update;
    if current_version.id is null or current_version.lifecycle_state not in ('draft','rejected') then raise exception 'Editable document draft does not exist'; end if;
    select t.* into template from public.document_template_versions t where t.id=current_version.template_version_id;
    if current_version.validation_state <> 'valid' then raise exception 'Document validation must be valid before submission'; end if;
    if template.version_status <> 'approved' or template.is_development_placeholder then raise exception 'Approved template version is required before submission'; end if;
    update public.generated_document_versions set version_status='superseded', superseded_at=now() where id=current_version.id;
    insert into public.generated_document_versions (
        document_id, unit_id, version_no, lifecycle_state, supersedes_version_id, template_version_id,
        constants_version_id, source_snapshot, final_values, override_map, validation_state,
        validation_messages, calculation_snapshot, rendered_filename, rendered_checksum, drive_url, created_by
    ) values (
        current_version.document_id,current_version.unit_id,current_version.version_no+1,
        case when template.approval_policy='approval_required' then 'pending_approval' else 'approved' end,
        current_version.id,current_version.template_version_id,current_version.constants_version_id,
        current_version.source_snapshot,current_version.final_values,current_version.override_map,
        current_version.validation_state,current_version.validation_messages,current_version.calculation_snapshot,
        current_version.rendered_filename,current_version.rendered_checksum,current_version.drive_url,acting_user
    ) returning id into next_id;
    update public.operational_demand_cases d set workflow_status=case when template.approval_policy='approval_required' then 'pending_approval' else 'ready_to_issue' end, updated_by=acting_user, updated_at=now()
    from public.generated_documents gd where gd.id=target_document_id and d.id=gd.demand_case_id;
    insert into public.operational_demand_events (demand_case_id,unit_id,generated_document_id,generated_document_version_id,event_type,evidence_snapshot,actor_user_id)
    select gd.demand_case_id,gd.unit_id,gd.id,next_id,'submitted',jsonb_build_object('approval_policy',template.approval_policy),acting_user from public.generated_documents gd where gd.id=target_document_id and gd.demand_case_id is not null;
    return jsonb_build_object('result','submitted','document_id',target_document_id,'version_id',next_id);
end;
$$;

create or replace function public.review_generated_document(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_document_id uuid;
    decision text := nullif(trim(request ->> 'decision'),'');
    note text := nullif(trim(request ->> 'review_note'),'');
    current_version public.generated_document_versions%rowtype;
    next_id uuid;
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management']) then raise exception 'Only admin or management can review documents'; end if;
    if decision not in ('approve','reject') then raise exception 'decision must be approve or reject'; end if;
    if decision='reject' and note is null then raise exception 'A rejection note is required'; end if;
    begin target_document_id := (request ->> 'document_id')::uuid; exception when others then raise exception 'document_id must be a valid uuid'; end;
    select v.* into current_version from public.generated_document_versions v where v.document_id=target_document_id and v.version_status='active' for update;
    if current_version.id is null or current_version.lifecycle_state <> 'pending_approval' then raise exception 'Pending approval version does not exist'; end if;
    update public.generated_document_versions set version_status='superseded', superseded_at=now() where id=current_version.id;
    insert into public.generated_document_versions (
        document_id,unit_id,version_no,lifecycle_state,supersedes_version_id,template_version_id,
        constants_version_id,source_snapshot,final_values,override_map,validation_state,validation_messages,
        calculation_snapshot,rendered_filename,rendered_checksum,drive_url,approval_note,approved_by,approved_at,
        rejection_note,rejected_by,rejected_at,created_by
    ) values (
        current_version.document_id,current_version.unit_id,current_version.version_no+1,
        case when decision='approve' then 'approved' else 'rejected' end,current_version.id,
        current_version.template_version_id,current_version.constants_version_id,current_version.source_snapshot,
        current_version.final_values,current_version.override_map,current_version.validation_state,
        current_version.validation_messages,current_version.calculation_snapshot,current_version.rendered_filename,
        current_version.rendered_checksum,current_version.drive_url,
        case when decision='approve' then note end,case when decision='approve' then acting_user end,
        case when decision='approve' then now() end,case when decision='reject' then note end,
        case when decision='reject' then acting_user end,case when decision='reject' then now() end,acting_user
    ) returning id into next_id;
    update public.operational_demand_cases d set workflow_status=case when decision='approve' then 'ready_to_issue' else 'drafting' end,updated_by=acting_user,updated_at=now()
    from public.generated_documents gd where gd.id=target_document_id and d.id=gd.demand_case_id;
    insert into public.operational_demand_events (demand_case_id,unit_id,generated_document_id,generated_document_version_id,event_type,event_reason,evidence_snapshot,actor_user_id)
    select gd.demand_case_id,gd.unit_id,gd.id,next_id,case when decision='approve' then 'approved' else 'rejected' end,note,'{}'::jsonb,acting_user from public.generated_documents gd where gd.id=target_document_id and gd.demand_case_id is not null;
    return jsonb_build_object('result',case when decision='approve' then 'approved' else 'rejected' end,'document_id',target_document_id,'version_id',next_id);
end;
$$;

create or replace function public.issue_generated_document(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    target_document_id uuid;
    current_version public.generated_document_versions%rowtype;
    template public.document_template_versions%rowtype;
    delivery text := nullif(trim(request ->> 'delivery_method'),'');
    recipient text := nullif(trim(request ->> 'delivery_recipient'),'');
    drive_link text := nullif(trim(request ->> 'drive_url'),'');
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','crm_staff']) then raise exception 'Not permitted to issue documents'; end if;
    if delivery is null or recipient is null or drive_link is null then raise exception 'Delivery method, recipient, and Drive URL are required for issuance'; end if;
    if drive_link !~* '^https://(drive\.google\.com|docs\.google\.com)(/|$)' then raise exception 'A valid Google Drive or Docs URL is required'; end if;
    begin target_document_id := (request ->> 'document_id')::uuid; exception when others then raise exception 'document_id must be a valid uuid'; end;
    select v.* into current_version from public.generated_document_versions v where v.document_id=target_document_id and v.version_status='active' for update;
    if current_version.id is null or current_version.lifecycle_state <> 'approved' then raise exception 'Approved document version does not exist'; end if;
    select t.* into template from public.document_template_versions t where t.id=current_version.template_version_id;
    if template.version_status <> 'approved' or template.is_development_placeholder or current_version.is_development_preview then raise exception 'Development previews cannot be issued'; end if;
    if template.approval_policy='restricted_issue' and not crm_private.has_app_role(array['admin','management']) then raise exception 'Only admin or management can issue this template'; end if;
    raise exception 'Issuance is blocked until approved database numbering and financial calculation rules are supplied';
end;
$$;

create or replace function public.save_demand_receipt_allocation(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    acting_user uuid := (select auth.uid());
    action_name text := coalesce(nullif(trim(request ->> 'action'),''),'confirm');
    target_case_id uuid;
    target_allocation_id uuid;
    receipt_kind text := nullif(trim(request ->> 'receipt_source_kind'),'');
    receipt_id uuid;
    amount numeric(14,2);
    receipt_row record;
    demand public.operational_demand_cases%rowtype;
    current_allocation public.demand_receipt_allocation_versions%rowtype;
    new_version_id uuid;
    active_total numeric(14,2);
begin
    if acting_user is null or not crm_private.has_app_role(array['admin','management','accounts']) then raise exception 'Only admin, management, or Accounts can confirm receipt allocations'; end if;
    if action_name not in ('confirm','reverse') then raise exception 'action must be confirm or reverse'; end if;
    if action_name='reverse' then
        begin target_allocation_id := (request ->> 'allocation_id')::uuid; exception when others then raise exception 'allocation_id must be a valid uuid'; end;
        select v.* into current_allocation from public.demand_receipt_allocation_versions v where v.allocation_id=target_allocation_id and v.version_status='active' for update;
        if current_allocation.id is null or current_allocation.allocation_state <> 'confirmed' then raise exception 'Active confirmed allocation does not exist'; end if;
        if nullif(trim(request ->> 'reversal_reason'),'') is null then raise exception 'A reversal reason is required'; end if;
        update public.demand_receipt_allocation_versions set version_status='superseded',superseded_at=now() where id=current_allocation.id;
        insert into public.demand_receipt_allocation_versions (allocation_id,demand_case_id,unit_id,version_no,supersedes_version_id,allocation_state,allocated_amount,matching_source,reversal_reason,confirmed_by)
        values (current_allocation.allocation_id,current_allocation.demand_case_id,current_allocation.unit_id,current_allocation.version_no+1,current_allocation.id,'reversed',current_allocation.allocated_amount,'correction',trim(request ->> 'reversal_reason'),acting_user) returning id into new_version_id;
        update public.operational_demand_cases d set current_balance=least(coalesce(d.issued_net_amount,0),coalesce(d.current_balance,0)+current_allocation.allocated_amount),workflow_status=case when coalesce(d.current_balance,0)+current_allocation.allocated_amount >= coalesce(d.issued_net_amount,0) then 'issued' else 'partially_paid' end,updated_by=acting_user,updated_at=now() where d.id=current_allocation.demand_case_id;
        insert into public.operational_demand_events (demand_case_id,unit_id,event_type,event_reason,evidence_snapshot,actor_user_id)
        values (current_allocation.demand_case_id,current_allocation.unit_id,'allocation_reversed',trim(request ->> 'reversal_reason'),jsonb_build_object('allocation_id',target_allocation_id,'amount',current_allocation.allocated_amount),acting_user);
        return jsonb_build_object('result','reversed','allocation_id',target_allocation_id,'version_id',new_version_id);
    end if;
    begin target_case_id := (request ->> 'demand_case_id')::uuid; receipt_id := (request ->> 'receipt_row_id')::uuid; amount := (request ->> 'allocated_amount')::numeric;
    exception when others then raise exception 'demand_case_id, receipt_row_id, and allocated_amount must be valid'; end;
    if receipt_kind not in ('imported_excel','operational_receipt') or amount is null or amount <= 0 then raise exception 'Valid receipt source and positive allocation amount are required'; end if;
    select d.* into demand from public.operational_demand_cases d where d.id=target_case_id for update;
    if demand.id is null or demand.workflow_status not in ('issued','partially_paid','overdue','final_escalation') then raise exception 'Issued open demand does not exist'; end if;
    select r.* into receipt_row from public.effective_receipt_rows r where r.id=receipt_id and r.source_kind=receipt_kind and r.unit_id=demand.unit_id;
    if receipt_row.id is null then raise exception 'Receipt does not exist for the demand unit'; end if;
    select coalesce(sum(v.allocated_amount),0) into active_total from public.demand_receipt_allocations a join public.demand_receipt_allocation_versions v on v.allocation_id=a.id and v.version_status='active' and v.allocation_state='confirmed' where a.receipt_source_kind=receipt_kind and a.receipt_row_id=receipt_id;
    if active_total + amount > greatest(coalesce(receipt_row.total_received_amount,receipt_row.credit_amount,0),0) then raise exception 'Allocation exceeds usable receipt amount'; end if;
    if amount > coalesce(demand.current_balance,0) then raise exception 'Allocation exceeds current demand balance'; end if;
    insert into public.demand_receipt_allocations (demand_case_id,unit_id,receipt_source_kind,receipt_row_id,created_by)
    values (target_case_id,demand.unit_id,receipt_kind,receipt_id,acting_user) returning id into target_allocation_id;
    insert into public.demand_receipt_allocation_versions (allocation_id,demand_case_id,unit_id,version_no,allocation_state,allocated_amount,matching_source,confirmation_note,confirmed_by)
    values (target_allocation_id,target_case_id,demand.unit_id,1,'confirmed',amount,coalesce(nullif(trim(request ->> 'matching_source'),''),'manual_confirmed'),nullif(trim(request ->> 'confirmation_note'),''),acting_user) returning id into new_version_id;
    update public.operational_demand_cases set current_balance=greatest(coalesce(current_balance,0)-amount,0),workflow_status=case when coalesce(current_balance,0)-amount <= 0 then 'satisfied' else 'partially_paid' end,next_action_at=case when coalesce(current_balance,0)-amount <= 0 then null else next_action_at end,updated_by=acting_user,updated_at=now() where id=target_case_id;
    insert into public.operational_demand_events (demand_case_id,unit_id,event_type,evidence_snapshot,actor_user_id)
    values (target_case_id,demand.unit_id,'receipt_allocated',jsonb_build_object('allocation_id',target_allocation_id,'receipt_source_kind',receipt_kind,'receipt_row_id',receipt_id,'amount',amount),acting_user);
    if coalesce(demand.current_balance,0)-amount <= 0 then insert into public.operational_demand_events (demand_case_id,unit_id,event_type,evidence_snapshot,actor_user_id) values (target_case_id,demand.unit_id,'satisfied','{}'::jsonb,acting_user); end if;
    return jsonb_build_object('result','confirmed','allocation_id',target_allocation_id,'version_id',new_version_id);
end;
$$;

revoke all on function public.create_demand_draft(jsonb) from public, anon, authenticated;
revoke all on function public.save_generated_document_draft(jsonb) from public, anon, authenticated;
revoke all on function public.submit_generated_document(jsonb) from public, anon, authenticated;
revoke all on function public.review_generated_document(jsonb) from public, anon, authenticated;
revoke all on function public.issue_generated_document(jsonb) from public, anon, authenticated;
revoke all on function public.save_demand_receipt_allocation(jsonb) from public, anon, authenticated;
grant execute on function public.create_demand_draft(jsonb) to authenticated;
grant execute on function public.save_generated_document_draft(jsonb) to authenticated;
grant execute on function public.submit_generated_document(jsonb) to authenticated;
grant execute on function public.review_generated_document(jsonb) to authenticated;
grant execute on function public.issue_generated_document(jsonb) to authenticated;
grant execute on function public.save_demand_receipt_allocation(jsonb) to authenticated;

create or replace view public.document_generator_candidates
with (security_invoker = true)
as
select
    c.trigger_key, c.unit_id, c.tower, c.floor_raw, c.milestone_id, c.milestone_label,
    c.payment_plan_source_kind, c.payment_plan_row_id, c.payment_plan_milestone_raw,
    c.due_percent, c.due_amount, c.construction_progress_version_id,
    c.construction_completed_at, c.became_eligible_at, c.disposition_status,
    d.id as demand_case_id, d.workflow_status as demand_status,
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
left join public.operational_demand_cases d on d.trigger_key=c.trigger_key
left join public.generated_documents gd on gd.demand_case_id=d.id and gd.document_type='demand_letter'
left join public.generated_document_versions gdv on gdv.document_id=gd.id and gdv.version_status='active'
where crm_private.has_app_role(array['admin','management','crm_staff','accounts']);

create or replace view public.document_generator_context
with (security_invoker = true)
as
select c.*, cr.name_masked as customer_name_masked, cr.city_raw as customer_city,
    '10000000-0000-4000-8000-000000000002'::uuid as development_template_version_id,
    true as development_only,
    'NOT AN APPROVED LETTER - structured workflow preview only'::text as preview_notice
from public.document_generator_candidates c
left join public.customer_redactions cr on cr.unit_id=c.unit_id
where crm_private.has_app_role(array['admin','management','crm_staff']);

create or replace view public.generated_document_workspace
with (security_invoker = true)
as
select gd.id as document_id, gd.unit_id, gd.document_type, gd.demand_case_id, gd.source_trigger_key,
    v.id as version_id, v.version_no, v.lifecycle_state, v.validation_state, v.validation_messages,
    v.template_version_id, dt.name as template_name, t.version_no as template_version_no,
    t.is_development_placeholder, v.source_snapshot, v.final_values, v.override_map,
    v.calculation_snapshot, t.reminder_configuration, v.document_number, v.drive_url, v.approved_by, v.approved_at,
    v.issued_by, v.issued_at, v.delivery_method, v.delivery_recipient, v.dispatch_reference,
    d.workflow_status as demand_status, d.current_balance, d.next_action_at, v.created_by, v.created_at
from public.generated_documents gd
join public.generated_document_versions v on v.document_id=gd.id and v.version_status='active'
join public.document_template_versions t on t.id=v.template_version_id
join public.document_templates dt on dt.id=t.template_id
left join public.operational_demand_cases d on d.id=gd.demand_case_id
where crm_private.has_app_role(array['admin','management','crm_staff','accounts']);

create or replace view public.generated_document_history
with (security_invoker = true)
as
select gd.id as document_id, gd.unit_id, gd.document_type, gd.demand_case_id,
    v.id as version_id, v.version_no, v.version_status, v.lifecycle_state, v.supersedes_version_id,
    v.template_version_id, v.validation_state, v.validation_messages, v.source_snapshot,
    v.final_values, v.override_map, v.calculation_snapshot, v.document_number, v.drive_url,
    v.approved_by, v.approved_at, v.rejected_by, v.rejected_at, v.rejection_note,
    v.issued_by, v.issued_at, v.delivery_method, v.delivery_recipient, v.dispatch_reference,
    v.is_development_preview, v.created_by, v.created_at, v.superseded_at
from public.generated_documents gd
join public.generated_document_versions v on v.document_id=gd.id
where crm_private.has_app_role(array['admin','management','crm_staff','accounts']);

create or replace view public.demand_action_inbox
with (security_invoker = true)
as
select c.trigger_key, c.unit_id, c.tower, c.milestone_label, c.payment_plan_milestone_raw,
    c.due_amount, c.became_eligible_at, c.demand_case_id, c.generated_document_id,
    c.demand_status, c.document_state,
    case
        when w.lifecycle_state='issued'
         and coalesce(w.current_balance,0) > 0
         and jsonb_typeof(w.reminder_configuration -> 'days_after_issue')='number'
         and now() >= w.issued_at + make_interval(days => (w.reminder_configuration ->> 'days_after_issue')::integer)
            then 'generate_reminder'
        else c.next_action
    end::text as next_action,
    case
        when w.lifecycle_state='issued'
         and jsonb_typeof(w.reminder_configuration -> 'days_after_issue')='number'
            then w.issued_at + make_interval(days => (w.reminder_configuration ->> 'days_after_issue')::integer)
        when c.next_action='generate_demand' then c.became_eligible_at
        else w.next_action_at
    end as action_due_at,
    w.current_balance
from public.document_generator_candidates c
left join public.generated_document_workspace w on w.document_id=c.generated_document_id
where c.next_action <> 'withdrawn';

create or replace view public.demand_receipt_allocation_workspace
with (security_invoker = true)
as
select d.id as demand_case_id, d.unit_id, d.workflow_status, d.issued_net_amount, d.current_balance,
    r.id as receipt_row_id, r.source_kind as receipt_source_kind, r.receipt_date, r.receipt_no_raw,
    r.total_received_amount,
    coalesce(allocated.amount,0)::numeric(14,2) as allocated_amount,
    greatest(coalesce(r.total_received_amount,r.credit_amount,0)-coalesce(allocated.amount,0),0)::numeric(14,2) as receipt_available_amount
from public.operational_demand_cases d
join public.effective_receipt_rows r on r.unit_id=d.unit_id
left join lateral (
    select sum(v.allocated_amount) as amount
    from public.demand_receipt_allocations a
    join public.demand_receipt_allocation_versions v on v.allocation_id=a.id and v.version_status='active' and v.allocation_state='confirmed'
    where a.receipt_source_kind=r.source_kind and a.receipt_row_id=r.id
) allocated on true
where crm_private.has_app_role(array['admin','management','accounts','crm_staff']);

revoke all on table public.document_generator_candidates, public.document_generator_context,
    public.generated_document_workspace, public.generated_document_history,
    public.demand_action_inbox, public.demand_receipt_allocation_workspace
    from public, anon, authenticated;
grant select on table public.document_generator_candidates, public.document_generator_context,
    public.generated_document_workspace, public.generated_document_history,
    public.demand_action_inbox, public.demand_receipt_allocation_workspace to authenticated;

comment on table public.document_template_versions is 'Versioned template metadata. Development rows are explicitly non-approved and cannot be issued.';
comment on table public.generated_document_versions is 'Append-only document draft, validation, approval, and issuance metadata snapshots. No generated file content is stored.';
comment on table public.operational_demand_cases is 'Operational demand workflow overlay linked to immutable construction and payment-plan evidence.';
comment on table public.operational_demand_events is 'Append-only durable demand lifecycle events.';
comment on table public.demand_receipt_allocation_versions is 'Versioned and reversible explicit receipt allocations; imported receipts are never changed.';
comment on view public.document_generator_context is 'Masked development preview context. Approved placeholder mapping is pending.';
