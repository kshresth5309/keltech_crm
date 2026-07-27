# Admin and Permissions Integration Note

## Integration surface

- Route: `/admin/users`
- Navigation item: `Users & Roles`, visible only when `canManageUsers(profile.role)` is true.
- Frontend ownership: `apps/crm-web/src/features/admin/**`
- Minimal shared edits:
  - `App.tsx`: imports `AdminPage` and registers `/admin/users`.
  - `features/layout/AppShell.tsx`: points the existing Users & Roles item at the route and adds the admin filter.
  - `lib/roles.ts`: adds `canManageUsers`, which returns true only for `admin`.

These three edits are the only integration points likely to overlap with the UI-normalization work. The admin page uses a feature-local stylesheet and does not change shared CSS or UI primitives.

## Database and function deployment

- Migration: `20260726113645_admin_permissions_module.sql`
- Edge Function: `admin-invite-user`
- Function setting: `verify_jwt = false` because the function explicitly verifies the bearer token with `auth.getUser()` and database RPCs re-authorize the caller from `auth.uid()`.
- Required hosted Edge Function variables supplied by Supabase: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS`, and `SUPABASE_SECRET_KEYS`.
- Optional secret: `ADMIN_INVITE_REDIRECT_URL`; it must also be included in the Auth redirect allowlist.

Deployment completed on 2026-07-26 against project `qsdkustmefgklvdhqwji`:

- Hosted migration version: `20260726113645`
- Edge Function: `admin-invite-user`, version 1, status `ACTIVE`
- Gateway JWT setting: disabled; the handler rejects missing/invalid bearer tokens with `auth.getUser()`, and the database independently enforces the active-admin role through `auth.uid()`.

The local migration filename matches the hosted migration-history version, preventing a later Git deployment from replaying the same schema change.

Post-deployment checks confirmed RLS, grants, the 66-row capability matrix, admin/non-admin directory isolation, invitation validation, and final-active-admin protection. The unauthenticated Edge Function smoke request returned HTTP 401 and did not create an audit record or modify a profile.

Frontend production deployment completed on Netlify site `c579b83f-faf2-41b9-ba26-1fc206fde1ad`:

- Production URL: `https://keltech-crm.netlify.app`
- Production deploy: `6a65f4577cac9a792d505ada`
- Admin route: `https://keltech-crm.netlify.app/admin/users`

The production route and JavaScript asset returned HTTP 200, contained the Admin module, and referenced the expected Supabase project.

## Permission model

The authoritative display matrix is `app_role_capabilities`. It contains View, Edit, and Approve flags for Dashboard, Units, Ledger, Bookings, Receipts, Collections, Construction, Notifications, Documents, Document Generator, and Users & Roles across:

- `admin`
- `management`
- `crm_staff`
- `accounts`
- `legal`
- `construction_head`

Only `admin` can read the directory/matrix/audit admin views or execute user-management RPCs. Inactive users resolve to no app role and cannot read admin surfaces. Matrix flags explain intended access; existing RLS policies and guarded RPCs remain the security boundary.

## Guarded operations

- `admin_validate_user_invitation(jsonb)`: preflights role, email, reason, confirmation, duplicate profile, and active-admin caller.
- `admin_register_invited_user(jsonb)`: assigns the invited Auth user role/activation and records an immutable access audit row.
- `admin_update_user_access(jsonb)`: changes role, activation, or display name with an audit reason.
- Direct `authenticated` insert/update/delete grants on `app_profiles` are revoked.
- Role and activation changes require the target email to be typed exactly and a reason of at least 10 characters.
- A transaction advisory lock plus active-admin count prevents concurrent requests from removing or disabling the final active admin.

## Role preview

The admin page can preview the navigation and capability list for any role. This is a presentation-only projection of the matrix. It does not mutate the admin profile, session, JWT, Supabase client, or database settings, and it does not fetch module data under a simulated identity.

## Tests

- `supabase/tests/admin_permissions_module_test.sql`: pgTAP role, inactive-user, admin-only, direct-write, audit, confirmation/reason, invitation-validation, capability, and final-admin coverage.
- `tests/test_migration_sql.py`: migration security-contract coverage.
- `features/admin/adminModel.test.ts`: every role, inactive state, capability preview, and confirmation validation.
- `lib/roles.test.ts`: admin-only route/navigation helper for all roles and inactive users.
