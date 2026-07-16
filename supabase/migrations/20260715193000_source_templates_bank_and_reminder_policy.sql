-- Source-derived document templates, versioned bank selection, and reminder policy.
-- All template versions remain DEVELOPMENT ONLY. No DOCX merge or issuance is enabled.

alter table public.document_templates drop constraint if exists document_templates_document_type_check;
alter table public.document_templates add constraint document_templates_document_type_check
    check (document_type in (
        'demand_letter', 'reminder_1', 'reminder_2', 'reminder_3', 'final_reminder',
        'cancellation_review', 'bba', 'allotment_letter', 'other'
    ));

alter table public.generated_documents drop constraint if exists generated_documents_document_type_check;
alter table public.generated_documents add constraint generated_documents_document_type_check
    check (document_type in (
        'demand_letter', 'reminder_1', 'reminder_2', 'reminder_3', 'final_reminder',
        'cancellation_review', 'bba', 'allotment_letter', 'other'
    ));

create table public.document_bank_accounts (
    id uuid primary key default gen_random_uuid(),
    account_key text not null unique check (account_key ~ '^[a-z0-9_]+$'),
    display_label text not null check (char_length(display_label) between 3 and 80),
    is_active boolean not null default true,
    created_by uuid references public.app_profiles(user_id),
    created_at timestamptz not null default now()
);

create table public.document_bank_account_versions (
    id uuid primary key default gen_random_uuid(),
    bank_account_id uuid not null references public.document_bank_accounts(id),
    version_no integer not null check (version_no > 0),
    version_status text not null check (version_status in ('active', 'superseded', 'retired')),
    company_name text not null,
    bank_name text not null,
    account_number text not null check (account_number ~ '^[0-9]+$'),
    ifsc_code text not null check (ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
    branch_address text not null,
    verification_status text not null default 'user_provided'
        check (verification_status in ('user_provided', 'verified', 'rejected')),
    supplied_at date not null,
    supersedes_version_id uuid references public.document_bank_account_versions(id),
    created_by uuid references public.app_profiles(user_id),
    created_at timestamptz not null default now(),
    superseded_at timestamptz,
    unique (bank_account_id, version_no)
);

create unique index document_bank_account_versions_one_active_idx
    on public.document_bank_account_versions(bank_account_id) where version_status = 'active';

alter table public.document_bank_accounts enable row level security;
alter table public.document_bank_account_versions enable row level security;

create policy "Document bank accounts visible to document roles" on public.document_bank_accounts
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal'])));
create policy "Document bank versions visible to document roles" on public.document_bank_account_versions
    for select to authenticated using ((select crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal'])));

revoke all on table public.document_bank_accounts, public.document_bank_account_versions from public, anon, authenticated;
grant select on table public.document_bank_accounts, public.document_bank_account_versions to authenticated;

create trigger audit_document_bank_accounts after insert or update or delete on public.document_bank_accounts
    for each row execute function crm_private.log_document_generator_change();
create trigger audit_document_bank_account_versions after insert or update or delete on public.document_bank_account_versions
    for each row execute function crm_private.log_document_generator_change();

insert into public.document_bank_accounts (id, account_key, display_label) values
    ('20000000-0000-4000-8000-000000000001', 'yes_bank_1221', 'Yes Bank 1221'),
    ('20000000-0000-4000-8000-000000000002', 'kotak_9832', 'Kotak 9832'),
    ('20000000-0000-4000-8000-000000000003', 'hdfc_3970', 'HDFC 3970'),
    ('20000000-0000-4000-8000-000000000004', 'pnb_0996', 'PNB 0996'),
    ('20000000-0000-4000-8000-000000000005', 'kotak_9063', 'Kotak 9063');

insert into public.document_bank_account_versions (
    id, bank_account_id, version_no, version_status, company_name, bank_name,
    account_number, ifsc_code, branch_address, verification_status, supplied_at
) values
    ('21000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',1,'active','Keltech Infrastructure Ltd.','Yes Bank','051563700001221','YESB0000515','Yes Bank Ltd., Ground Floor, Plot No. 82, Sector 5, Rajinder Nagar, Ghaziabad, U.P.','user_provided','2026-07-15'),
    ('21000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002',1,'active','Keltech Infrastructure Ltd.','Kotak Mahindra Bank','3112859832','KKBK0004590','I. P. Extension, Patparganj, Delhi-110092','user_provided','2026-07-15'),
    ('21000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003',1,'active','Keltech Infrastructure Ltd.','HDFC Bank','50200110883970','HDFC0000422','VC 1, near Income Tax Office, Sector-1, Vaishali, Ghaziabad, U.P. - 201019','user_provided','2026-07-15'),
    ('21000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000004',1,'active','Keltech Infrastructure Ltd.','Punjab National Bank','0619102100000996','PUNB0061910','New Delhi-Greater Kailash-2 (South East Delhi), Delhi - 110048','user_provided','2026-07-15'),
    ('21000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000005',1,'active','Keltech Infrastructure Ltd.','Kotak Mahindra Bank','3111919063','KKBK0004590','I. P. Extension, Patparganj, Delhi-110092','user_provided','2026-07-15');

create or replace function crm_private.canonicalize_document_bank_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    requested_version_id uuid;
    selected record;
begin
    if nullif(new.final_values ->> 'bank.account_version_id', '') is null then
        return new;
    end if;
    begin
        requested_version_id := (new.final_values ->> 'bank.account_version_id')::uuid;
    exception when others then
        raise exception 'bank.account_version_id must be a valid uuid';
    end;
    select a.display_label, v.* into selected
    from public.document_bank_account_versions v
    join public.document_bank_accounts a on a.id = v.bank_account_id
    where v.id = requested_version_id and v.version_status = 'active' and a.is_active;
    if selected.id is null then raise exception 'Selected document bank account is not active'; end if;
    new.final_values := new.final_values || jsonb_build_object(
        'bank.account_version_id', selected.id,
        'bank.display_label', selected.display_label,
        'bank.company_name', selected.company_name,
        'bank.bank_name', selected.bank_name,
        'bank.account_no', selected.account_number,
        'bank.ifsc_code', selected.ifsc_code,
        'bank.branch_address', selected.branch_address,
        'bank.verification_status', selected.verification_status,
        'bank_company', selected.company_name,
        'bank_name', selected.bank_name,
        'bank_account', selected.account_number,
        'bank_ifsc', selected.ifsc_code,
        'bank_branch', selected.branch_address
    );
    return new;
end;
$$;

revoke all on function crm_private.canonicalize_document_bank_snapshot() from public, anon, authenticated;
create trigger canonicalize_generated_document_bank_snapshot
    before insert on public.generated_document_versions
    for each row execute function crm_private.canonicalize_document_bank_snapshot();

-- Promote the initial preview fixture into a source-derived candidate while retaining its hard issuance block.
update public.document_templates set
    template_key = 'dev_source_demand_letter_v1',
    name = 'DEVELOPMENT - Source-derived demand letter candidate',
    business_owner = 'Pending business and legal approval'
where id = '10000000-0000-4000-8000-000000000001';

update public.document_template_versions set
    template_file_reference = 'docs/document-generator/templates/demand-letter-template-v1.docx',
    template_checksum = '7271c3686a1dbdbf3f6f2d4706ba4de92683ddbf468ec4d5ca1eba2bdc8236af',
    placeholder_schema = '{"development_only":true,"notice":"SOURCE-DERIVED CANDIDATE - NOT APPROVED","mapping":"docs/document-generator/templates/placeholder-mapping.md","bank_selection":"versioned_required","calculation_fields_editable":true}'::jsonb,
    calculation_configuration = '{"mode":"milestone_plus_previous_unpaid","editable":true,"taxes_credits_interest_blocked":true,"production_issue_blocked":true}'::jsonb,
    reminder_configuration = '{"days_after_issue":10,"next_stage":"reminder_1","requires_positive_balance":true,"issuance_blocked":true}'::jsonb
where id = '10000000-0000-4000-8000-000000000002';

insert into public.document_templates (id, document_type, template_key, name, business_owner, is_development_placeholder) values
    ('22000000-0000-4000-8000-000000000001','reminder_1','dev_source_reminder_1_v1','DEVELOPMENT - Source-derived Reminder 1 candidate','Pending business and legal approval',true),
    ('22000000-0000-4000-8000-000000000002','final_reminder','dev_source_final_reminder_v1','DEVELOPMENT - Source-derived final reminder candidate','Pending business and legal approval',true);

insert into public.document_template_versions (
    id, template_id, version_no, version_status, template_file_reference, template_checksum,
    placeholder_schema, numbering_configuration, calculation_configuration,
    approval_policy, reminder_configuration, is_development_placeholder
) values
    ('23000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001',1,'development','docs/document-generator/templates/reminder-1-template-v1.docx','39a6eb29c52b9fc0339bfadecb2848440889f0ccc209935934a314877ccf9a31','{"development_only":true,"mapping":"docs/document-generator/templates/placeholder-mapping.md","bank_selection":"versioned_required"}'::jsonb,'{"blocked":true}'::jsonb,'{"inherits_reviewed_demand_snapshot":true}'::jsonb,'approval_required','{"days_after_previous_stage":2,"next_stage":"reminder_2","issuance_blocked":true}'::jsonb,true),
    ('23000000-0000-4000-8000-000000000002','22000000-0000-4000-8000-000000000002',1,'development','docs/document-generator/templates/final-reminder-template-v1.docx','8cc9053ffcc9440fc553fb50945f8d914e8c8275c12f8805ab24db7954a78724','{"development_only":true,"mapping":"docs/document-generator/templates/placeholder-mapping.md","legal_wording_approved":false,"bank_selection":"versioned_required"}'::jsonb,'{"blocked":true}'::jsonb,'{"inherits_reviewed_demand_snapshot":true,"interest_rule_blocked":true}'::jsonb,'restricted_issue','{"terminal_stage":true,"issuance_blocked":true}'::jsonb,true);

insert into public.document_generation_constant_versions (
    id, configuration_key, version_no, version_status, values_snapshot, is_development_placeholder
) values (
    '24000000-0000-4000-8000-000000000001','demand_reminder_cadence',1,'development',
    '{"source":"user_provided_2026_07_15","requires_positive_unallocated_balance":true,"stages":[{"stage":"reminder_1","days_after_previous_stage":10},{"stage":"reminder_2","days_after_previous_stage":2},{"stage":"reminder_3","days_after_previous_stage":3},{"stage":"final_reminder","days_after_previous_stage":0}],"issuance_blocked_until_templates_and_rules_approved":true}'::jsonb,
    false
);

update public.operational_demand_cases
set calculation_mode = 'milestone_plus_previous_unpaid'
where calculation_mode = 'manual_review' and workflow_status in ('eligible','drafting');

create or replace function crm_private.set_document_demand_calculation_mode()
returns trigger language plpgsql set search_path = '' as $$
begin
    if new.calculation_mode = 'manual_review' then new.calculation_mode := 'milestone_plus_previous_unpaid'; end if;
    return new;
end;
$$;
revoke all on function crm_private.set_document_demand_calculation_mode() from public, anon, authenticated;
create trigger set_document_demand_calculation_mode
    before insert on public.operational_demand_cases
    for each row execute function crm_private.set_document_demand_calculation_mode();

create or replace view public.document_bank_account_workspace
with (security_invoker = true)
as
select a.id as bank_account_id, a.account_key, a.display_label, v.id as account_version_id,
    v.version_no, v.company_name, v.bank_name, v.account_number, right(v.account_number,4) as account_last4,
    v.ifsc_code, v.branch_address, v.verification_status, v.supplied_at
from public.document_bank_accounts a
join public.document_bank_account_versions v on v.bank_account_id=a.id and v.version_status='active'
where a.is_active and crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal']);

create or replace view public.document_reminder_policy
with (security_invoker = true)
as
select stage.value ->> 'stage' as stage,
    (stage.value ->> 'days_after_previous_stage')::integer as days_after_previous_stage,
    stage.ordinality::integer as stage_order,
    c.version_no as policy_version_no,
    c.values_snapshot ->> 'source' as policy_source,
    (c.values_snapshot ->> 'issuance_blocked_until_templates_and_rules_approved')::boolean as issuance_blocked
from public.document_generation_constant_versions c
cross join lateral jsonb_array_elements(c.values_snapshot -> 'stages') with ordinality as stage(value, ordinality)
where c.configuration_key='demand_reminder_cadence' and c.version_status='development'
  and crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal']);

create or replace view public.document_workflow_notification_inbox
with (security_invoker = true)
as
select
    'document_reminder:' || d.id::text || ':' || latest.document_type as notification_id,
    'document_reminder'::text as notification_kind,
    d.id as demand_case_id,
    d.trigger_key,
    d.unit_id,
    u.tower,
    u.floor_raw,
    cr.name_masked as customer_display_name,
    latest.document_id as previous_document_id,
    latest.document_type as previous_document_type,
    case latest.document_type
        when 'demand_letter' then 'reminder_1'
        when 'reminder_1' then 'reminder_2'
        when 'reminder_2' then 'reminder_3'
        when 'reminder_3' then 'final_reminder'
    end::text as next_document_type,
    latest.issued_at,
    latest.issued_at + make_interval(days => case latest.document_type
        when 'demand_letter' then 10 when 'reminder_1' then 2
        when 'reminder_2' then 3 when 'reminder_3' then 0
    end) as due_at,
    case
        when now()::date > (latest.issued_at + make_interval(days => case latest.document_type when 'demand_letter' then 10 when 'reminder_1' then 2 when 'reminder_2' then 3 when 'reminder_3' then 0 end))::date then 'overdue'
        when now()::date = (latest.issued_at + make_interval(days => case latest.document_type when 'demand_letter' then 10 when 'reminder_1' then 2 when 'reminder_2' then 3 when 'reminder_3' then 0 end))::date then 'due_today'
        else 'scheduled'
    end::text as reminder_status,
    d.current_balance,
    latest.issued_at as notification_created_at,
    true as issuance_blocked
from public.operational_demand_cases d
join public.effective_units u on u.unit_id=d.unit_id
left join public.customer_redactions cr on cr.unit_id=d.unit_id
join lateral (
    select gd.id as document_id, gd.document_type, v.issued_at
    from public.generated_documents gd
    join public.generated_document_versions v on v.document_id=gd.id and v.lifecycle_state='issued'
    where gd.demand_case_id=d.id
    order by v.issued_at desc, v.version_no desc limit 1
) latest on true
where d.workflow_status in ('issued','partially_paid','overdue','final_escalation')
  and coalesce(d.current_balance,0) > 0
  and latest.document_type in ('demand_letter','reminder_1','reminder_2','reminder_3')
  and crm_private.has_app_role(array['admin','management','crm_staff','accounts']);

create or replace view public.document_generator_context
with (security_invoker = true)
as
select c.*, cr.name_masked as customer_name_masked, cr.city_raw as customer_city,
    '10000000-0000-4000-8000-000000000002'::uuid as development_template_version_id,
    true as development_only,
    'SOURCE-DERIVED CANDIDATE - NOT AN APPROVED LETTER'::text as preview_notice,
    greatest(coalesce(prior.prior_due_amount,0)-coalesce(receipts.received_amount,0),0)::numeric(14,2) as previous_unpaid_candidate,
    (coalesce(c.due_amount,0)+greatest(coalesce(prior.prior_due_amount,0)-coalesce(receipts.received_amount,0),0))::numeric(14,2) as candidate_net_demand,
    true as calculation_review_required
from public.document_generator_candidates c
left join public.customer_redactions cr on cr.unit_id=c.unit_id
left join lateral (
    select sum(coalesce(p.due_amount,0)) as prior_due_amount
    from public.effective_payment_plan_rows p
    where p.unit_id=c.unit_id
      and p.sequence_no < (select current_row.sequence_no from public.effective_payment_plan_rows current_row where current_row.id=c.payment_plan_row_id and current_row.source_kind=c.payment_plan_source_kind)
) prior on true
left join lateral (
    select sum(greatest(coalesce(r.total_received_amount,r.credit_amount,0),0)) as received_amount
    from public.effective_receipt_rows r where r.unit_id=c.unit_id
) receipts on true
where crm_private.has_app_role(array['admin','management','crm_staff']);

revoke all on table public.document_bank_account_workspace, public.document_reminder_policy,
    public.document_workflow_notification_inbox, public.document_generator_context
    from public, anon, authenticated;
grant select on table public.document_bank_account_workspace, public.document_reminder_policy,
    public.document_workflow_notification_inbox, public.document_generator_context
    to authenticated;

comment on table public.document_bank_account_versions is 'Append-only version history for user-provided bank details used in document snapshots.';
comment on view public.document_bank_account_workspace is 'Active bank-account dropdown contract for authorised document roles.';
comment on view public.document_reminder_policy is 'User-provided reminder cadence; issuance remains blocked until production approvals.';
comment on view public.document_workflow_notification_inbox is 'Derived reminder notifications from issued-document metadata and positive demand balances; no history is mutated.';
comment on view public.document_generator_context is 'Masked source-derived demand draft context with editable previous-unpaid calculation candidate.';
