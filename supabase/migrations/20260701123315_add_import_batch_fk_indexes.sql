-- Adds indexes for importer batch foreign keys flagged by Supabase advisors.

create index if not exists idx_bookings_batch on public.bookings(import_batch_id);
create index if not exists idx_co_applicants_batch on public.co_applicants(import_batch_id);
create index if not exists idx_loans_batch on public.loans(import_batch_id);
create index if not exists idx_office_remarks_batch on public.office_remarks(import_batch_id);
create index if not exists idx_status_history_batch on public.status_history(import_batch_id);
