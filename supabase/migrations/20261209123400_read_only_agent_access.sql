-- A release operator provisions a dedicated login separately; no password in Git.
create role keltech_agent_reader nologin noinherit nobypassrls;
create schema keltech_agent_api;
revoke all on schema keltech_agent_api from public, anon, authenticated, service_role;
grant usage on schema keltech_agent_api to keltech_agent_reader;

create table crm_private.agent_read_access (
    issuer text not null,
    subject text not null,
    client_id text not null,
    user_id uuid not null references public.app_profiles(user_id) on delete cascade,
    revoked_at timestamptz,
    primary key (issuer, subject, client_id),
    check (issuer <> '' and subject <> '' and client_id <> '')
);

alter table crm_private.agent_read_access enable row level security;
revoke all on crm_private.agent_read_access from public, anon, authenticated, service_role, keltech_agent_reader;

-- The only data surface for the agent login. Explicitly limit this pilot to
-- Admin and Management, whose CRM view permits all units and collection cases.
create function keltech_agent_api.unit_summary(
    token_issuer text, token_subject text, token_client_id text, requested_unit text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    crm_user uuid;
    previous_claims text := current_setting('request.jwt.claims', true);
    previous_sub text := current_setting('request.jwt.claim.sub', true);
    summary jsonb;
begin
    if requested_unit is null or requested_unit !~ '^K[1-5]-[0-9]{3,4}[A-Z]?$' then
        return null;
    end if;
    select a.user_id into crm_user
    from crm_private.agent_read_access a
    join public.app_profiles p on p.user_id = a.user_id
    where a.issuer = token_issuer and a.subject = token_subject and a.client_id = token_client_id
      and a.revoked_at is null and p.is_active and p.role in ('admin', 'management');
    if crm_user is null then
        return null;
    end if;

    -- Existing effective views use auth.uid() for their explicit role gates.
    perform set_config('request.jwt.claims', jsonb_build_object('sub', crm_user, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', crm_user::text, true);
    select jsonb_build_object(
        'unit_id', unit.unit_id,
        'sales_status', unit.status_bucket,
        'sales_sub_status', unit.current_status_raw,
        'currency', 'INR',
        'customer_balance_inr', unit.balance_amount,
        'collection_pending_inr', collection.financial_pending_amount,
        'last_recorded_receipt_date', ledger.latest_receipt_date,
        'investor_name', investor.investor_name,
        'investor_status', investor.investor_status_raw,
        'investor_payable_inr', investor.net_payable_inr
    ) into summary
    from public.effective_units unit
    left join public.ledger_unit_summaries ledger using (unit_id)
    left join public.collection_worklist collection using (unit_id)
    left join public.unit_investor_details investor using (unit_id)
    where unit.unit_id = requested_unit;
    perform set_config('request.jwt.claims', coalesce(previous_claims, ''), true);
    perform set_config('request.jwt.claim.sub', coalesce(previous_sub, ''), true);
    return summary;
end;
$$;

revoke all on function keltech_agent_api.unit_summary(text, text, text, text)
    from public, anon, authenticated, service_role;
grant execute on function keltech_agent_api.unit_summary(text, text, text, text)
    to keltech_agent_reader;
