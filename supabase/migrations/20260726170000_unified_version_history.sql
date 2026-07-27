-- Unified, read-only history surface. Existing evidence and operational version
-- records remain the systems of record; this migration creates no history table.

create or replace function crm_private.redact_history_value(value jsonb)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
    item record;
    result jsonb;
    key_name text;
begin
    if redact_history_value.value is null or crm_private.has_app_role(array['admin','management','accounts']) then
        return redact_history_value.value;
    end if;

    if jsonb_typeof(redact_history_value.value) = 'array' then
        select coalesce(jsonb_agg(crm_private.redact_history_value(element)), '[]'::jsonb)
        into result from jsonb_array_elements(redact_history_value.value) element;
        return result;
    end if;

    if jsonb_typeof(redact_history_value.value) <> 'object' then
        return redact_history_value.value;
    end if;

    result := '{}'::jsonb;
    for item in
        select pair.key_name, pair.item_value
        from jsonb_each(redact_history_value.value) as pair(key_name, item_value)
    loop
        key_name := regexp_replace(lower(item.key_name), '[^a-z0-9]+', '_', 'g');
        result := result || jsonb_build_object(
            item.key_name,
            case
                when key_name in (
                    'name','name_raw','customer_name','customer_name_raw','applicant_name',
                    'co_applicant_name','mobile','mobile_raw','phone','phone_raw','email',
                    'email_raw','pan','pan_raw','uid','uid_raw','aadhaar','aadhaar_raw',
                    'address','address_raw','delivery_recipient','contacted_party',
                    'contacted_party_raw','account_number','nameraw','customername',
                    'customernameraw','applicantname','coapplicantname','mobileraw',
                    'mobilenumber','phoneraw','phonenumber','emailraw','customeremail',
                    'panraw','uidraw','aadhaarraw','addressraw','deliveryrecipient',
                    'contactedparty','contactedpartyraw','accountnumber'
                ) then to_jsonb('[REDACTED]'::text)
                else crm_private.redact_history_value(item.item_value)
            end
        );
    end loop;
    return result;
end;
$$;

revoke all on function crm_private.redact_history_value(jsonb) from public, anon;
grant execute on function crm_private.redact_history_value(jsonb) to authenticated;

create or replace view public.unified_history
with (security_invoker = true)
as
with events as (
    select
        ('status_history:' || h.id)::text as history_id,
        h.id as source_id,
        h.unit_id,
        'ledger'::text as module,
        'unit_status'::text as entity_type,
        h.unit_id::text as entity_id,
        'imported'::text as action,
        coalesce(h.effective_date::timestamptz, h.imported_at) as occurred_at,
        null::uuid as actor_user_id,
        'Excel import'::text as actor_label,
        'imported_evidence'::text as source_kind,
        'Imported evidence'::text as source_label,
        h.source_file::text as source_table,
        ('Imported status: ' || coalesce(h.status_raw, h.status_bucket, 'Unknown'))::text as summary,
        null::jsonb as before_values,
        jsonb_build_object('status_raw',h.status_raw,'status_bucket',h.status_bucket,'status_source',h.status_source,
            'source_file',h.source_file,'source_sheet',h.source_sheet,'source_row',h.source_row) as after_values,
        array['status_raw','status_bucket']::text[] as changed_fields,
        ('/units?unit=' || h.unit_id)::text as related_path,
        'Unit'::text as related_label
    from public.status_history h

    union all
    select
        ('crm_change_log:' || c.id), c.id, c.entity_unit_id,
        case
            when c.source_table like 'customer%' then 'unit'
            when c.source_table like '%booking%' then 'booking'
            when c.source_table like '%receipt%' then 'receipt'
            else 'unit'
        end,
        c.entity_type, coalesce(c.entity_row_id::text,c.entity_unit_id), c.action, c.created_at,
        c.actor_user_id, coalesce(p.display_name,c.actor_user_id::text,'System'),
        'operational_edit','Operational edit',c.source_table,
        (replace(c.entity_type,'_',' ') || ' ' || c.action || ': ' || c.field_name),
        jsonb_build_object(c.field_name,c.old_value), jsonb_build_object(c.field_name,c.new_value),
        array[c.field_name]::text[],
        case when c.entity_unit_id is null then null else '/units?unit=' || c.entity_unit_id end,
        'Unit'
    from public.crm_change_log c
    left join public.app_profiles p on p.user_id=c.actor_user_id

    union all
    select
        ('operational_booking:' || b.id), b.id, b.unit_id, 'booking','booking',b.id::text,
        case when b.workflow_status='cancelled' then 'cancel' when b.workflow_status='superseded' then 'supersede' else 'save' end,
        greatest(b.created_at,b.updated_at,coalesce(b.cancelled_at,b.created_at)),
        coalesce(b.cancelled_by,b.updated_by,b.created_by), coalesce(coalesce(b.cancelled_by,b.updated_by,b.created_by)::text,'System'),
        'operational_edit','Operational edit','operational_bookings',
        ('Booking ' || replace(b.workflow_status,'_',' ')), null,
        jsonb_build_object('booking_date',b.booking_date,'bba_date',b.bba_date,'agreement_date',b.agreement_date,
            'broker_raw',b.broker_raw,'funding_raw',b.funding_raw,'status_raw',b.status_raw,
            'workflow_status',b.workflow_status,'booking_note',b.booking_note,'cancellation_note',b.cancellation_note),
        array['booking_date','bba_date','agreement_date','broker_raw','funding_raw','status_raw','workflow_status']::text[],
        ('/units?unit=' || b.unit_id || '&focus=booking'), 'Booking'
    from public.operational_booking_history b

    union all
    select
        ('payment_plan_version:' || v.id),v.id,v.unit_id,'ledger','payment_plan',v.booking_id::text,
        case when v.version_no=1 then 'create' else 'revise' end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'operational_edit','Operational edit','operational_payment_plan_versions',
        ('Payment plan version ' || v.version_no || ' ' || v.version_status),
        case when prior.id is null then null else jsonb_build_object('version_no',prior.version_no,'line_count',prior.line_count,'total_amount',prior.total_amount) end,
        jsonb_build_object('version_no',v.version_no,'version_status',v.version_status,'line_count',v.line_count,'total_amount',v.total_amount,'version_note',v.version_note),
        array['version_no','version_status','line_count','total_amount','version_note']::text[],
        ('/ledger?unit=' || v.unit_id || '&view=payment-plan'),'Ledger'
    from public.operational_payment_plan_version_history v
    left join public.operational_payment_plan_version_history prior on prior.booking_id=v.booking_id and prior.version_no=v.version_no-1

    union all
    select
        ('operational_receipt:' || r.id),r.id,r.unit_id,'receipt','receipt',r.id::text,
        case when r.workflow_status='cancelled' then 'cancel' when r.supersedes_receipt_id is null then 'create' else 'revise' end,
        greatest(r.created_at,r.updated_at,coalesce(r.cancelled_at,r.created_at)),
        coalesce(r.cancelled_by,r.updated_by,r.created_by),coalesce(coalesce(r.cancelled_by,r.updated_by,r.created_by)::text,'System'),
        'operational_edit','Operational edit','operational_receipt_entries',
        ('Receipt ' || coalesce(r.receipt_no_raw,'entry') || ' ' || r.workflow_status),
        case when old.id is null then null else jsonb_build_object('receipt_date',old.receipt_date,'receipt_no_raw',old.receipt_no_raw,
            'mode_of_payment_raw',old.mode_of_payment_raw,'debit_amount',old.debit_amount,'credit_amount',old.credit_amount,
            'total_received_amount',old.total_received_amount,'receipt_note',old.receipt_note,'workflow_status',old.workflow_status) end,
        jsonb_build_object('receipt_date',r.receipt_date,'receipt_no_raw',r.receipt_no_raw,'mode_of_payment_raw',r.mode_of_payment_raw,
            'debit_amount',r.debit_amount,'credit_amount',r.credit_amount,'total_received_amount',r.total_received_amount,
            'receipt_note',r.receipt_note,'workflow_status',r.workflow_status,'cancellation_note',r.cancellation_note),
        array['receipt_date','receipt_no_raw','mode_of_payment_raw','debit_amount','credit_amount','total_received_amount','receipt_note','workflow_status']::text[],
        ('/ledger?unit=' || r.unit_id || '&view=receipts'),'Receipt'
    from public.operational_receipt_history r
    left join public.operational_receipt_history old on old.id=r.supersedes_receipt_id

    union all
    select
        ('collection_case_version:' || v.id),v.id,v.unit_id,'collection','collection_case',v.case_id::text,
        case when v.version_no=1 then 'create' else 'update' end,v.updated_at,v.updated_by,coalesce(v.updated_by::text,'System'),
        'operational_edit','Operational edit','collection_case_versions',
        ('Collection case ' || replace(v.collection_status,'_',' ')),
        case when old.id is null then null else jsonb_build_object('status',old.collection_status,'stage',old.collection_stage,'priority',old.priority,
            'owner_user_id',old.owner_user_id,'promised_amount',old.promised_amount,'promised_date',old.promised_date,'progress_note',old.progress_note) end,
        jsonb_build_object('status',v.collection_status,'stage',v.collection_stage,'priority',v.priority,'owner_user_id',v.owner_user_id,
            'promised_amount',v.promised_amount,'promised_date',v.promised_date,'hot_reason',v.hot_reason,'progress_note',v.progress_note),
        array['status','stage','priority','owner_user_id','promised_amount','promised_date','progress_note']::text[],
        ('/collections?unit=' || v.unit_id),'Collection'
    from public.collection_case_history v
    left join public.collection_case_history old on old.id=v.supersedes_version_id

    union all
    select
        ('collection_interaction:' || i.id),i.id,i.unit_id,'collection','collection_interaction',i.case_id::text,
        case when i.workflow_status='cancelled' then 'cancel' when i.supersedes_interaction_id is null then 'create' else 'update' end,
        i.updated_at,i.updated_by,coalesce(i.updated_by::text,'System'),'operational_edit','Operational edit','collection_interaction_entries',
        (replace(i.channel,'_',' ') || ' interaction: ' || replace(i.outcome,'_',' ')),
        case when old.id is null then null else jsonb_build_object('contacted_at',old.contacted_at,'channel',old.channel,'direction',old.direction,
            'contacted_party_raw',old.contacted_party_raw,'outcome',old.outcome,'conversation_note',old.conversation_note,'promised_amount',old.promised_amount) end,
        jsonb_build_object('contacted_at',i.contacted_at,'channel',i.channel,'direction',i.direction,'contacted_party_raw',i.contacted_party_raw,
            'outcome',i.outcome,'conversation_note',i.conversation_note,'promised_amount',i.promised_amount,'promised_date',i.promised_date,
            'workflow_status',i.workflow_status,'cancellation_note',i.cancellation_note),
        array['contacted_at','channel','direction','contacted_party_raw','outcome','conversation_note','promised_amount','promised_date','workflow_status']::text[],
        ('/collections?unit=' || i.unit_id),'Collection'
    from public.collection_interaction_history i
    left join public.collection_interaction_history old on old.id=i.supersedes_interaction_id

    union all
    select
        ('collection_follow_up:' || f.id),f.id,f.unit_id,'collection','collection_follow_up',f.case_id::text,
        case when f.workflow_status in ('cancelled','completed') then f.workflow_status when f.supersedes_follow_up_id is null then 'create' else 'update' end,
        f.updated_at,f.updated_by,coalesce(f.updated_by::text,'System'),'operational_edit','Operational edit','collection_follow_up_entries',
        (replace(f.follow_up_type,'_',' ') || ' follow-up ' || f.workflow_status),
        case when old.id is null then null else jsonb_build_object('due_at',old.due_at,'assigned_to',old.assigned_to,'priority',old.priority,
            'reason_note',old.reason_note,'completion_note',old.completion_note,'workflow_status',old.workflow_status) end,
        jsonb_build_object('due_at',f.due_at,'assigned_to',f.assigned_to,'priority',f.priority,'reason_note',f.reason_note,
            'completion_note',f.completion_note,'completed_at',f.completed_at,'workflow_status',f.workflow_status,'cancellation_note',f.cancellation_note),
        array['due_at','assigned_to','priority','reason_note','completion_note','workflow_status']::text[],
        ('/collections?unit=' || f.unit_id),'Collection'
    from public.collection_follow_up_history f
    left join public.collection_follow_up_history old on old.id=f.supersedes_follow_up_id

    union all
    select
        ('construction_progress_version:' || v.progress_version_id),v.progress_version_id,v.unit_id,'construction','construction_progress',v.milestone_id::text,
        v.batch_action,v.recorded_at,v.actor_user_id,coalesce(v.actor_display_name,v.actor_user_id::text,'System'),
        'operational_edit','Operational edit','construction_unit_progress_versions',
        (v.milestone_label || ' ' || v.progress_status),
        case when old.progress_version_id is null then null else jsonb_build_object('progress_status',old.progress_status,'effective_at',old.effective_at,
            'progress_note',old.progress_note,'correction_reason',old.correction_reason) end,
        jsonb_build_object('milestone',v.milestone_label,'progress_status',v.progress_status,'effective_at',v.effective_at,
            'progress_note',v.progress_note,'correction_reason',v.correction_reason,'tower',v.tower_snapshot,'floor',v.floor_raw_snapshot),
        array['progress_status','effective_at','progress_note','correction_reason']::text[],
        ('/construction?unit=' || v.unit_id),'Construction'
    from public.construction_progress_history v
    left join public.construction_progress_history old on old.unit_id=v.unit_id and old.milestone_id=v.milestone_id and old.version_no=v.version_no-1

    union all
    select
        ('unit_document_version:' || v.version_id),v.version_id,v.unit_id,'document','unit_document',v.document_id::text,
        case when v.version_no=1 then 'create' else 'update' end,v.created_at,v.created_by,coalesce(v.created_by_name,v.created_by::text,'System'),
        'operational_edit','Operational edit','unit_document_versions',('Document: ' || v.title),
        case when old.version_id is null then null else jsonb_build_object('title',old.title,'category',old.category,'document_url',old.document_url,
            'document_status',old.document_status,'notes',old.notes) end,
        jsonb_build_object('title',v.title,'category',v.category,'document_url',v.document_url,'document_status',v.document_status,'notes',v.notes),
        array['title','category','document_url','document_status','notes']::text[],
        ('/documents?unit=' || v.unit_id || '&document=' || v.document_id),'Document'
    from public.unit_document_history v
    left join public.unit_document_history old on old.document_id=v.document_id and old.version_no=v.version_no-1

    union all
    select
        ('generated_document_version:' || v.version_id),v.version_id,v.unit_id,'generated_document','generated_document',v.document_id::text,
        case when v.version_no=1 then 'create' else v.lifecycle_state end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'generated_document_event','Generated-document event','generated_document_versions',
        (replace(v.document_type,'_',' ') || ' ' || replace(v.lifecycle_state,'_',' ')),
        case when old.version_id is null then null else jsonb_build_object('lifecycle_state',old.lifecycle_state,'validation_state',old.validation_state,
            'final_values',old.final_values,'override_map',old.override_map,'document_number',old.document_number,'drive_url',old.drive_url) end,
        jsonb_build_object('lifecycle_state',v.lifecycle_state,'validation_state',v.validation_state,'source_snapshot',v.source_snapshot,
            'final_values',v.final_values,'override_map',v.override_map,'document_number',v.document_number,'drive_url',v.drive_url,
            'delivery_method',v.delivery_method,'delivery_recipient',v.delivery_recipient),
        array['lifecycle_state','validation_state','source_snapshot','final_values','override_map','document_number','drive_url','delivery']::text[],
        ('/document-generator?unit=' || v.unit_id || '&document=' || v.document_id),'Generated document'
    from public.generated_document_history v
    left join public.generated_document_history old on old.version_id=v.supersedes_version_id

    union all
    select
        ('operational_demand_event:' || e.id),e.id,e.unit_id,'generated_document','demand_event',e.demand_case_id::text,
        e.event_type,e.event_at,e.actor_user_id,coalesce(e.actor_user_id::text,'System'),
        'generated_document_event','Generated-document event','operational_demand_events',replace(e.event_type,'_',' '),null,
        jsonb_build_object('event_reason',e.event_reason,'evidence_snapshot',e.evidence_snapshot,'generated_document_id',e.generated_document_id,
            'generated_document_version_id',e.generated_document_version_id),array['event_reason','evidence_snapshot']::text[],
        case when e.generated_document_id is null then '/document-generator/demand?unit=' || e.unit_id
            else '/document-generator?unit=' || e.unit_id || '&document=' || e.generated_document_id end,
        'Generated document'
    from public.operational_demand_events e
    where crm_private.has_app_role(array['admin','management','crm_staff','accounts'])

    union all
    select
        ('demand_allocation_version:' || v.id),v.id,v.unit_id,'receipt','demand_receipt_allocation',v.allocation_id::text,
        case when v.allocation_state='reversed' then 'reverse' when v.version_no=1 then 'allocate' else 'update' end,v.created_at,v.confirmed_by,
        coalesce(v.confirmed_by::text,'System'),'operational_edit','Operational edit','demand_receipt_allocation_versions',
        ('Receipt allocation ' || v.allocation_state),
        case when old.id is null then null else jsonb_build_object('allocation_state',old.allocation_state,'allocated_amount',old.allocated_amount,
            'matching_source',old.matching_source,'confirmation_note',old.confirmation_note) end,
        jsonb_build_object('allocation_state',v.allocation_state,'allocated_amount',v.allocated_amount,'matching_source',v.matching_source,
            'confirmation_note',v.confirmation_note,'reversal_reason',v.reversal_reason),
        array['allocation_state','allocated_amount','matching_source','confirmation_note','reversal_reason']::text[],
        ('/ledger?unit=' || v.unit_id || '&view=receipts'),'Receipt'
    from public.demand_receipt_allocation_versions v
    left join public.demand_receipt_allocation_versions old on old.id=v.supersedes_version_id
    where crm_private.has_app_role(array['admin','management','crm_staff','accounts'])

    union all
    select
        ('construction_milestone_version:' || v.id),v.id,null,'construction','construction_milestone',v.milestone_id::text,
        case when v.version_no=1 then 'create' else 'update' end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'operational_edit','Operational edit','construction_milestone_versions',('Construction milestone: ' || v.label),
        case when old.id is null then null else jsonb_build_object('label',old.label,'description',old.description,'display_order',old.display_order,
            'is_active',old.is_active,'collection_relevant',old.collection_relevant,'change_note',old.change_note) end,
        jsonb_build_object('label',v.label,'description',v.description,'display_order',v.display_order,'is_active',v.is_active,
            'collection_relevant',v.collection_relevant,'change_note',v.change_note),
        array['label','description','display_order','is_active','collection_relevant','change_note']::text[],
        '/construction','Construction'
    from public.construction_milestone_versions v
    left join public.construction_milestone_versions old on old.milestone_id=v.milestone_id and old.version_no=v.version_no-1
    where crm_private.has_app_role(array['admin','management','construction_head','crm_staff'])

    union all
    select
        ('construction_plan_link_version:' || v.id),v.id,l.unit_id,'construction','construction_payment_plan_link',v.link_id::text,
        case when v.version_no=1 then 'create' else 'review' end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'operational_edit','Operational edit','construction_payment_plan_link_versions',('Payment-plan link ' || v.review_status),
        case when old.id is null then null else jsonb_build_object('review_status',old.review_status,'match_method',old.match_method,
            'confidence',old.confidence,'review_note',old.review_note) end,
        jsonb_build_object('review_status',v.review_status,'match_method',v.match_method,'confidence',v.confidence,'review_note',v.review_note),
        array['review_status','match_method','confidence','review_note']::text[],('/construction?unit=' || l.unit_id),'Construction'
    from public.construction_payment_plan_link_versions v
    join public.construction_payment_plan_links l on l.id=v.link_id
    left join public.construction_payment_plan_link_versions old on old.link_id=v.link_id and old.version_no=v.version_no-1
    where crm_private.has_app_role(array['admin','management','construction_head','crm_staff'])

    union all
    select
        ('collection_trigger_disposition_version:' || v.id),v.id,d.unit_id,'collection','collection_trigger_disposition',v.trigger_key,
        case when v.version_no=1 then 'create' else 'update' end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'operational_edit','Operational edit','collection_construction_trigger_disposition_versions',('Construction trigger ' || v.disposition_status),
        case when old.id is null then null else jsonb_build_object('disposition_status',old.disposition_status,'disposition_note',old.disposition_note) end,
        jsonb_build_object('disposition_status',v.disposition_status,'disposition_note',v.disposition_note),
        array['disposition_status','disposition_note']::text[],('/collections?unit=' || d.unit_id),'Collection'
    from public.collection_construction_trigger_disposition_versions v
    join public.collection_construction_trigger_dispositions d on d.trigger_key=v.trigger_key
    left join public.collection_construction_trigger_disposition_versions old on old.id=v.supersedes_version_id
    where crm_private.has_app_role(array['admin','management','crm_staff','accounts','legal'])

    union all
    select
        ('unit_document_deletion_request:' || r.id),r.id,d.unit_id,'document','unit_document_deletion',r.document_id::text,
        case when r.request_status='pending' then 'request_delete' else r.request_status end,coalesce(r.reviewed_at,r.requested_at),
        coalesce(r.reviewed_by,r.requested_by),coalesce(coalesce(r.reviewed_by,r.requested_by)::text,'System'),
        'operational_edit','Operational edit','unit_document_deletion_requests',('Document deletion ' || r.request_status),null,
        jsonb_build_object('request_status',r.request_status,'requested_at',r.requested_at,'reviewed_at',r.reviewed_at,'review_note',r.review_note),
        array['request_status','reviewed_at','review_note']::text[],('/documents?unit=' || d.unit_id || '&document=' || r.document_id),'Document'
    from public.unit_document_deletion_requests r
    join public.unit_documents d on d.id=r.document_id
    where crm_private.has_app_role(array['admin','management'])

    union all
    select
        ('document_template_version:' || v.id),v.id,null,'generated_document','document_template',v.template_id::text,
        case when v.version_no=1 then 'create' else 'version' end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'generated_document_event','Generated-document event','document_template_versions',('Template ' || t.name || ' v' || v.version_no),
        case when old.id is null then null else jsonb_build_object('version_status',old.version_status,'effective_date',old.effective_date,
            'approval_policy',old.approval_policy,'reminder_configuration',old.reminder_configuration) end,
        jsonb_build_object('version_status',v.version_status,'effective_date',v.effective_date,'approval_policy',v.approval_policy,
            'reminder_configuration',v.reminder_configuration,'approved_at',v.approved_at),
        array['version_status','effective_date','approval_policy','reminder_configuration']::text[],('/document-generator?template=' || v.template_id),'Generated document'
    from public.document_template_versions v
    join public.document_templates t on t.id=v.template_id
    left join public.document_template_versions old on old.template_id=v.template_id and old.version_no=v.version_no-1
    where crm_private.has_app_role(array['admin','management','crm_staff','accounts'])

    union all
    select
        ('document_constant_version:' || v.id),v.id,null,'generated_document','document_generation_constants',v.configuration_key,
        case when v.version_no=1 then 'create' else 'version' end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'generated_document_event','Generated-document event','document_generation_constant_versions',('Generation constants: ' || v.configuration_key),
        case when old.id is null then null else jsonb_build_object('version_status',old.version_status,'values_snapshot',old.values_snapshot) end,
        jsonb_build_object('version_status',v.version_status,'values_snapshot',v.values_snapshot,'approved_at',v.approved_at),
        array['version_status','values_snapshot']::text[],('/document-generator?configuration=' || v.configuration_key),'Generated document'
    from public.document_generation_constant_versions v
    left join public.document_generation_constant_versions old on old.configuration_key=v.configuration_key and old.version_no=v.version_no-1
    where crm_private.has_app_role(array['admin','management','crm_staff','accounts'])

    union all
    select
        ('document_bank_version:' || v.id),v.id,null,'generated_document','document_bank_account',v.bank_account_id::text,
        case when v.version_no=1 then 'create' else 'version' end,v.created_at,v.created_by,coalesce(v.created_by::text,'System'),
        'generated_document_event','Generated-document event','document_bank_account_versions',('Bank account: ' || a.display_label),
        case when old.id is null then null else jsonb_build_object('company_name',old.company_name,'bank_name',old.bank_name,
            'account_number',old.account_number,'ifsc_code',old.ifsc_code,'branch_address',old.branch_address,'verification_status',old.verification_status) end,
        jsonb_build_object('company_name',v.company_name,'bank_name',v.bank_name,'account_number',v.account_number,'ifsc_code',v.ifsc_code,
            'branch_address',v.branch_address,'verification_status',v.verification_status),
        array['company_name','bank_name','account_number','ifsc_code','branch_address','verification_status']::text[],
        ('/document-generator?bank=' || v.bank_account_id),'Generated document'
    from public.document_bank_account_versions v
    join public.document_bank_accounts a on a.id=v.bank_account_id
    left join public.document_bank_account_versions old on old.id=v.supersedes_version_id
    where crm_private.has_app_role(array['admin','management','crm_staff','accounts'])
), visible_events as (
    select e.* from events e where crm_private.current_app_role() is not null
)
select
    history_id,source_id,unit_id,module,entity_type,entity_id,action,occurred_at,
    actor_user_id,actor_label,source_kind,source_label,source_table,summary,
    crm_private.redact_history_value(before_values) as before_values,
    crm_private.redact_history_value(after_values) as after_values,
    changed_fields,related_path,related_label
from visible_events;

revoke all on table public.unified_history from public, anon, authenticated;
grant select on table public.unified_history to authenticated;

-- Source indexes support filtered keyset/range pagination without copying data.
create index if not exists idx_crm_change_log_created_at on public.crm_change_log(created_at desc, id desc);
create index if not exists idx_crm_change_log_unit_created on public.crm_change_log(entity_unit_id, created_at desc, id desc);
create index if not exists idx_crm_change_log_actor_created on public.crm_change_log(actor_user_id, created_at desc, id desc);
create index if not exists idx_status_history_unit_effective on public.status_history(unit_id, effective_date desc, id desc);
create index if not exists idx_operational_bookings_unit_updated on public.operational_bookings(unit_id, updated_at desc, id desc);
create index if not exists idx_operational_payment_plan_versions_unit_created on public.operational_payment_plan_versions(unit_id, created_at desc, id desc);
create index if not exists idx_operational_receipts_unit_updated on public.operational_receipt_entries(unit_id, updated_at desc, id desc);
create index if not exists idx_collection_case_versions_unit_updated on public.collection_case_versions(unit_id, updated_at desc, id desc);
create index if not exists idx_collection_interactions_unit_updated on public.collection_interaction_entries(unit_id, updated_at desc, id desc);
create index if not exists idx_collection_followups_unit_updated on public.collection_follow_up_entries(unit_id, updated_at desc, id desc);
create index if not exists idx_construction_progress_versions_created on public.construction_unit_progress_versions(created_at desc, id desc);
create index if not exists idx_unit_document_versions_created on public.unit_document_versions(created_at desc, id desc);
create index if not exists idx_generated_document_versions_unit_created on public.generated_document_versions(unit_id, created_at desc, id desc);
create index if not exists idx_operational_demand_events_unit_event on public.operational_demand_events(unit_id, event_at desc, id desc);
create index if not exists idx_demand_allocation_versions_unit_created on public.demand_receipt_allocation_versions(unit_id, created_at desc, id desc);

comment on view public.unified_history is
    'Role-filtered, PII-aware read model over existing imported evidence and operational version/event records. Read only; no history data is copied.';
