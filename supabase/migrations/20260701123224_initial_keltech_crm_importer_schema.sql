-- Keltech CRM importer-first schema for Supabase/Postgres.
-- Importer writes are expected to run with a server-side/admin connection.
-- RLS is enabled now so future app exposure starts from a locked-down baseline.

create extension if not exists "pgcrypto";

create table if not exists public.import_batches (
    id uuid primary key default gen_random_uuid(),
    started_at timestamptz not null default now(),
    completed_at timestamptz,
    status text not null default 'started'
        check (status in ('started', 'running', 'completed', 'failed')),
    source_system text not null default 'keltech_excel_ledgers',
    source_root text,
    dry_run boolean not null default false,
    notes text,
    metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.import_source_files (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid not null references public.import_batches(id) on delete cascade,
    tower text not null,
    source_file text not null,
    expected_units integer,
    summary_unit_count integer,
    ledger_unit_count integer,
    sheet_count integer,
    summary_title text,
    file_sha256 text,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    unique (import_batch_id, source_file)
);

create table if not exists public.units (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null unique,
    tower text not null,
    floor_raw text,
    raw_flat_no text,
    unit_type_raw text,
    current_status_raw text,
    status_bucket text,
    funding_raw text,
    funding_bucket text,
    area_bba_sq_ft numeric(12, 2),
    diff_area_sq_ft numeric(12, 2),
    super_area_sq_ft numeric(12, 2),
    price_psf numeric(12, 2),
    total_due_with_tax numeric(14, 2),
    amount_received_with_tax numeric(14, 2),
    balance_amount numeric(14, 2),
    bsp_due_pct numeric(8, 4),
    total_received_pct numeric(8, 4),
    broker_raw text,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now()
);

create table if not exists public.customers (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    name_raw text,
    mobile_raw text,
    email_raw text,
    pan_raw text,
    uid_raw text,
    address_raw text,
    city_raw text,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now()
);

create table if not exists public.co_applicants (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    name_raw text,
    mobile_raw text,
    email_raw text,
    pan_raw text,
    uid_raw text,
    address_raw text,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now()
);

create table if not exists public.bookings (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    booking_date date,
    bba_date date,
    agreement_date date,
    broker_raw text,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now()
);

create table if not exists public.loans (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    funding_raw text,
    funding_bucket text,
    loan_branch_raw text,
    lender_raw text,
    sanction_amount numeric(14, 2),
    sanction_date date,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now()
);

create table if not exists public.charge_lines (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    sequence_no integer not null,
    charge_type_raw text not null,
    charge_type_bucket text,
    amount numeric(14, 2),
    tax_amount numeric(14, 2),
    total_amount numeric(14, 2),
    raw_values jsonb not null default '{}'::jsonb,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now(),
    unique (import_batch_id, unit_id, sequence_no)
);

create table if not exists public.payment_plan_milestones (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    sequence_no integer not null,
    milestone_raw text not null,
    milestone_bucket text,
    due_percent numeric(8, 4),
    due_amount numeric(14, 2),
    raw_values jsonb not null default '{}'::jsonb,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now(),
    unique (import_batch_id, unit_id, sequence_no)
);

create table if not exists public.demand_lines (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    sequence_no integer not null,
    section_raw text,
    demand_date date,
    demand_amount numeric(14, 2),
    raw_values jsonb not null default '{}'::jsonb,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now(),
    unique (import_batch_id, unit_id, sequence_no)
);

create table if not exists public.receipt_lines (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    sequence_no integer not null,
    receipt_date date,
    receipt_no_raw text,
    debit_amount numeric(14, 2),
    credit_amount numeric(14, 2),
    raw_values jsonb not null default '{}'::jsonb,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now(),
    unique (import_batch_id, unit_id, sequence_no)
);

create table if not exists public.status_history (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    status_raw text,
    status_bucket text,
    status_source text not null,
    effective_date date,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now()
);

create table if not exists public.office_remarks (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    unit_id text not null references public.units(unit_id) on delete cascade,
    remark_text text not null,
    remark_source text not null,
    print_date date,
    source_file text not null,
    source_sheet text not null,
    source_row integer,
    imported_at timestamptz not null default now()
);

create table if not exists public.import_issues (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid references public.import_batches(id) on delete set null,
    issue_type text not null,
    severity text not null check (severity in ('low', 'medium', 'high')),
    status text not null default 'open' check (status in ('open', 'accepted', 'resolved', 'ignored')),
    unit_id text references public.units(unit_id) on delete set null,
    source_file text not null,
    source_sheet text,
    source_row integer,
    details text,
    recommended_action text,
    raw_value text,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

create index if not exists idx_import_source_files_batch on public.import_source_files(import_batch_id);
create index if not exists idx_units_batch on public.units(import_batch_id);
create index if not exists idx_units_tower on public.units(tower);
create index if not exists idx_units_status_bucket on public.units(status_bucket);
create index if not exists idx_customers_unit on public.customers(unit_id);
create index if not exists idx_customers_batch on public.customers(import_batch_id);
create index if not exists idx_co_applicants_unit on public.co_applicants(unit_id);
create index if not exists idx_bookings_unit on public.bookings(unit_id);
create index if not exists idx_loans_unit on public.loans(unit_id);
create index if not exists idx_charge_lines_unit on public.charge_lines(unit_id);
create index if not exists idx_payment_plan_unit on public.payment_plan_milestones(unit_id);
create index if not exists idx_demand_lines_unit on public.demand_lines(unit_id);
create index if not exists idx_receipt_lines_unit on public.receipt_lines(unit_id);
create index if not exists idx_status_history_unit on public.status_history(unit_id);
create index if not exists idx_office_remarks_unit on public.office_remarks(unit_id);
create index if not exists idx_import_issues_batch on public.import_issues(import_batch_id);
create index if not exists idx_import_issues_unit on public.import_issues(unit_id);
create index if not exists idx_import_issues_status on public.import_issues(status);
create index if not exists idx_import_issues_type_severity on public.import_issues(issue_type, severity);

alter table public.import_batches enable row level security;
alter table public.import_source_files enable row level security;
alter table public.import_issues enable row level security;
alter table public.units enable row level security;
alter table public.customers enable row level security;
alter table public.co_applicants enable row level security;
alter table public.bookings enable row level security;
alter table public.loans enable row level security;
alter table public.charge_lines enable row level security;
alter table public.payment_plan_milestones enable row level security;
alter table public.demand_lines enable row level security;
alter table public.receipt_lines enable row level security;
alter table public.status_history enable row level security;
alter table public.office_remarks enable row level security;

comment on table public.import_batches is
    'One row per Excel importer run. Importer writes use server-side/admin credentials.';
comment on table public.units is
    'Canonical CRM unit inventory imported from the five Keltech tower ledger workbooks.';
comment on table public.customers is
    'Primary allottee contact and identity fields. Contains PII; keep RLS locked down until app roles are designed.';
comment on table public.co_applicants is
    'Co-applicant fields from unit ledger sheets. Contains PII; keep RLS locked down until app roles are designed.';
comment on table public.import_issues is
    'Validation and reconciliation issues generated during import.';
