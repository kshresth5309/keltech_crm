-- Execute as postgres in one transaction with a temporary ledger_refresh_input(payload jsonb).
set local lock_timeout = '5s';
set local statement_timeout = '25s';

lock table public.units, public.import_batches, public.import_issues, public.issue_reviews,
  public.operational_bookings, public.operational_receipt_entries, public.customer_field_edits,
  public.unit_field_edits, public.construction_payment_plan_links,
  public.construction_payment_plan_link_versions, public.operational_demand_cases,
  public.generated_documents, public.demand_receipt_allocations in share row exclusive mode;

do $refresh$
declare
    payload jsonb := (select i.payload from pg_temp.ledger_refresh_input i);
    refresh_id uuid;
    retired_id uuid;
    table_name text;
    column_list text;
    value_list text;
    row_count integer;
    table_names constant text[] := array[
      'units', 'customers', 'bookings', 'loans', 'co_applicants', 'charge_lines',
      'payment_plan_milestones', 'demand_lines', 'receipt_lines', 'office_remarks',
      'import_issues', 'status_history', 'import_source_files',
      'construction_payment_plan_link_versions', 'customer_redaction_cache'
    ];
begin
    if (select count(*) from public.import_batches) <> 1
      or (select count(*) from public.units) <> 360
      or (select count(*) from public.payment_plan_milestones) <> 3554
      or (select count(*) from public.demand_lines) <> 2150
      or (select count(*) from public.receipt_lines) <> 2096 then
        raise exception 'Production baseline changed';
    end if;
    if exists (select 1 from public.operational_bookings where workflow_status = 'active')
      or exists (select 1 from public.operational_receipt_entries where workflow_status = 'active')
      or exists (select 1 from public.demand_receipt_allocations where receipt_source_kind = 'imported_excel')
      or exists (select 1 from public.issue_reviews)
      or exists (select 1 from public.unit_field_edits)
      or (select count(*) from public.customer_field_edits) <> 1
      or not exists (select 1 from public.customer_field_edits where unit_id = 'K1-1404') then
        raise exception 'CRM dependencies changed since reconciliation';
    end if;
    if (select count(*) from pg_temp.ledger_refresh_input) <> 1
      or jsonb_array_length(payload->'units') is distinct from 360
      or jsonb_array_length(payload->'payment_plan_milestones') is distinct from 3549
      or jsonb_array_length(payload->'demand_lines') is distinct from 2159
      or jsonb_array_length(payload->'receipt_lines') is distinct from 2114
      or jsonb_array_length(payload->'charge_lines') is distinct from 1355
      or jsonb_array_length(payload->'import_source_files') is distinct from 5 then
        raise exception 'December snapshot count mismatch';
    end if;

    create temporary table refresh_units on commit drop as
    select src.* from jsonb_populate_recordset(null::public.units, payload->'units') src;
    alter table refresh_units add primary key (unit_id);
    if exists (select 1 from refresh_units n full join public.units o using (unit_id)
      where n.unit_id is null or o.unit_id is null or n.tower is distinct from o.tower) then
        raise exception 'December unit IDs differ from production inventory';
    end if;

    create temporary table refresh_plans on commit drop as
    select src.* from jsonb_populate_recordset(null::public.payment_plan_milestones,
      payload->'payment_plan_milestones') src;
    alter table refresh_plans add primary key (unit_id, sequence_no);

    create temporary table refresh_plan_refs on commit drop as
    select payment_plan_row_id as id from public.construction_payment_plan_links where payment_plan_source_kind = 'imported_excel'
    union select payment_plan_row_id from public.operational_demand_cases where payment_plan_source_kind = 'imported_excel'
    union select payment_plan_row_id from public.generated_documents where payment_plan_source_kind = 'imported_excel'
    union select payment_plan_row_id from public.collection_construction_trigger_dispositions where payment_plan_source_kind = 'imported_excel';

    update refresh_plans n set id = o.id
    from public.payment_plan_milestones o join refresh_plan_refs r on r.id = o.id
    where o.unit_id = n.unit_id and o.source_row = n.source_row
      and o.milestone_raw = n.milestone_raw and o.due_amount is not distinct from n.due_amount
      and o.due_percent is not distinct from n.due_percent;
    if (select count(*) from refresh_plan_refs) <> 32
      or (select count(*) from refresh_plans where id is not null) <> 31 then
        raise exception 'Referenced payment plan matches differ from the reviewed mapping';
    end if;
    select o.id into strict retired_id from public.payment_plan_milestones o
      join refresh_plan_refs r using (id)
      where not exists (select 1 from refresh_plans n where n.id = o.id)
        and o.unit_id = 'K2-1201A' and o.source_row = 42 and o.milestone_bucket = 'superstructure';
    if exists (select 1 from public.operational_demand_cases where payment_plan_row_id = retired_id)
      or exists (select 1 from public.generated_documents where payment_plan_row_id = retired_id)
      or exists (select 1 from public.collection_construction_trigger_dispositions where payment_plan_row_id = retired_id) then
        raise exception 'Retired payment plan row now has a demand workflow';
    end if;
    if not exists (select 1 from refresh_plans where unit_id = 'K2-1201A'
        and source_row = 42 and milestone_bucket = 'possession') then
        raise exception 'Retired payment plan replacement does not match';
    end if;

    create schema keltech_ledger_backup_20261207;
    revoke all on schema keltech_ledger_backup_20261207 from public, anon, authenticated, service_role;
    foreach table_name in array table_names loop
        execute format('create table keltech_ledger_backup_20261207.%1$I as select * from public.%1$I', table_name);
        execute format('revoke all on keltech_ledger_backup_20261207.%I from public, anon, authenticated, service_role', table_name);
        execute format('alter table keltech_ledger_backup_20261207.%I enable row level security', table_name);
    end loop;

    insert into public.import_batches (status, source_system, notes)
    values ('running', 'keltech_excel_ledgers', 'December 2026 ledger refresh')
    returning id into refresh_id;

    update public.units o set
        import_batch_id = refresh_id, floor_raw = n.floor_raw, raw_flat_no = n.raw_flat_no,
        unit_type_raw = coalesce(n.unit_type_raw, o.unit_type_raw),
        current_status_raw = n.current_status_raw, status_bucket = n.status_bucket,
        funding_raw = n.funding_raw, funding_bucket = n.funding_bucket,
        area_bba_sq_ft = n.area_bba_sq_ft, diff_area_sq_ft = n.diff_area_sq_ft,
        super_area_sq_ft = n.super_area_sq_ft, price_psf = n.price_psf,
        total_due_with_tax = n.total_due_with_tax, amount_received_with_tax = n.amount_received_with_tax,
        balance_amount = n.balance_amount, bsp_due_pct = n.bsp_due_pct, total_received_pct = n.total_received_pct,
        broker_raw = n.broker_raw, source_file = n.source_file, source_sheet = n.source_sheet,
        source_row = n.source_row, imported_at = now()
    from refresh_units n where o.unit_id = n.unit_id;

    update public.construction_payment_plan_link_versions v
       set version_status = 'superseded', superseded_at = now()
      from public.construction_payment_plan_links l
     where l.id = v.link_id and l.payment_plan_source_kind = 'imported_excel'
       and l.payment_plan_row_id = retired_id and v.version_status = 'active';
    get diagnostics row_count = row_count;
    if row_count <> 1 then
        raise exception 'Expected one active construction link to retire';
    end if;

    -- The backup preserves the old source row and its historical link identity.
    delete from public.payment_plan_milestones o where not exists (select 1 from refresh_plans n where n.id = o.id);
    update public.payment_plan_milestones o set
        import_batch_id = refresh_id, sequence_no = n.sequence_no, milestone_raw = n.milestone_raw,
        milestone_bucket = n.milestone_bucket, due_percent = n.due_percent, due_amount = n.due_amount,
        raw_values = n.raw_values, source_file = n.source_file, source_sheet = n.source_sheet,
        source_row = n.source_row, imported_at = now()
    from refresh_plans n where o.id = n.id;
    insert into public.payment_plan_milestones
        (import_batch_id, unit_id, sequence_no, milestone_raw, milestone_bucket, due_percent,
         due_amount, raw_values, source_file, source_sheet, source_row)
    select refresh_id, unit_id, sequence_no, milestone_raw, milestone_bucket, due_percent,
           due_amount, raw_values, source_file, source_sheet, source_row
      from refresh_plans where id is null;

    foreach table_name in array array['customers', 'bookings', 'loans', 'co_applicants',
        'charge_lines', 'demand_lines', 'receipt_lines', 'office_remarks', 'import_issues',
        'status_history', 'import_source_files'] loop
        if table_name not in ('status_history', 'import_source_files') then
            execute format('delete from public.%I', table_name);
        end if;
        select string_agg(format('%I', key), ', ' order by key),
               string_agg(format('n.%I', key), ', ' order by key)
          into column_list, value_list
          from jsonb_object_keys((payload->table_name)->0) as keys(key)
         where key <> 'tower' or table_name = 'import_source_files';
        if column_list is not null then
            execute format('insert into public.%1$I (import_batch_id, %2$s)
              select $2, %3$s from jsonb_populate_recordset(null::public.%1$I, $1) as n',
              table_name, column_list, value_list) using payload->table_name, refresh_id;
        end if;
        execute format('select count(*) from public.%I where import_batch_id = $1', table_name)
          into row_count using refresh_id;
        if row_count <> jsonb_array_length(payload->table_name) then
            raise exception 'Refresh row count differs for %', table_name;
        end if;
    end loop;

    perform crm_private.refresh_customer_redaction(u.unit_id) from refresh_units u;
    if (select count(*) from public.customer_redaction_cache) <> (select count(*) from public.customers)
      or (select count(*) from public.payment_plan_milestones where import_batch_id = refresh_id) <> 3549 then
        raise exception 'Refreshed payment plan or customer cache count is wrong';
    end if;
    update public.import_batches set status = 'completed', completed_at = now() where id = refresh_id;
end;
$refresh$;
