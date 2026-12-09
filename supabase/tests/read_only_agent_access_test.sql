begin;

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('10000000-0000-4000-a000-000000000101', 'agent-owner@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

update public.app_profiles set role = 'management', is_active = true
where user_id = '10000000-0000-4000-a000-000000000101';

insert into crm_private.agent_read_access (issuer, subject, client_id, user_id)
values ('https://auth.example.test/', 'owner', 'kai', '10000000-0000-4000-a000-000000000101');

insert into public.units (unit_id, tower, source_file, source_sheet, status_bucket, current_status_raw, balance_amount)
values ('K1-9999', 'K1', 'test.xlsm', 'Summary', 'active', 'Booked', 500.25);

insert into public.unit_investor_details
    (unit_id, investor_name, investor_status_raw, net_payable_inr, source_file, source_sheet, source_row, source_sha256)
values ('K1-9999', 'Example Investor', 'RC', 0, 'test.xlsx', 'Tower-A', 5, repeat('a', 64));

set local role keltech_agent_reader;
do $$
declare
    row_data jsonb;
begin
    row_data := keltech_agent_api.unit_summary('https://auth.example.test/', 'owner', 'kai', 'K1-9999');
    if row_data ->> 'sales_status' is distinct from 'active'
       or (row_data ->> 'customer_balance_inr')::numeric is distinct from 500.25
       or (row_data ->> 'investor_payable_inr')::numeric is distinct from 0
       or row_data ? 'source_file' then
        raise exception 'Unit summary fields differ from source';
    end if;
    if keltech_agent_api.unit_summary('https://auth.example.test/', 'owner', 'other', 'K1-9999') is not null
       or keltech_agent_api.unit_summary('https://auth.example.test/', 'owner', 'kai', 'K1-%') is not null then
        raise exception 'Out-of-scope lookup returned a record';
    end if;
    if has_table_privilege(current_user, 'public.units', 'select,update')
       or has_table_privilege(current_user, 'public.unit_investor_details', 'select,update')
       or has_schema_privilege(current_user, 'crm_private', 'usage')
       or has_function_privilege('authenticated', 'keltech_agent_api.unit_summary(text,text,text,text)', 'execute') then
        raise exception 'Unexpected table or function access';
    end if;
end;
$$;
reset role;

update public.app_profiles set is_active = false where user_id = '10000000-0000-4000-a000-000000000101';
set local role keltech_agent_reader;
do $$
begin
    if keltech_agent_api.unit_summary('https://auth.example.test/', 'owner', 'kai', 'K1-9999') is not null then
        raise exception 'Inactive CRM user returned a record';
    end if;
end;
$$;
reset role;
update public.app_profiles set is_active = true where user_id = '10000000-0000-4000-a000-000000000101';

update crm_private.agent_read_access set revoked_at = now() where client_id = 'kai' and subject = 'owner';
set local role keltech_agent_reader;
do $$
begin
    if keltech_agent_api.unit_summary('https://auth.example.test/', 'owner', 'kai', 'K1-9999') is not null then
        raise exception 'Revoked client returned a record';
    end if;
end;
$$;
reset role;

select '1..1';
select 'ok 1 - agent reads one unit and rejects unapproved, inactive and revoked access';

rollback;
