-- Booking version history, edit, and cancel workflow.
-- Imported Excel tables remain immutable source evidence. This slice mutates
-- only the operational overlay tables created in migration 006.

create or replace function public.update_operational_booking(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_booking_id uuid := nullif(request ->> 'booking_id', '')::uuid;
    request_unit_id text := nullif(trim(request ->> 'unit_id'), '');
    target_unit_id text;
    new_plan_version_id uuid;
    next_version_no integer;
    customer_row jsonb;
    plan_line jsonb;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can edit operational bookings';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    if target_booking_id is null then
        raise exception 'booking_id is required';
    end if;

    if nullif(request ->> 'booking_date', '') is null then
        raise exception 'booking_date is required';
    end if;

    if jsonb_typeof(coalesce(request -> 'customers', '[]'::jsonb)) <> 'array' then
        raise exception 'customers must be an array';
    end if;

    if jsonb_typeof(coalesce(request -> 'payment_plan_lines', '[]'::jsonb)) <> 'array' then
        raise exception 'payment_plan_lines must be an array';
    end if;

    if jsonb_array_length(coalesce(request -> 'payment_plan_lines', '[]'::jsonb)) = 0 then
        raise exception 'At least one payment-plan line is required';
    end if;

    if not exists (
        select 1
        from jsonb_array_elements(coalesce(request -> 'customers', '[]'::jsonb)) as customer(value)
        where coalesce(nullif(customer.value ->> 'applicant_kind', ''), 'primary') = 'primary'
          and (
              nullif(customer.value ->> 'name_raw', '') is not null
              or nullif(customer.value ->> 'mobile_raw', '') is not null
          )
    ) then
        raise exception 'Primary customer name or mobile is required';
    end if;

    select b.unit_id
      into target_unit_id
    from public.operational_bookings b
    where b.id = target_booking_id
      and b.workflow_status = 'active'
    for update;

    if target_unit_id is null then
        raise exception 'Active operational booking % does not exist', target_booking_id;
    end if;

    if request_unit_id is not null and request_unit_id <> target_unit_id then
        raise exception 'Booking % does not belong to unit %', target_booking_id, request_unit_id;
    end if;

    update public.operational_bookings
       set booking_date = nullif(request ->> 'booking_date', '')::date,
           bba_date = nullif(request ->> 'bba_date', '')::date,
           agreement_date = nullif(request ->> 'agreement_date', '')::date,
           broker_raw = nullif(request ->> 'broker_raw', ''),
           funding_raw = nullif(request ->> 'funding_raw', ''),
           funding_bucket = nullif(request ->> 'funding_bucket', ''),
           status_raw = coalesce(nullif(request ->> 'status_raw', ''), 'Booked'),
           status_bucket = coalesce(nullif(request ->> 'status_bucket', ''), 'sold'),
           booking_note = nullif(request ->> 'booking_note', ''),
           updated_by = acting_user
     where id = target_booking_id;

    delete from public.operational_booking_customers
     where booking_id = target_booking_id;

    for customer_row in
        select value from jsonb_array_elements(coalesce(request -> 'customers', '[]'::jsonb))
    loop
        insert into public.operational_booking_customers (
            booking_id,
            unit_id,
            applicant_kind,
            sequence_no,
            name_raw,
            mobile_raw,
            email_raw,
            pan_raw,
            uid_raw,
            address_raw,
            city_raw,
            created_by,
            updated_by
        )
        values (
            target_booking_id,
            target_unit_id,
            coalesce(nullif(customer_row ->> 'applicant_kind', ''), 'primary'),
            coalesce(nullif(customer_row ->> 'sequence_no', '')::integer, 1),
            nullif(customer_row ->> 'name_raw', ''),
            nullif(customer_row ->> 'mobile_raw', ''),
            nullif(customer_row ->> 'email_raw', ''),
            nullif(customer_row ->> 'pan_raw', ''),
            nullif(customer_row ->> 'uid_raw', ''),
            nullif(customer_row ->> 'address_raw', ''),
            nullif(customer_row ->> 'city_raw', ''),
            acting_user,
            acting_user
        );
    end loop;

    update public.operational_payment_plan_versions
       set version_status = 'superseded',
           superseded_at = coalesce(superseded_at, now()),
           updated_by = acting_user
     where booking_id = target_booking_id
       and version_status = 'active';

    select coalesce(max(version_no), 0) + 1
      into next_version_no
    from public.operational_payment_plan_versions
    where booking_id = target_booking_id;

    insert into public.operational_payment_plan_versions (
        booking_id,
        unit_id,
        version_no,
        version_status,
        version_note,
        created_by,
        updated_by
    )
    values (
        target_booking_id,
        target_unit_id,
        next_version_no,
        'active',
        nullif(request ->> 'payment_plan_note', ''),
        acting_user,
        acting_user
    )
    returning id into new_plan_version_id;

    for plan_line in
        select value from jsonb_array_elements(coalesce(request -> 'payment_plan_lines', '[]'::jsonb))
    loop
        if nullif(plan_line ->> 'sequence_no', '') is null then
            raise exception 'Payment-plan sequence_no is required';
        end if;

        insert into public.operational_payment_plan_lines (
            plan_version_id,
            unit_id,
            sequence_no,
            due_date,
            milestone_raw,
            basis_raw,
            due_percent,
            base_amount,
            service_tax_amount,
            gst_percent,
            gst_amount,
            total_amount,
            raw_values,
            created_by,
            updated_by
        )
        values (
            new_plan_version_id,
            target_unit_id,
            (plan_line ->> 'sequence_no')::integer,
            nullif(plan_line ->> 'due_date', '')::date,
            coalesce(plan_line ->> 'milestone_raw', ''),
            nullif(plan_line ->> 'basis_raw', ''),
            nullif(plan_line ->> 'due_percent', '')::numeric,
            nullif(plan_line ->> 'base_amount', '')::numeric,
            nullif(plan_line ->> 'service_tax_amount', '')::numeric,
            nullif(plan_line ->> 'gst_percent', '')::numeric,
            nullif(plan_line ->> 'gst_amount', '')::numeric,
            nullif(plan_line ->> 'total_amount', '')::numeric,
            coalesce(plan_line -> 'raw_values', '{}'::jsonb),
            acting_user,
            acting_user
        );
    end loop;

    return target_booking_id;
end;
$$;

create or replace function public.cancel_operational_booking(request jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, crm_private, pg_temp
as $$
declare
    acting_user uuid := auth.uid();
    target_booking_id uuid := nullif(request ->> 'booking_id', '')::uuid;
    note text := nullif(trim(request ->> 'cancellation_note'), '');
    cancelled_booking_id uuid;
begin
    if acting_user is null then
        raise exception 'Authenticated user required';
    end if;

    if not crm_private.has_app_role(array['admin', 'management']) then
        raise exception 'Only admin or management can cancel operational bookings';
    end if;

    if request is null or jsonb_typeof(request) <> 'object' then
        raise exception 'request must be a JSON object';
    end if;

    if target_booking_id is null then
        raise exception 'booking_id is required';
    end if;

    if note is null then
        raise exception 'cancellation_note is required';
    end if;

    update public.operational_bookings
       set workflow_status = 'cancelled',
           cancelled_at = now(),
           cancelled_by = acting_user,
           cancellation_note = note,
           updated_by = acting_user
     where id = target_booking_id
       and workflow_status = 'active'
    returning id into cancelled_booking_id;

    if cancelled_booking_id is null then
        raise exception 'Active operational booking % does not exist', target_booking_id;
    end if;

    return cancelled_booking_id;
end;
$$;

revoke all on function public.update_operational_booking(jsonb) from public, anon, authenticated;
revoke all on function public.cancel_operational_booking(jsonb) from public, anon, authenticated;
grant execute on function public.update_operational_booking(jsonb) to authenticated;
grant execute on function public.cancel_operational_booking(jsonb) to authenticated;

create or replace view public.operational_booking_history
with (security_invoker = true)
as
select
    ob.id,
    ob.unit_id,
    ob.workflow_status,
    ob.booking_date,
    ob.bba_date,
    ob.agreement_date,
    ob.broker_raw,
    ob.funding_raw,
    ob.funding_bucket,
    ob.status_raw,
    ob.status_bucket,
    ob.booking_note,
    ob.source_kind,
    ob.created_by,
    ob.updated_by,
    ob.created_at,
    ob.updated_at,
    ob.cancelled_at,
    ob.cancelled_by,
    ob.cancellation_note,
    active_plan.id as active_payment_plan_version_id,
    active_plan.version_no as active_payment_plan_version_no,
    coalesce(version_counts.version_count, 0)::integer as payment_plan_version_count,
    coalesce(active_plan.line_count, 0)::integer as active_payment_plan_line_count,
    coalesce(active_plan.total_amount, 0)::numeric(14, 2) as active_payment_plan_total
from public.operational_bookings ob
left join lateral (
    select
        v.id,
        v.version_no,
        count(l.id)::integer as line_count,
        sum(
            coalesce(
                l.total_amount,
                case
                    when l.base_amount is not null
                      or l.service_tax_amount is not null
                      or l.gst_amount is not null
                        then coalesce(l.base_amount, 0)
                           + coalesce(l.service_tax_amount, 0)
                           + coalesce(l.gst_amount, 0)
                    else null
                end,
                0
            )
        )::numeric(14, 2) as total_amount
    from public.operational_payment_plan_versions v
    left join public.operational_payment_plan_lines l on l.plan_version_id = v.id
    where v.booking_id = ob.id
      and v.version_status = 'active'
    group by v.id, v.version_no
) active_plan on true
left join lateral (
    select count(*)::integer as version_count
    from public.operational_payment_plan_versions v
    where v.booking_id = ob.id
) version_counts on true
where crm_private.current_app_role() is not null;

create or replace view public.operational_payment_plan_version_history
with (security_invoker = true)
as
select
    v.id,
    v.booking_id,
    v.unit_id,
    v.version_no,
    v.version_status,
    v.source_kind,
    v.version_note,
    v.created_by,
    v.updated_by,
    v.created_at,
    v.updated_at,
    v.superseded_at,
    count(l.id)::integer as line_count,
    sum(
        coalesce(
            l.total_amount,
            case
                when l.base_amount is not null
                  or l.service_tax_amount is not null
                  or l.gst_amount is not null
                    then coalesce(l.base_amount, 0)
                       + coalesce(l.service_tax_amount, 0)
                       + coalesce(l.gst_amount, 0)
                else null
            end,
            0
        )
    )::numeric(14, 2) as total_amount
from public.operational_payment_plan_versions v
join public.operational_bookings ob on ob.id = v.booking_id
left join public.operational_payment_plan_lines l on l.plan_version_id = v.id
where crm_private.current_app_role() is not null
group by
    v.id,
    v.booking_id,
    v.unit_id,
    v.version_no,
    v.version_status,
    v.source_kind,
    v.version_note,
    v.created_by,
    v.updated_by,
    v.created_at,
    v.updated_at,
    v.superseded_at;

revoke all on table public.operational_booking_history from public, anon, authenticated;
revoke all on table public.operational_payment_plan_version_history from public, anon, authenticated;
grant select on public.operational_booking_history to authenticated;
grant select on public.operational_payment_plan_version_history to authenticated;

comment on function public.update_operational_booking(jsonb) is
    'Edits an active operational booking and creates a new active payment-plan version while superseding prior operational plan versions.';
comment on function public.cancel_operational_booking(jsonb) is
    'Cancels an active operational booking so effective views return to imported/source state without deleting history.';
comment on view public.operational_booking_history is
    'Read-only history of operational bookings, including cancelled records and active payment-plan version summary.';
comment on view public.operational_payment_plan_version_history is
    'Read-only history of operational payment-plan versions and totals.';
