# Keltech CRM App v1 Foundation Runbook

## Current State

- Supabase project: `qsdkustmefgklvdhqwji`
- Frontend app: `apps/crm-web`
- Local URL: `http://127.0.0.1:5173/`
- App schema migration applied: `20260702094259_app_schema_rls`
- Imported data remains the raw source layer.
- Draft corrections are stored in `unit_field_edits` and `customer_field_edits`.
- Correction and issue-review writes are audited in `crm_change_log`.

## Local Frontend

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm dev -- --port 5173
```

Environment file:

```text
apps/crm-web/.env.local
```

This file is ignored by Git and contains the Supabase URL plus publishable key.

## First Admin Setup

1. Create or invite the first user in Supabase Auth.
2. After the user exists, the database trigger creates an inactive `app_profiles` row.
3. Promote that first user in Supabase SQL Editor:

```sql
update public.app_profiles
set role = 'admin',
    is_active = true,
    display_name = coalesce(display_name, 'Admin User')
where email = '<admin-email>';
```

All other users should be created/invited from Supabase Auth first, then activated through
`app_profiles`.

## Implemented App Surfaces

- `/login`
- authenticated app shell
- sidebar navigation scaffold
- unit dashboard with search, tower/status/floor filters, counts, pagination
- unit detail panel with booking, loan, ledger summary, remarks, import issues, and source trace
- role-aware customer display:
  - `admin`, `management`, `accounts`: full customer view
  - `crm_staff`, `legal`: redacted customer view
- draft unit correction drawer
- privileged customer correction drawer
- issue-review status updates

## Verification Run

```powershell
cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project"
.\.venv\Scripts\python.exe -m unittest discover

cd "C:\Users\skiam\OneDrive\Documents\Keltech CRM Project\apps\crm-web"
pnpm test
pnpm build
```

Latest verification:

- Python tests: 12 passed
- Frontend tests: 7 passed
- Frontend build: passed
- Local app HTTP check: `200`
- Service-role scan: no service-role references in app source

## Next Clean Implementation Chats

1. **07 Auth Users + Role QA**
   - Create/invite first admin and test `app_profiles`, active/inactive access, role masking, and RLS behavior from the browser.

2. **08 Unit Dashboard Polish + Browser QA**
   - Compare the rendered dashboard against the approved concept, improve density/responsiveness, and capture screenshots after login.

3. **09 Correction Workflow QA**
   - Test unit/customer draft corrections, issue review updates, redaction refresh, and `crm_change_log` audit rows.

4. **10 Documents + Tasks Planning**
   - Design the next CRM tables and screens for document tracking, tasks, legal follow-ups, and collection workflows.
