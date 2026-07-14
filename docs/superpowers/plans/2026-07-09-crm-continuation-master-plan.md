# Keltech CRM Continuation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete Collection v1 into a practical staff workspace, then build Management Dashboard v1 with durable continuation checkpoints.

**Architecture:** Keep Collection operational data in versioned/audited Supabase tables and views. Use role-aware views/RPC guards for visibility and assignment, focused React feature modules for UI, and the Unit page as the full detail destination instead of duplicating unit detail inside Collections.

**Tech Stack:** Supabase Postgres/RLS/RPC/views, React, TypeScript, TanStack Query, Vitest, Python unittest migration checks, Vite.

---

## Current Slice

**Complete: Collection v1 continuation and Management Dashboard v1**

All planned slices in this roadmap have been implemented and verified.

Status: Complete.

Success criteria:

- Dashboard views are admin/management scoped.
- Dashboard route and sidebar item are admin/management only.
- Dashboard shows collection pending, hot clients, follow-ups, promises, staff workload, and monthly receipts.
- Local tests, typecheck, build, and live view verification pass.
- No imported raw data is mutated.

---

## Autonomous Continuation Rules

- Continue slices in order from this file.
- Update `Current Slice` status after each completed slice.
- Mark each completed step with `[x]`.
- Do not ask the user for routine implementation choices already settled in the design.
- Ask only if a new business rule is needed, a migration has production risk, a destructive command would be required, or a blocker cannot be safely resolved.
- After each slice, run local verification and live read-only verification if the slice touches Supabase.
- Preserve imported raw data. No slice may mutate `public.units`, `public.customers`, `public.bookings`, `public.payment_plan_milestones`, `public.receipt_lines`, or `public.demand_lines`.

---

## Decisions Already Approved

- Collection page should be focused, not a full unit dossier.
- Collection staff should not see censored collection-relevant names/contact fields.
- Add **View Unit Details** to transport users to the Unit page.
- Assignees can include `admin`, `management`, `crm_staff`, `accounts`, and `legal`.
- `accounts` and `legal` may be assigned work but should not have a broad View All queue.
- `accounts` and `legal` assigned users may update assigned timeline/follow-up work, but not main case progress/priority/owner.
- Accounts head users are represented as `management`.
- Management Dashboard v1 is `admin` and `management` only.

---

## Phase 1: Collection Completion Pass

### Task 1: Add Role And Assignment Tests

**Files:**
- Modify: `tests/test_migration_sql.py`
- Modify: `apps/crm-web/src/lib/roles.test.ts`
- Modify: `apps/crm-web/src/features/collections/filtering.test.ts`

- [x] **Step 1: Add migration contract tests**

Add assertions to `MigrationSqlTests` for the next migration, expected path `migrations/011_collection_assignment_access.sql`:

```python
def test_collection_assignment_access_migration_scopes_visibility(self):
    sql_path = BASE_DIR / "migrations" / "011_collection_assignment_access.sql"
    self.assertTrue(sql_path.exists())

    sql = sql_path.read_text(encoding="utf-8")
    normalized = " ".join(sql.lower().split())

    self.assertIn("create or replace view public.collection_assignable_users", normalized)
    self.assertIn("role in ('admin', 'management', 'crm_staff', 'accounts', 'legal')", normalized)
    self.assertIn("create or replace function crm_private.can_access_collection_case", normalized)
    self.assertIn("owner_user_id = (select auth.uid())", normalized)
    self.assertIn("assigned_to = (select auth.uid())", normalized)
    self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
    self.assertIn("crm_private.has_app_role(array['crm_staff'])", normalized)
    self.assertIn("mobile_raw", normalized)
    self.assertIn("email_raw", normalized)
    self.assertNotIn("pan_raw", normalized)
    self.assertNotIn("uid_raw", normalized)
    self.assertNotIn("address_raw", normalized)
    self.assertNotIn("service_role", normalized)
```

- [x] **Step 2: Add role helper tests**

In `apps/crm-web/src/lib/roles.test.ts`, extend the collection test:

```typescript
expect(canViewCollections("legal")).toBe(true);
expect(canViewAllCollections("admin")).toBe(true);
expect(canViewAllCollections("management")).toBe(true);
expect(canViewAllCollections("crm_staff")).toBe(true);
expect(canViewAllCollections("accounts")).toBe(false);
expect(canViewAllCollections("legal")).toBe(false);
expect(canManageCollectionProgress("crm_staff")).toBe(true);
expect(canManageCollectionProgress("accounts")).toBe(false);
expect(canManageCollectionProgress("legal")).toBe(false);
expect(canManageAssignedCollectionWork("accounts")).toBe(true);
expect(canManageAssignedCollectionWork("legal")).toBe(true);
```

- [x] **Step 3: Add filter tests for work scope**

Add a work-scope filter test in `apps/crm-web/src/features/collections/filtering.test.ts` after the existing filter tests:

```typescript
it("filters collection rows by work scope", () => {
  const rows = [
    row({ unit_id: "K1-owned", owner_user_id: "user-1", assigned_user_ids: [] }),
    row({ unit_id: "K1-followup", owner_user_id: "user-2", assigned_user_ids: ["user-1"] }),
    row({ unit_id: "K1-unassigned", owner_user_id: null, assigned_user_ids: [] }),
    row({ unit_id: "K1-other", owner_user_id: "user-2", assigned_user_ids: ["user-3"] }),
  ];

  expect(filterCollectionRows(rows, { ...baseFilters, workScope: "mine" }, new Date(), "user-1").map((item) => item.unit_id)).toEqual(["K1-owned", "K1-followup"]);
  expect(filterCollectionRows(rows, { ...baseFilters, workScope: "unassigned" }, new Date(), "user-1").map((item) => item.unit_id)).toEqual(["K1-unassigned"]);
  expect(filterCollectionRows(rows, { ...baseFilters, workScope: "all" }, new Date(), "user-1").map((item) => item.unit_id)).toEqual(["K1-owned", "K1-followup", "K1-unassigned", "K1-other"]);
});
```

- [x] **Step 4: Run tests to verify they fail**

Run:

```powershell
& 'C:\Users\skiam\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' -m unittest tests.test_migration_sql.MigrationSqlTests.test_collection_assignment_access_migration_scopes_visibility
pnpm --dir apps/crm-web test -- src/lib/roles.test.ts src/features/collections/filtering.test.ts
```

Expected:

- Python test fails because migration `011_collection_assignment_access.sql` does not exist.
- TypeScript tests fail because role helpers, `workScope`, and `assigned_user_ids` are not implemented yet.

### Task 2: Add Collection Assignment And Contact Migration

**Files:**
- Create: `migrations/011_collection_assignment_access.sql`
- Modify: `tests/test_migration_sql.py`

- [x] **Step 1: Create assignable user view**

Create `public.collection_assignable_users`:

```sql
create or replace view public.collection_assignable_users
with (security_invoker = true)
as
select
    user_id,
    coalesce(nullif(display_name, ''), email) as display_name,
    email,
    role
from public.app_profiles
where is_active
  and role in ('admin', 'management', 'crm_staff', 'accounts', 'legal')
  and crm_private.current_app_role() is not null;

revoke all on table public.collection_assignable_users from public, anon, authenticated;
grant select on public.collection_assignable_users to authenticated;
```

- [x] **Step 2: Add private visibility helper**

Add helper `crm_private.can_access_collection_case(target_case_id uuid, target_owner_user_id uuid)`:

```sql
create or replace function crm_private.can_access_collection_case(target_case_id uuid, target_owner_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        crm_private.has_app_role(array['admin', 'management'])
        or crm_private.has_app_role(array['crm_staff'])
        or target_owner_user_id = (select auth.uid())
        or exists (
            select 1
            from public.collection_follow_up_entries f
            where f.case_id = target_case_id
              and f.assigned_to = (select auth.uid())
        )
$$;

revoke all on function crm_private.can_access_collection_case(uuid, uuid) from public, anon, authenticated;
grant execute on function crm_private.can_access_collection_case(uuid, uuid) to authenticated;
```

- [x] **Step 3: Add private collection contact helper**

Add helper returning only collection-relevant fields:

```sql
create or replace function crm_private.collection_customer_contact(target_unit_id text)
returns table (
    customer_display_name text,
    customer_mobile_raw text,
    customer_email_raw text
)
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        nullif(trim(coalesce(e.name_raw, c.name_raw)), '') as customer_display_name,
        nullif(trim(coalesce(e.mobile_raw, c.mobile_raw)), '') as customer_mobile_raw,
        nullif(trim(coalesce(e.email_raw, c.email_raw)), '') as customer_email_raw
    from public.customers c
    left join public.customer_field_edits e on e.unit_id = c.unit_id
    where c.unit_id = target_unit_id
      and crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts', 'legal'])
    order by c.imported_at desc nulls last
    limit 1
$$;

revoke all on function crm_private.collection_customer_contact(text) from public, anon, authenticated;
grant execute on function crm_private.collection_customer_contact(text) to authenticated;
```

- [x] **Step 4: Replace collection worklist view**

Update `public.collection_worklist` to:

- keep current columns in their existing order
- add `customer_mobile_raw`, `customer_email_raw`, `assigned_user_ids`, and `assigned_user_names` at the end
- use `left join lateral crm_private.collection_customer_contact(l.unit_id) contact on true`
- compute `customer_display_name` from `coalesce(contact.customer_display_name, cr.name_masked)`
- filter visible rows with `crm_private.can_access_collection_case(c.id, active_case.owner_user_id)`

The visibility clause must allow pending unowned rows for admin/management/crm_staff:

```sql
and (
    crm_private.can_access_collection_case(c.id, active_case.owner_user_id)
    or (
        c.id is null
        and crm_private.has_app_role(array['admin', 'management', 'crm_staff'])
    )
)
```

- [x] **Step 5: Update history views for assigned roles**

Update these views to use the same visibility helper:

- `public.collection_case_history`
- `public.collection_interaction_history`
- `public.collection_follow_up_history`
- `public.collection_timeline_history`

For follow-up rows, allow direct assigned access:

```sql
where crm_private.can_access_collection_case(f.case_id, null)
   or f.assigned_to = (select auth.uid())
```

- [x] **Step 6: Verify migration test passes**

Run:

```powershell
& 'C:\Users\skiam\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' -m unittest tests.test_migration_sql
```

Expected: all migration SQL tests pass.

### Task 3: Update Role Helpers And Collection Types

**Files:**
- Modify: `apps/crm-web/src/lib/roles.ts`
- Modify: `apps/crm-web/src/lib/roles.test.ts`
- Modify: `apps/crm-web/src/features/collections/types.ts`
- Modify: `apps/crm-web/src/features/collections/filtering.ts`
- Modify: `apps/crm-web/src/features/collections/filtering.test.ts`

- [x] **Step 1: Add role helper exports**

Add to `apps/crm-web/src/lib/roles.ts`:

```typescript
const collectionAllViewerRoles = new Set<AppRole>(["admin", "management", "crm_staff"]);
const collectionAssignedViewerRoles = new Set<AppRole>(["accounts", "legal"]);
const collectionAssignedWorkerRoles = new Set<AppRole>(["admin", "management", "crm_staff", "accounts", "legal"]);

export function canViewAllCollections(role: AppRole | null | undefined) {
  return role ? collectionAllViewerRoles.has(role) : false;
}

export function canViewAssignedCollections(role: AppRole | null | undefined) {
  return role ? collectionAssignedViewerRoles.has(role) || collectionAllViewerRoles.has(role) : false;
}

export function canManageCollectionProgress(role: AppRole | null | undefined) {
  return role ? collectionManagerRoles.has(role) : false;
}

export function canManageAssignedCollectionWork(role: AppRole | null | undefined) {
  return role ? collectionAssignedWorkerRoles.has(role) : false;
}
```

Update `collectionViewerRoles` to include `legal`.

- [x] **Step 2: Update worklist types**

Add fields to `CollectionWorklistRow`:

```typescript
customer_mobile_raw: string | null;
customer_email_raw: string | null;
assigned_user_ids: string[];
assigned_user_names: string[];
```

Add filter type:

```typescript
export type WorkScope = "all" | "mine" | "unassigned";
```

Add `workScope: WorkScope` to `CollectionFilters`.

- [x] **Step 3: Update filtering helper signature**

Change:

```typescript
export function filterCollectionRows(
  rows: readonly CollectionWorklistRow[],
  filters: CollectionFilters,
  now = new Date(),
)
```

to:

```typescript
export function filterCollectionRows(
  rows: readonly CollectionWorklistRow[],
  filters: CollectionFilters,
  now = new Date(),
  currentUserId?: string | null,
)
```

Add work-scope filtering:

```typescript
if (!matchesWorkScope(row, filters.workScope, currentUserId)) return false;
```

Add helper:

```typescript
function matchesWorkScope(row: CollectionWorklistRow, scope: CollectionFilters["workScope"], currentUserId?: string | null) {
  if (scope === "all") return true;
  if (scope === "unassigned") return !row.owner_user_id && row.assigned_user_ids.length === 0;
  if (!currentUserId) return false;
  return row.owner_user_id === currentUserId || row.assigned_user_ids.includes(currentUserId);
}
```

- [x] **Step 4: Add contact fields to search**

Include in `matchesSearch`:

```typescript
row.customer_mobile_raw,
row.customer_email_raw,
row.assigned_user_names.join(" "),
```

- [x] **Step 5: Run focused tests**

Run:

```powershell
pnpm --dir apps/crm-web test -- src/lib/roles.test.ts src/features/collections/filtering.test.ts
```

Expected: pass.

### Task 4: Add Assignable User API And Dropdowns

**Files:**
- Modify: `apps/crm-web/src/features/collections/api.ts`
- Modify: `apps/crm-web/src/features/collections/types.ts`
- Modify: `apps/crm-web/src/features/collections/CollectionProgressDrawer.tsx`
- Modify: `apps/crm-web/src/features/collections/CollectionFollowUpDrawer.tsx`

- [x] **Step 1: Add type**

Add to `types.ts`:

```typescript
export type CollectionAssignableUser = {
  user_id: string;
  display_name: string | null;
  email: string | null;
  role: "admin" | "management" | "accounts" | "crm_staff" | "legal";
};
```

- [x] **Step 2: Add query hook**

Add to `api.ts`:

```typescript
export function useCollectionAssignableUsers() {
  return useQuery({
    queryKey: ["collections", "assignable-users"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collection_assignable_users")
        .select("*")
        .order("display_name", { ascending: true });

      if (error) throw error;
      return (data ?? []) as CollectionAssignableUser[];
    },
  });
}
```

- [x] **Step 3: Replace owner text input**

In `CollectionProgressDrawer.tsx`, use `useCollectionAssignableUsers()`.

Replace the `ownerUserId` text input with:

```tsx
<label>
  Owner
  <select value={draft.ownerUserId} onChange={(event) => update("ownerUserId", event.target.value)}>
    <option value="">Assign to me</option>
    {users.data?.map((user) => (
      <option key={user.user_id} value={user.user_id}>
        {user.display_name || user.email || user.user_id}
      </option>
    ))}
  </select>
</label>
```

- [x] **Step 4: Replace follow-up assignee text input**

In `CollectionFollowUpDrawer.tsx`, use the same dropdown pattern for `assignedTo`.

- [x] **Step 5: Run typecheck**

Run:

```powershell
pnpm --dir apps/crm-web typecheck
```

Expected: pass.

### Task 5: Apply And Verify Live Supabase Slice

**Files:**
- No file edits unless live verification reveals a mismatch.

- [x] **Step 1: Apply migration**

Use Supabase MCP `apply_migration`:

- project: `qsdkustmefgklvdhqwji`
- name: `collection_assignment_access`
- query: contents of `migrations/011_collection_assignment_access.sql`

- [x] **Step 2: Verify admin/management all access**

Run live read query that simulates an active admin/management profile and checks:

```sql
select
  count(*)::integer as rows_visible,
  count(*) filter (where customer_mobile_raw is not null or customer_email_raw is not null)::integer as rows_with_contact
from public.collection_worklist;
```

Expected:

- rows visible is greater than 0
- contact fields exist

- [x] **Step 3: Verify no-app-role denial**

Simulate a missing profile and check:

```sql
select crm_private.collection_customer_contact('K1-501') is null as no_contact_without_role;
```

Expected: `true`.

- [x] **Step 4: Run advisors**

Run Supabase security and performance advisors. Document any new warnings in the final slice report. Existing intentional `SECURITY DEFINER` public RPC warnings are known.

---

## Phase 2: Collection Worklist UX

### Task 6: Add Work Scope Defaults And Filters

**Files:**
- Modify: `apps/crm-web/src/features/collections/CollectionPage.tsx`
- Modify: `apps/crm-web/src/features/collections/filtering.ts`
- Modify: `apps/crm-web/src/features/collections/filtering.test.ts`
- Modify: `apps/crm-web/src/styles.css`

- [x] **Step 1: Set role-aware default filters**

In `CollectionPage`, initialize filters from profile:

```typescript
const defaultWorkScope = canViewAllCollections(profile.role) && profile.role !== "crm_staff" ? "all" : "mine";
```

Set `workScope: defaultWorkScope` in initial filters and reset filters.

- [x] **Step 2: Pass current user id into filtering**

Change:

```typescript
filterCollectionRows(allRows, filters, now)
```

to:

```typescript
filterCollectionRows(allRows, filters, now, profile.user_id)
```

- [x] **Step 3: Add visible filters**

Add filter controls for:

- Work: All, My Work, Unassigned
- Attention: All, Hot, Overdue, Today, Next 7 Days, No Contact Yet, Promise Missed
- Owner
- Assignee

Accounts/legal users should not see the All option if `canViewAllCollections(profile.role)` is false.

- [x] **Step 4: Add compact contact columns**

Update `CollectionWorklistTable.tsx`:

- Customer column shows name.
- Add compact "Contact" column with mobile/email indicators.
- Keep table dense and scannable.

- [x] **Step 5: Verify UI tests**

Run:

```powershell
pnpm --dir apps/crm-web test -- src/features/collections/filtering.test.ts
pnpm --dir apps/crm-web typecheck
```

Expected: pass.

### Task 7: Add View Unit Details Navigation

**Files:**
- Modify: `apps/crm-web/src/features/collections/CollectionUnitPanel.tsx`
- Modify: `apps/crm-web/src/features/units/UnitsPage.tsx`
- Modify: `apps/crm-web/src/features/units/filtering.ts`
- Test: add or extend relevant Vitest tests if helpers are extracted.

- [x] **Step 1: Add Unit page query selection support**

In `UnitsPage`, import `useSearchParams`:

```typescript
import { useOutletContext, useSearchParams } from "react-router-dom";
```

Read:

```typescript
const [searchParams] = useSearchParams();
const requestedUnitId = searchParams.get("unit");
```

When units load and `requestedUnitId` exists, set:

```typescript
setFilters((current) => ({ ...current, search: requestedUnitId }));
setSelectedUnitId(requestedUnitId);
```

Ensure this does not loop by using a ref or effect dependency on `requestedUnitId` and loaded data.

- [x] **Step 2: Add button in Collection panel**

In `CollectionUnitPanel.tsx`, import `Link`:

```typescript
import { Link } from "react-router-dom";
```

Add action:

```tsx
<Link className="secondary-button compact" to={`/units?unit=${encodeURIComponent(unit.unit_id)}`}>
  View Unit Details
</Link>
```

- [x] **Step 3: Verify manually or with browser**

Start dev server if needed:

```powershell
pnpm --dir apps/crm-web dev
```

Expected:

- Click View Unit Details from Collection.
- Unit page opens with the same unit selected.

---

## Phase 3: Assigned Timeline Permissions

### Task 8: Update RPC Permission Boundaries

**Files:**
- Create: `migrations/012_collection_assigned_work_permissions.sql`
- Modify: `tests/test_migration_sql.py`
- Modify: `apps/crm-web/src/lib/roles.ts`
- Modify: `apps/crm-web/src/features/collections/CollectionUnitPanel.tsx`

- [x] **Step 1: Add migration tests**

Assert migration contains:

- `can_update_collection_progress`
- `can_create_collection_timeline_entry`
- `can_manage_collection_follow_up`
- `crm_private.has_app_role(array['admin', 'management', 'crm_staff'])`
- assigned follow-up checks for `accounts` and `legal`

- [x] **Step 2: Add private permission helpers**

Create helpers in migration:

```sql
create or replace function crm_private.can_update_collection_progress(target_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select crm_private.has_app_role(array['admin', 'management', 'crm_staff'])
$$;
```

```sql
create or replace function crm_private.can_manage_collection_follow_up(target_follow_up_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, crm_private, pg_temp
as $$
    select
        crm_private.has_app_role(array['admin', 'management'])
        or exists (
            select 1
            from public.collection_follow_up_entries f
            where f.id = target_follow_up_id
              and f.assigned_to = (select auth.uid())
        )
$$;
```

- [x] **Step 3: Update public RPC guards**

Update:

- `save_collection_case_update` keeps admin/management/crm_staff only.
- `create_collection_interaction` allows assigned accounts/legal if `can_access_collection_case`.
- `update_collection_interaction` allows assigned accounts/legal only for interactions they created.
- follow-up update/complete/cancel uses `can_manage_collection_follow_up`.

- [x] **Step 4: Hide progress actions by role**

In `CollectionUnitPanel`, split UI capabilities:

```typescript
const canEditProgress = canManageCollectionProgress(role);
const canWorkAssigned = canManageAssignedCollectionWork(role);
```

Show:

- Progress only if `canEditProgress`.
- Conversation/Follow-up actions if `canEditProgress || canWorkAssigned`.

- [x] **Step 5: Apply and verify live**

Apply migration after tests pass. Verify:

- admin can update progress
- accounts/legal without assignment cannot see broad queue
- assigned accounts/legal can see assigned row after a test assignment if safe test data exists

Do not create destructive test data. If live mutation verification is not safe, use read-only predicate checks and local tests.

---

## Phase 4: Collection QA And Polish

### Task 9: Add QA Checklist Artifact

**Files:**
- Create: `docs/qa/collection-v1-live-checklist.md`

- [x] **Step 1: Create checklist**

Include:

- Login as admin/management.
- Verify 217-ish rows appear.
- Verify customer names and contact fields are visible.
- Verify row select updates panel.
- Verify View Unit Details opens correct unit.
- Verify progress update creates timeline event.
- Verify conversation creates timestamped timeline event.
- Verify follow-up create/edit/complete/cancel appear in timeline.
- Verify accounts/legal assigned visibility after assignment.
- Verify no raw imported tables changed.

### Task 10: Improve Empty/Error States

**Files:**
- Modify: `apps/crm-web/src/features/collections/CollectionPage.tsx`
- Modify: `apps/crm-web/src/features/collections/CollectionWorklistTable.tsx`
- Modify: `apps/crm-web/src/features/collections/CollectionUnitPanel.tsx`

- [x] Add distinct empty states:

- No rows returned from server.
- Rows exist, current filters hide them.
- User role has no collection access.
- Assigned-only user has no assigned collection work.

---

## Phase 5: Advisor Cleanup

### Task 11: Add Collection FK Index Migration

**Files:**
- Create: `migrations/013_collection_fk_indexes.sql`
- Modify: `tests/test_migration_sql.py`

- [x] **Step 1: Add indexes for collection FKs used by views/RPCs**

Create indexes:

```sql
create index if not exists idx_collection_cases_created_by on public.collection_cases(created_by);
create index if not exists idx_collection_cases_updated_by on public.collection_cases(updated_by);
create index if not exists idx_collection_case_versions_created_by on public.collection_case_versions(created_by);
create index if not exists idx_collection_case_versions_updated_by on public.collection_case_versions(updated_by);
create index if not exists idx_collection_case_versions_supersedes on public.collection_case_versions(supersedes_version_id);
create index if not exists idx_collection_interactions_created_by on public.collection_interaction_entries(created_by);
create index if not exists idx_collection_interactions_updated_by on public.collection_interaction_entries(updated_by);
create index if not exists idx_collection_interactions_cancelled_by on public.collection_interaction_entries(cancelled_by);
create index if not exists idx_collection_interactions_supersedes on public.collection_interaction_entries(supersedes_interaction_id);
create index if not exists idx_collection_followups_created_by on public.collection_follow_up_entries(created_by);
create index if not exists idx_collection_followups_updated_by on public.collection_follow_up_entries(updated_by);
create index if not exists idx_collection_followups_completed_by on public.collection_follow_up_entries(completed_by);
create index if not exists idx_collection_followups_cancelled_by on public.collection_follow_up_entries(cancelled_by);
create index if not exists idx_collection_followups_supersedes on public.collection_follow_up_entries(supersedes_follow_up_id);
```

- [x] **Step 2: Apply live and rerun advisors**

Expected:

- New collection FK warnings reduce.
- Existing old-module warnings may remain and can be scheduled separately.

### Task 12: Document Intentional Security Definer RPCs

**Files:**
- Create: `docs/security/supabase-security-definer-rpcs.md`

- [x] Document why public operational RPCs are `SECURITY DEFINER`.
- [x] List internal guard functions and app-role checks.
- [x] Link Supabase advisor remediation URL.
- [x] List future hardening option: move RPC wrappers into a narrower schema or add explicit RPC allowlist docs.

---

## Phase 6: Management Dashboard V1

### Task 13: Dashboard Data Views

**Files:**
- Create: `migrations/014_management_dashboard_views.sql`
- Create: `migrations/015_management_dashboard_summary_role_gate.sql`
- Modify: `tests/test_migration_sql.py`

- [x] Create `public.management_collection_summary`.
- [x] Create `public.management_tower_collection_summary`.
- [x] Create `public.management_staff_collection_summary`.
- [x] Create `public.management_hot_collection_rows`.
- [x] Restrict all views to `crm_private.has_app_role(array['admin', 'management'])`.
- [x] Use `collection_worklist` for collection state.
- [x] Use `ledger_receipt_rows` or effective receipt source for monthly receipts.
- [x] Add aggregate summary role-gate follow-up so non-management users receive no summary row.

Expected fields:

```sql
pending_amount_total
pending_unit_count
hot_count
overdue_follow_up_count
promise_due_count
promise_missed_count
receipts_this_month
```

### Task 14: Dashboard Role Helpers And Route

**Files:**
- Modify: `apps/crm-web/src/lib/roles.ts`
- Modify: `apps/crm-web/src/lib/roles.test.ts`
- Modify: `apps/crm-web/src/App.tsx`
- Modify: `apps/crm-web/src/features/layout/AppShell.tsx`
- Create: `apps/crm-web/src/features/dashboard/types.ts`
- Create: `apps/crm-web/src/features/dashboard/api.ts`
- Create: `apps/crm-web/src/features/dashboard/DashboardPage.tsx`
- Modify: `apps/crm-web/src/styles.css`

- [x] Add `canViewManagementDashboard(role)` returning true for `admin` and `management`.
- [x] Add route `/dashboard`.
- [x] Add sidebar item visible only to dashboard roles.
- [x] Build dashboard page as the first screen, not a marketing page.

### Task 15: Dashboard UI

**Files:**
- Modify: `apps/crm-web/src/features/dashboard/DashboardPage.tsx`
- Modify: `apps/crm-web/src/styles.css`

- [x] Add KPI strip.
- [x] Add tower-wise pending table.
- [x] Add staff workload table.
- [x] Add hot/urgent collection list with link to `/collections?unit=<id>` or collection search.
- [x] Add receipts-this-month card.
- [x] Add loading/error/empty states.

### Task 16: Dashboard Live Apply And Verification

- [x] Run Python migration tests.
- [x] Run CRM web tests.
- [x] Run typecheck.
- [x] Run build.
- [x] Apply live Supabase migration.
- [x] Verify admin/management can read dashboard views.
- [x] Verify non-management role cannot read dashboard views.
- [x] Run advisors.

---

## Standard Verification Commands

Run before claiming any slice complete:

```powershell
& 'C:\Users\skiam\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' -m unittest
pnpm --dir apps/crm-web test
pnpm --dir apps/crm-web typecheck
pnpm --dir apps/crm-web build
rg -n "insert into public\.(units|customers|bookings|payment_plan_milestones|receipt_lines|demand_lines)|update public\.(units|customers|bookings|payment_plan_milestones|receipt_lines|demand_lines)|delete from public\.(units|customers|bookings|payment_plan_milestones|receipt_lines|demand_lines)" migrations
rg -n "service_role|SUPABASE_SERVICE|supabase_service" apps migrations
```

Expected:

- Python tests pass.
- Vitest tests pass.
- Typecheck passes.
- Build passes, ignoring the existing large chunk warning unless it changes materially.
- Raw imported table mutation scan has no matches for new migrations.
- Runtime/migration service-role scan has no matches.

---

## Completion Definition

This roadmap is complete when:

- Collection work can be assigned, filtered, worked, audited, and reviewed by the intended roles.
- Collection staff can see focused contact details and navigate to full Unit details.
- Accounts/legal assigned users can work assigned items without broad queue access.
- Management dashboard gives admin/management a reliable overview of pending collection, hot clients, follow-ups, promises, staff workload, and receipts.
- Live Supabase migrations are applied and verified.
- The plan checklist is fully marked complete.
