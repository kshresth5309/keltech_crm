# Documents Page v1 Live Checklist

**Migration:** `20260715102410_unit_documents_v1`

**Automated status:** Migration contracts, frontend tests, TypeScript, and production build pass.

## Contributor workflow

- [ ] Sign in as CRM Staff and add one Drive link in any category.
- [ ] Sign in as Accounts and add a non-Accounts category to confirm categories do not restrict access.
- [ ] Sign in as Legal and add a non-Legal category to confirm categories do not restrict access.
- [ ] Confirm each contributor can view and edit every category.
- [ ] Confirm the same link appears on `/documents` and the matching Unit Detail.
- [ ] Confirm an identical edit creates no new version.
- [ ] Confirm a real edit creates a visible prior version.

## Deletion approval

- [ ] Request deletion as CRM Staff, Accounts, or Legal.
- [ ] Confirm the link remains active with a deletion-pending badge.
- [ ] Confirm a second pending request is rejected.
- [ ] Confirm CRM Staff, Accounts, Legal, and Construction Head cannot approve/reject.
- [ ] Reject as Admin/Management and confirm the link remains active.
- [ ] Open a new request and approve as Admin/Management.
- [ ] Confirm approval archives the link without deleting its versions or request history.

## Role and link boundaries

- [ ] Confirm Construction Head sees current possession documents only and has no write actions.
- [ ] Confirm an inactive profile receives no document access.
- [ ] Confirm direct table writes fail for authenticated browser clients.
- [ ] Confirm non-Google, non-HTTPS, credential-bearing, and overlong URLs are rejected.
- [ ] Confirm Drive access still follows Google permissions and the CRM does not proxy the file.

## Regression

- [ ] Confirm Units, Ledger, Collections, Construction, Notifications, and Dashboard still load.
- [ ] Confirm imported unit/booking/ledger/source-trace rows are unchanged.
- [ ] Re-run Supabase security and performance advisors after representative document activity.
