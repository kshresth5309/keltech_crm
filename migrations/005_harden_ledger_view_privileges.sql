-- Explicitly constrain Ledger page views to the v1 read-only access model.
-- Anonymous users should not read ledger data, and authenticated users should only select.

revoke all on table public.ledger_unit_summaries from public, anon, authenticated;
revoke all on table public.ledger_demand_rows from public, anon, authenticated;
revoke all on table public.ledger_receipt_rows from public, anon, authenticated;
revoke all on table public.ledger_payment_plan_rows from public, anon, authenticated;

grant select on table public.ledger_unit_summaries to authenticated;
grant select on table public.ledger_demand_rows to authenticated;
grant select on table public.ledger_receipt_rows to authenticated;
grant select on table public.ledger_payment_plan_rows to authenticated;
