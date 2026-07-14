# Collection v1 Live QA Checklist

Use this checklist after each Collection workspace deployment. Do not mutate imported raw tables during QA.

## Access And Queue

- [ ] Login as `admin` or `management`.
- [ ] Open Collections and confirm the worklist loads roughly the expected live queue count.
- [ ] Confirm customer names, mobile, and email are visible where available.
- [ ] Confirm PAN, UID, and address are not shown on the Collection page.
- [ ] Confirm Work, Attention, Owner, Assignee, Tower, Status, Funding, Collection, Priority, Follow-up, and Pending filters are visible.
- [ ] Confirm selecting a row updates the right-side collection panel.
- [ ] Confirm the Collection page shows a useful empty state when filters hide all rows.

## Unit Navigation

- [ ] Click **View Unit Details** from a selected collection row.
- [ ] Confirm the Unit page opens with `?unit=<unit_id>` in the URL.
- [ ] Confirm the requested unit is filtered and selected in the Unit detail panel.

## Operational Timeline

- [ ] Update collection progress as admin/management/CRM staff.
- [ ] Confirm a new timestamped **case update** event appears in the vertical history.
- [ ] Add a conversation note.
- [ ] Confirm a new timestamped **conversation** event appears in the vertical history.
- [ ] Schedule a follow-up.
- [ ] Confirm a new timestamped **follow-up** event appears in the vertical history and active follow-up list.
- [ ] Edit, complete, and cancel a safe test follow-up when test data exists.
- [ ] Confirm each action creates a timestamped history entry or status change.

## Assigned Roles

- [ ] Assign a safe test follow-up to an `accounts` or `legal` user when test data exists.
- [ ] Login as that assigned user.
- [ ] Confirm only assigned/owned collection work is visible.
- [ ] Confirm Progress/owner/priority actions are hidden.
- [ ] Confirm conversation and assigned follow-up work actions are available.
- [ ] Confirm unassigned/broad queue access is not available to assigned-only roles.

## Financial Source And Safety

- [ ] Confirm pending/receipt figures match ledger/receipt source views.
- [ ] Confirm received amount changes are not made from Collections.
- [ ] Confirm imported raw tables remain unchanged:
  - `public.units`
  - `public.customers`
  - `public.bookings`
  - `public.payment_plan_milestones`
  - `public.receipt_lines`
  - `public.demand_lines`

## Known Advisor Follow-Ups

- [ ] Public operational `SECURITY DEFINER` RPC advisor warnings are reviewed against documented guards.
- [ ] Collection FK index advisor warnings are scheduled for the FK-index migration slice.
- [ ] Supabase leaked-password protection setting is reviewed with the project owner.
