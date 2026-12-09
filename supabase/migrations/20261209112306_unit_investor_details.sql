create table public.unit_investor_details (
    unit_id text primary key references public.units(unit_id) on delete restrict,
    investor_name text,
    investor_status_raw text,
    net_payable_inr numeric(14, 2),
    source_file text not null,
    source_sheet text not null,
    source_row integer not null check (source_row > 4),
    source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
    imported_at timestamptz not null default now()
);

comment on column public.unit_investor_details.net_payable_inr is
    'Workbook net payable allocated to the investor/RC/OC/etc.; not a customer balance or proof of payout. Null means not supplied.';

alter table public.unit_investor_details enable row level security;
revoke all on table public.unit_investor_details from public, anon, authenticated, service_role;
grant select on table public.unit_investor_details to authenticated;

create policy unit_investor_details_read on public.unit_investor_details
    for select to authenticated
    using ((select crm_private.has_app_role(array['admin', 'management', 'accounts'])));
