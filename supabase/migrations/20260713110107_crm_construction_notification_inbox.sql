-- Durable in-app CRM notifications for construction-linked collection eligibility.
-- Imported payment-plan rows remain immutable; notification records store operational evidence snapshots only.

alter table public.collection_construction_trigger_dispositions
    add column construction_payment_plan_link_id uuid references public.construction_payment_plan_links(id),
    add column milestone_id uuid references public.construction_milestones(id),
    add column milestone_label_snapshot text,
    add column payment_plan_milestone_snapshot text,
    add column due_percent_snapshot numeric,
    add column due_amount_snapshot numeric,
    add column payment_plan_raw_values_snapshot jsonb not null default '{}'::jsonb,
    add column construction_completed_at timestamptz,
    add column became_eligible_at timestamptz;

alter table public.collection_construction_trigger_disposition_versions
    drop constraint if exists collection_construction_trigger_disposition_versions_disposition_status_check,
    drop constraint if exists collection_construction_trigger_dispos_disposition_status_check;

alter table public.collection_construction_trigger_disposition_versions
    add constraint collection_trigger_disposition_status_check
    check (disposition_status in ('pending', 'acknowledged', 'dismissed', 'withdrawn'));

create index collection_construction_trigger_dispositions_link_idx
    on public.collection_construction_trigger_dispositions (construction_payment_plan_link_id);
create index collection_construction_trigger_dispositions_milestone_idx
    on public.collection_construction_trigger_dispositions (milestone_id);
create index collection_construction_trigger_disposition_status_idx
    on public.collection_construction_trigger_disposition_versions (disposition_status, created_at desc)
    where version_status = 'active';

create or replace function crm_private.materialize_construction_collection_notification(
    target_link_id uuid,
    target_progress_version_id uuid,
    acting_user uuid
)
returns void
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    evidence record;
    target_trigger_key text;
    current_version public.collection_construction_trigger_disposition_versions%rowtype;
begin
    select
        l.id as link_id,
        l.unit_id,
        l.payment_plan_source_kind,
        l.payment_plan_row_id,
        lv.milestone_id,
        mv.label as milestone_label,
        pp.milestone_raw as payment_plan_milestone,
        pp.due_percent,
        pp.due_amount,
        pp.raw_values as payment_plan_raw_values,
        pv.effective_at as construction_completed_at,
        pv.created_at as became_eligible_at
      into evidence
    from public.construction_payment_plan_links l
    join public.construction_payment_plan_link_versions lv
      on lv.link_id = l.id
     and lv.version_status = 'active'
     and lv.review_status = 'approved'
    join public.construction_milestone_versions mv
      on mv.milestone_id = lv.milestone_id
     and mv.version_status = 'active'
     and mv.is_active
     and mv.collection_relevant
    join public.construction_unit_progress p
      on p.unit_id = l.unit_id
     and p.milestone_id = lv.milestone_id
    join public.construction_unit_progress_versions pv
      on pv.progress_id = p.id
     and pv.id = target_progress_version_id
     and pv.version_status = 'active'
     and pv.progress_status = 'completed'
    join public.effective_payment_plan_rows pp
      on pp.id = l.payment_plan_row_id
     and pp.unit_id = l.unit_id
     and pp.source_kind = l.payment_plan_source_kind
    where l.id = target_link_id;

    if evidence.link_id is null or acting_user is null then
        return;
    end if;

    target_trigger_key := md5(concat_ws(':', evidence.link_id::text, target_progress_version_id::text));

    insert into public.collection_construction_trigger_dispositions (
        trigger_key,
        unit_id,
        construction_progress_version_id,
        payment_plan_source_kind,
        payment_plan_row_id,
        created_by,
        construction_payment_plan_link_id,
        milestone_id,
        milestone_label_snapshot,
        payment_plan_milestone_snapshot,
        due_percent_snapshot,
        due_amount_snapshot,
        payment_plan_raw_values_snapshot,
        construction_completed_at,
        became_eligible_at
    ) values (
        target_trigger_key,
        evidence.unit_id,
        target_progress_version_id,
        evidence.payment_plan_source_kind,
        evidence.payment_plan_row_id,
        acting_user,
        evidence.link_id,
        evidence.milestone_id,
        evidence.milestone_label,
        evidence.payment_plan_milestone,
        evidence.due_percent,
        evidence.due_amount,
        coalesce(evidence.payment_plan_raw_values, '{}'::jsonb),
        evidence.construction_completed_at,
        evidence.became_eligible_at
    )
    on conflict (trigger_key) do update set
        construction_payment_plan_link_id = excluded.construction_payment_plan_link_id,
        milestone_id = excluded.milestone_id,
        milestone_label_snapshot = coalesce(public.collection_construction_trigger_dispositions.milestone_label_snapshot, excluded.milestone_label_snapshot),
        payment_plan_milestone_snapshot = coalesce(public.collection_construction_trigger_dispositions.payment_plan_milestone_snapshot, excluded.payment_plan_milestone_snapshot),
        due_percent_snapshot = coalesce(public.collection_construction_trigger_dispositions.due_percent_snapshot, excluded.due_percent_snapshot),
        due_amount_snapshot = coalesce(public.collection_construction_trigger_dispositions.due_amount_snapshot, excluded.due_amount_snapshot),
        payment_plan_raw_values_snapshot = case
            when public.collection_construction_trigger_dispositions.payment_plan_raw_values_snapshot = '{}'::jsonb
            then excluded.payment_plan_raw_values_snapshot
            else public.collection_construction_trigger_dispositions.payment_plan_raw_values_snapshot
        end,
        construction_completed_at = coalesce(public.collection_construction_trigger_dispositions.construction_completed_at, excluded.construction_completed_at),
        became_eligible_at = coalesce(public.collection_construction_trigger_dispositions.became_eligible_at, excluded.became_eligible_at);

    perform 1
    from public.collection_construction_trigger_dispositions d
    where d.trigger_key = target_trigger_key
    for update;

    select v.*
      into current_version
    from public.collection_construction_trigger_disposition_versions v
    where v.trigger_key = target_trigger_key
      and v.version_status = 'active'
    for update;

    if current_version.id is null then
        insert into public.collection_construction_trigger_disposition_versions (
            trigger_key, version_no, disposition_status, disposition_note, created_by
        ) values (
            target_trigger_key, 1, 'pending', 'Created automatically when construction made collection eligible.', acting_user
        );
    elsif current_version.disposition_status = 'withdrawn' then
        update public.collection_construction_trigger_disposition_versions
        set version_status = 'superseded', superseded_at = now()
        where id = current_version.id;

        insert into public.collection_construction_trigger_disposition_versions (
            trigger_key,
            version_no,
            supersedes_version_id,
            disposition_status,
            disposition_note,
            created_by
        ) values (
            target_trigger_key,
            current_version.version_no + 1,
            current_version.id,
            'pending',
            'Eligibility restored after construction or mapping review.',
            acting_user
        );
    end if;
end;
$$;

create or replace function crm_private.withdraw_construction_collection_notifications(
    target_progress_id uuid,
    target_link_id uuid,
    target_milestone_id uuid,
    acting_user uuid,
    withdrawal_note text
)
returns void
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    notification record;
begin
    if acting_user is null then
        return;
    end if;

    for notification in
        select d.trigger_key, v.id as version_id, v.version_no
        from public.collection_construction_trigger_dispositions d
        join public.construction_unit_progress_versions pv
          on pv.id = d.construction_progress_version_id
        join public.collection_construction_trigger_disposition_versions v
          on v.trigger_key = d.trigger_key
         and v.version_status = 'active'
        where v.disposition_status <> 'withdrawn'
          and (target_progress_id is null or pv.progress_id = target_progress_id)
          and (target_link_id is null or d.construction_payment_plan_link_id = target_link_id)
          and (target_milestone_id is null or d.milestone_id = target_milestone_id)
        for update of v
    loop
        update public.collection_construction_trigger_disposition_versions
        set version_status = 'superseded', superseded_at = now()
        where id = notification.version_id;

        insert into public.collection_construction_trigger_disposition_versions (
            trigger_key,
            version_no,
            supersedes_version_id,
            disposition_status,
            disposition_note,
            created_by
        ) values (
            notification.trigger_key,
            notification.version_no + 1,
            notification.version_id,
            'withdrawn',
            coalesce(nullif(trim(withdrawal_note), ''), 'Collection eligibility was withdrawn.'),
            acting_user
        );
    end loop;
end;
$$;

create or replace function crm_private.sync_notifications_from_construction_progress()
returns trigger
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    progress_record public.construction_unit_progress%rowtype;
    target_link_id uuid;
begin
    select p.* into progress_record
    from public.construction_unit_progress p
    where p.id = new.progress_id;

    if new.version_status = 'active' and new.progress_status = 'completed' then
        for target_link_id in
            select l.id
            from public.construction_payment_plan_links l
            join public.construction_payment_plan_link_versions lv
              on lv.link_id = l.id
             and lv.version_status = 'active'
             and lv.review_status = 'approved'
            where l.unit_id = progress_record.unit_id
              and lv.milestone_id = progress_record.milestone_id
        loop
            perform crm_private.materialize_construction_collection_notification(target_link_id, new.id, new.created_by);
        end loop;
    elsif new.version_status = 'active' and new.progress_status = 'reopened' then
        perform crm_private.withdraw_construction_collection_notifications(
            new.progress_id,
            null,
            null,
            new.created_by,
            coalesce(new.correction_reason, 'Construction progress was reopened.')
        );
    end if;

    return new;
end;
$$;

create or replace function crm_private.sync_notifications_from_payment_link()
returns trigger
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    link_record public.construction_payment_plan_links%rowtype;
    progress_version_id uuid;
begin
    select l.* into link_record
    from public.construction_payment_plan_links l
    where l.id = new.link_id;

    perform crm_private.withdraw_construction_collection_notifications(
        null,
        new.link_id,
        case when new.review_status = 'approved' then null else new.milestone_id end,
        new.created_by,
        'Payment-plan mapping no longer makes this notification eligible.'
    );

    if new.version_status = 'active' and new.review_status = 'approved' then
        select pv.id into progress_version_id
        from public.construction_unit_progress p
        join public.construction_unit_progress_versions pv
          on pv.progress_id = p.id
         and pv.version_status = 'active'
         and pv.progress_status = 'completed'
        where p.unit_id = link_record.unit_id
          and p.milestone_id = new.milestone_id;

        if progress_version_id is not null then
            perform crm_private.materialize_construction_collection_notification(new.link_id, progress_version_id, new.created_by);
        end if;
    end if;

    return new;
end;
$$;

drop trigger if exists sync_crm_notifications_from_construction_progress
    on public.construction_unit_progress_versions;
create trigger sync_crm_notifications_from_construction_progress
after insert on public.construction_unit_progress_versions
for each row execute function crm_private.sync_notifications_from_construction_progress();

drop trigger if exists sync_crm_notifications_from_payment_link
    on public.construction_payment_plan_link_versions;
create trigger sync_crm_notifications_from_payment_link
after insert on public.construction_payment_plan_link_versions
for each row execute function crm_private.sync_notifications_from_payment_link();

-- Materialize any eligibility that existed before this migration.
do $$
declare
    candidate record;
begin
    for candidate in
        select l.id as link_id, pv.id as progress_version_id, pv.created_by
        from public.construction_payment_plan_links l
        join public.construction_payment_plan_link_versions lv
          on lv.link_id = l.id
         and lv.version_status = 'active'
         and lv.review_status = 'approved'
        join public.construction_milestone_versions mv
          on mv.milestone_id = lv.milestone_id
         and mv.version_status = 'active'
         and mv.is_active
         and mv.collection_relevant
        join public.construction_unit_progress p
          on p.unit_id = l.unit_id
         and p.milestone_id = lv.milestone_id
        join public.construction_unit_progress_versions pv
          on pv.progress_id = p.id
         and pv.version_status = 'active'
         and pv.progress_status = 'completed'
    loop
        perform crm_private.materialize_construction_collection_notification(
            candidate.link_id,
            candidate.progress_version_id,
            candidate.created_by
        );
    end loop;
end;
$$;

create or replace view public.crm_notification_inbox
with (security_invoker = true)
as
select
    d.trigger_key as notification_id,
    'construction_collection_trigger'::text as notification_kind,
    d.unit_id,
    u.tower,
    u.floor_raw,
    d.milestone_id,
    coalesce(d.milestone_label_snapshot, m.code, 'Construction milestone') as milestone_label,
    d.payment_plan_source_kind,
    d.payment_plan_row_id,
    d.payment_plan_milestone_snapshot as payment_plan_milestone_raw,
    d.due_percent_snapshot as due_percent,
    d.due_amount_snapshot as due_amount,
    d.payment_plan_raw_values_snapshot as payment_plan_raw_values,
    d.construction_progress_version_id,
    d.construction_completed_at,
    d.became_eligible_at,
    v.disposition_status as notification_status,
    v.disposition_note as notification_note,
    v.version_no,
    v.created_at as status_changed_at,
    v.created_by as status_changed_by,
    coalesce(nullif(actor.display_name, ''), actor.email, v.created_by::text) as status_changed_by_name,
    coalesce(contact.customer_display_name, cr.name_masked) as customer_display_name,
    cr.city_raw as customer_city,
    l.balance_amount as ledger_balance_amount,
    case
        when coalesce(l.demand_total, 0) > 0
         and coalesce(l.receipt_credit_total, 0) <= coalesce(l.demand_total, 0)
            then greatest(coalesce(l.demand_total, 0) - coalesce(l.receipt_credit_total, 0), 0)
        else greatest(coalesce(l.balance_amount, 0), 0)
    end::numeric(14, 2) as financial_pending_amount,
    d.created_at as notification_created_at
from public.collection_construction_trigger_dispositions d
join public.collection_construction_trigger_disposition_versions v
  on v.trigger_key = d.trigger_key
 and v.version_status = 'active'
join public.effective_units u on u.unit_id = d.unit_id
left join public.construction_milestones m on m.id = d.milestone_id
left join public.app_profiles actor on actor.user_id = v.created_by
left join public.customer_redactions cr on cr.unit_id = d.unit_id
left join lateral crm_private.collection_customer_contact(d.unit_id) contact on true
left join public.ledger_unit_summaries l on l.unit_id = d.unit_id
where crm_private.has_app_role(array['admin', 'management', 'crm_staff']);

revoke all on function crm_private.materialize_construction_collection_notification(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function crm_private.withdraw_construction_collection_notifications(uuid, uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function crm_private.sync_notifications_from_construction_progress() from public, anon, authenticated;
revoke all on function crm_private.sync_notifications_from_payment_link() from public, anon, authenticated;

revoke all on table public.crm_notification_inbox from public, anon, authenticated;
grant select on table public.crm_notification_inbox to authenticated;

comment on view public.crm_notification_inbox is
    'Durable in-app CRM notification inbox. Notifications snapshot construction and payment-plan evidence but never create collection cases or financial records.';
