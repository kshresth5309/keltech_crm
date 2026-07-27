# Supabase Security Definer RPCs

Keltech CRM uses public operational RPCs for writes that need versioning, audit records, and cross-table consistency. These RPCs are intentionally `SECURITY DEFINER` because browser clients should not receive broad table write grants.

## Why They Exist

- Operational records are append/version based.
- Imported raw tables stay read-only.
- Mutations need central validation, role checks, and audit logging.
- Browser clients call narrow RPCs instead of writing directly to operational tables.

## Public RPC Surface

Operational booking:

- `public.create_operational_booking(jsonb)`
- `public.update_operational_booking(jsonb)`
- `public.cancel_operational_booking(jsonb)`

Operational receipts:

- `public.create_operational_receipt(jsonb)`
- `public.update_operational_receipt(jsonb)`
- `public.cancel_operational_receipt(jsonb)`

Collection:

- `public.save_collection_case_update(jsonb)`
- `public.create_collection_interaction(jsonb)`
- `public.update_collection_interaction(jsonb)`
- `public.cancel_collection_interaction(jsonb)`
- `public.create_collection_follow_up(jsonb)`
- `public.update_collection_follow_up(jsonb)`
- `public.complete_collection_follow_up(jsonb)`
- `public.cancel_collection_follow_up(jsonb)`

Admin and permissions:

- `public.admin_validate_user_invitation(jsonb)`
- `public.admin_register_invited_user(jsonb)`
- `public.admin_update_user_access(jsonb)`

Admin RPCs additionally require an active `admin` profile, derive the actor from
`auth.uid()`, require an audited reason, and require exact email confirmation for
role or activation changes. Direct browser writes to `app_profiles` are revoked.
The final-active-admin check is serialized with a transaction advisory lock.

Auth invitations are the one privileged Auth operation. The
`admin-invite-user` Edge Function verifies the caller session, runs the guarded
admin validation RPC, and then calls Supabase Auth with a server-only secret key.
The secret is never passed to or bundled in the browser. Authorization does not
use `user_metadata`; invitation metadata is display-only.

## Guard Pattern

Each public RPC must:

- Require `auth.uid()` to be present.
- Check app role through `crm_private.current_app_role()` or helper functions.
- Validate required request fields.
- Write only operational tables.
- Preserve imported source rows.
- Record version history, cancellation/completion state, or audit trail as applicable.
- Derive the actor from `auth.uid()` and reject any client-supplied actor field.

Important private helpers:

- `crm_private.has_app_role(text[])`
- `crm_private.ensure_collection_case(text, uuid)`
- `crm_private.can_access_collection_case(uuid, uuid)`
- `crm_private.can_update_collection_progress(uuid)`
- `crm_private.can_create_collection_timeline_entry(uuid)`
- `crm_private.can_manage_collection_follow_up(uuid)`
- `crm_private.log_app_change()`

## Known Advisor Warning

Supabase advisor warning:

- `authenticated_security_definer_function_executable`
- Remediation reference: https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable

This warning is expected for the operational RPCs listed above. The risk is managed by keeping the RPC inputs narrow and enforcing role/assignment checks inside the functions.

## Future Hardening Options

- Move public RPC wrappers to a narrower exposed schema and keep implementation helpers private.
- Add a formal RPC allowlist in deployment review.
- Add integration tests for role-denied and assigned-user-allowed paths.
- Periodically review grants with:

```sql
select n.nspname as schema_name, p.proname as function_name, p.prosecdef
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.prosecdef
order by n.nspname, p.proname;
```
