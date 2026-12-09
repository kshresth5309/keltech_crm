-- Run inside a transaction. Supply reviewed changes in pg_temp.payment_plan_review(payload jsonb).
set local lock_timeout = '5s';
lock table public.payment_plan_milestones, public.units, public.import_batches,
    public.construction_payment_plan_links, public.collection_construction_trigger_dispositions,
    public.operational_demand_cases, public.generated_documents in share row exclusive mode;

do $reconcile$
declare
    batch constant uuid := 'e51e5fe1-1232-42ec-a563-629765d41657';
    change record;
    prior public.payment_plan_milestones;
    revised public.payment_plan_milestones;
    found_id uuid;
begin
    if (select count(*) from pg_temp.payment_plan_review) <> 1
       or (select count(*) from public.units where import_batch_id = batch) <> 360
       or (select count(*) from public.payment_plan_milestones where import_batch_id = batch) <> 3549
       or (select jsonb_array_length(payload) from pg_temp.payment_plan_review) is distinct from 872 then
        raise exception 'Payment plan baseline or review payload changed';
    end if;

    create temporary table reviewed_plan_changes on commit drop as
    select c.value->'before' as old_row, c.value->'after' as new_row
    from pg_temp.payment_plan_review p cross join lateral jsonb_array_elements(p.payload) c;

    -- Check all touched rows against the approved baseline before changing any of them.
    for change in select * from reviewed_plan_changes loop
        prior := jsonb_populate_record(null::public.payment_plan_milestones, nullif(change.old_row,'null'));
        revised := jsonb_populate_record(null::public.payment_plan_milestones, nullif(change.new_row,'null'));
        if coalesce(prior.unit_id, revised.unit_id) is null
           or (prior.unit_id is not null and revised.unit_id is not null
               and (prior.unit_id,prior.source_file,prior.source_sheet,prior.source_row)
               is distinct from (revised.unit_id,revised.source_file,revised.source_sheet,revised.source_row)) then
            raise exception 'Invalid payment plan source identity';
        end if;
        select p.id into found_id from public.payment_plan_milestones p
        where p.import_batch_id = batch and p.unit_id = coalesce(prior.unit_id,revised.unit_id)
          and p.source_sheet = coalesce(prior.source_sheet,revised.source_sheet)
          and p.source_row = coalesce(prior.source_row,revised.source_row);
        if prior.unit_id is null then
            if found_id is not null then raise exception 'New source row already exists'; end if;
            continue;
        end if;
        if not exists (select 1 from public.payment_plan_milestones p where p.id = found_id
             and (p.source_file,p.sequence_no,p.milestone_raw,p.milestone_bucket,p.due_percent,p.due_amount,p.raw_values)
             is not distinct from (prior.source_file,prior.sequence_no,prior.milestone_raw,prior.milestone_bucket,prior.due_percent,prior.due_amount,prior.raw_values)) then
            raise exception 'Payment plan source row changed: % row %', prior.unit_id,prior.source_row;
        end if;
        if revised.unit_id is null or
           (revised.milestone_raw,revised.due_amount,revised.due_percent)
           is distinct from (prior.milestone_raw,prior.due_amount,prior.due_percent) then
            if exists(select 1 from public.construction_payment_plan_links where payment_plan_row_id=found_id)
               or exists(select 1 from public.collection_construction_trigger_dispositions where payment_plan_row_id=found_id)
               or exists(select 1 from public.operational_demand_cases where payment_plan_row_id=found_id)
               or exists(select 1 from public.generated_documents where payment_plan_row_id=found_id) then
                raise exception 'A CRM workflow uses this row: % row %', prior.unit_id,prior.source_row;
            end if;
        end if;
    end loop;

    create schema keltech_plan_reconciliation_backup_20261209;
    revoke all on schema keltech_plan_reconciliation_backup_20261209 from public, anon, authenticated, service_role;
    create table keltech_plan_reconciliation_backup_20261209.payment_plan_milestones as
        select p.* from public.payment_plan_milestones p where p.import_batch_id = batch;
    revoke all on keltech_plan_reconciliation_backup_20261209.payment_plan_milestones from public, anon, authenticated, service_role;
    alter table keltech_plan_reconciliation_backup_20261209.payment_plan_milestones enable row level security;

    delete from public.payment_plan_milestones p using reviewed_plan_changes r
    where p.import_batch_id=batch and r.new_row='null'
      and p.unit_id=r.old_row->>'unit_id' and p.source_sheet=r.old_row->>'source_sheet'
      and p.source_row=(r.old_row->>'source_row')::integer;

    update public.payment_plan_milestones p set sequence_no=-p.sequence_no
    from reviewed_plan_changes r where p.import_batch_id=batch and r.new_row<>'null'
      and p.unit_id=r.old_row->>'unit_id' and p.source_sheet=r.old_row->>'source_sheet'
      and p.source_row=(r.old_row->>'source_row')::integer
      and r.old_row->>'sequence_no' <> r.new_row->>'sequence_no';

    update public.payment_plan_milestones p set sequence_no=n.sequence_no, milestone_raw=n.milestone_raw,
      milestone_bucket=n.milestone_bucket, due_percent=n.due_percent, due_amount=n.due_amount, raw_values=n.raw_values
    from reviewed_plan_changes r cross join lateral jsonb_populate_record(null::public.payment_plan_milestones, nullif(r.new_row,'null')) n
    where p.import_batch_id=batch and n.unit_id is not null
      and p.unit_id=r.old_row->>'unit_id' and p.source_sheet=r.old_row->>'source_sheet'
      and p.source_row=(r.old_row->>'source_row')::integer;

    insert into public.payment_plan_milestones (import_batch_id, unit_id, sequence_no, milestone_raw,
      milestone_bucket, due_percent, due_amount, raw_values, source_file, source_sheet, source_row)
    select batch, n.unit_id,n.sequence_no,n.milestone_raw,n.milestone_bucket,n.due_percent,n.due_amount,
           n.raw_values,n.source_file,n.source_sheet,n.source_row
    from reviewed_plan_changes r cross join lateral jsonb_populate_record(null::public.payment_plan_milestones, nullif(r.new_row,'null')) n
    where r.old_row='null';

    if (select count(*) from public.payment_plan_milestones where import_batch_id=batch) <> 3551
       or exists (select 1 from public.payment_plan_milestones where import_batch_id=batch and sequence_no<=0) then
        raise exception 'Unexpected resulting payment plan rows';
    end if;
end;
$reconcile$;
