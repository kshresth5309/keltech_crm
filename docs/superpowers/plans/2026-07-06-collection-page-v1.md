# Collection Page v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a CRM-staff collection workspace for pending units, conversations, follow-ups, hot/urgent tracking, and ledger-connected collection progress without mutating imported financial evidence.

**Architecture:** Add audited operational collection tables and versioned history beside existing imported/effective ledger data. Read collection queues through `security_invoker` views that join collection state to `ledger_unit_summaries`; write collection changes only through role-checked RPC functions. Add a dedicated React feature folder and `/collections` route that reuses the existing Ledger, role, drawer, filtering, and query invalidation patterns.

**Tech Stack:** Supabase/Postgres SQL migrations with RLS, Supabase Auth roles, React 19, TypeScript, TanStack Query, Vitest, Python unittest migration checks, Vite.

---

## Product Decisions Encoded

- Imported source tables remain immutable.
- Accounts ledger/receipt data remains the financial source for received amounts.
- Collection promises do not reduce pending amount.
- Collection data is operational, audited, and versioned.
- Every collection update, conversation, follow-up creation, edit, completion, and cancellation appears in a vertical timeline with timestamps.
- CRM staff can create/update collection work but cannot mutate financial receipt data.
- Admin/management can view and edit all collection records.
- Accounts can view collection context in v1; receipt workflows remain in Accounts/Ledger surfaces.
- Legal is not a v1 Collection role.
- CRM staff continue to see redacted imported customer data unless a future PII policy expands access.
- Construction milestone notifications are not implemented in v1, but source fields are reserved for future integration.

## File Structure

- Create: `docs/superpowers/specs/2026-07-06-collection-page-v1-design.md`
  - Design source for product behavior, permissions, data ownership, and future integration points.
- Create: `migrations/009_collection_workspace.sql`
  - Collection operational tables, RLS, audited RPCs, and read views.
- Modify: `tests/test_migration_sql.py`
  - SQL safety tests for collection tables, RLS, view grants, RPC grants, and import immutability.
- Modify: `apps/crm-web/src/App.tsx`
  - Add `/collections` route.
- Modify: `apps/crm-web/src/features/layout/AppShell.tsx`
  - Point sidebar Collections item to `/collections`; hide or disable for roles that cannot view it if frontend role filtering is added.
- Modify: `apps/crm-web/src/lib/roles.ts`
  - Add collection permission helpers.
- Modify: `apps/crm-web/src/lib/roles.test.ts`
  - Test collection permissions.
- Create: `apps/crm-web/src/features/collections/types.ts`
  - Collection worklist, history, draft, permission, and filter types.
- Create: `apps/crm-web/src/features/collections/collectionWorkflowModel.ts`
  - Pure validation and payload builders for case updates, interactions, follow-ups, completion, and cancellation.
- Create: `apps/crm-web/src/features/collections/collectionWorkflowModel.test.ts`
  - Tests for validation and payload construction.
- Create: `apps/crm-web/src/features/collections/filtering.ts`
  - Pure worklist filtering, sorting, pending amount bands, hot detection, follow-up bands, and pagination helpers.
- Create: `apps/crm-web/src/features/collections/filtering.test.ts`
  - Tests for all worklist filters and sort order.
- Create: `apps/crm-web/src/features/collections/api.ts`
  - Supabase queries and RPC wrappers.
- Create: `apps/crm-web/src/features/collections/CollectionPage.tsx`
  - Route-level workspace.
- Create: `apps/crm-web/src/features/collections/CollectionWorklistTable.tsx`
  - Main queue table.
- Create: `apps/crm-web/src/features/collections/CollectionUnitPanel.tsx`
  - Selected-unit collection, conversation, follow-up, and ledger context panel.
- Create: `apps/crm-web/src/features/collections/CollectionProgressDrawer.tsx`
  - Progress/status/priority/owner update drawer.
- Create: `apps/crm-web/src/features/collections/CollectionInteractionDrawer.tsx`
  - Conversation create/edit/cancel drawer.
- Create: `apps/crm-web/src/features/collections/CollectionFollowUpDrawer.tsx`
  - Follow-up create/edit/complete/cancel drawer.
- Modify: `apps/crm-web/src/styles.css`
  - Collection page, worklist, timeline, hot indicators, and drawer styles.
- Modify: `docs/live-supabase-import-runbook.md`
  - Add migration entry and collection safety notes after the migration is applied.

## Task 1: Add Migration Safety Tests

**Files:**
- Modify: `tests/test_migration_sql.py`

- [ ] **Step 1: Add failing tests for migration 009**

Add collection tests to `MigrationSqlTests`:

```python
    def test_collection_workspace_migration_is_safe_and_audited(self):
        sql = (BASE_DIR / "migrations" / "009_collection_workspace.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        for table in [
            "collection_cases",
            "collection_case_versions",
            "collection_interaction_entries",
            "collection_follow_up_entries",
        ]:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)
            self.assertIn(f"grant select on table public.{table} to authenticated", normalized)

        for function_name in [
            "save_collection_case_update",
            "create_collection_interaction",
            "update_collection_interaction",
            "cancel_collection_interaction",
            "create_collection_follow_up",
            "update_collection_follow_up",
            "complete_collection_follow_up",
            "cancel_collection_follow_up",
        ]:
            self.assertIn(
                f"create or replace function public.{function_name}",
                normalized,
            )
            self.assertIn(
                f"grant execute on function public.{function_name}(jsonb) to authenticated",
                normalized,
            )

        for view in [
            "collection_worklist",
            "collection_case_history",
            "collection_interaction_history",
            "collection_follow_up_history",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertIn("crm_private.has_app_role(array['admin', 'management', 'crm_staff'])", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts'])", normalized)
        self.assertIn("crm_private.log_app_change", normalized)
        self.assertIn("source_kind", normalized)
        self.assertIn("construction_milestone", normalized)
        self.assertNotIn("service_role", normalized)

    def test_collection_workspace_migration_does_not_mutate_import_tables(self):
        sql = (BASE_DIR / "migrations" / "009_collection_workspace.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        forbidden_fragments = [
            "insert into public.units",
            "update public.units",
            "delete from public.units",
            "insert into public.customers",
            "update public.customers",
            "delete from public.customers",
            "insert into public.bookings",
            "update public.bookings",
            "delete from public.bookings",
            "insert into public.payment_plan_milestones",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "insert into public.receipt_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
            "insert into public.demand_lines",
            "update public.demand_lines",
            "delete from public.demand_lines",
        ]

        for fragment in forbidden_fragments:
            self.assertNotIn(fragment, normalized)
```

- [ ] **Step 2: Run migration tests and confirm failure**

Run:

```powershell
python -m unittest tests.test_migration_sql
```

Expected: fails because `migrations/009_collection_workspace.sql` does not exist yet.

## Task 2: Create Collection Migration

**Files:**
- Create: `migrations/009_collection_workspace.sql`
- Modify: `tests/test_migration_sql.py`

- [ ] **Step 1: Create operational collection tables**

Create tables from the data model in [docs/superpowers/specs/2026-07-06-collection-page-v1-design.md](../specs/2026-07-06-collection-page-v1-design.md):

- `public.collection_cases`
- `public.collection_case_versions`
- `public.collection_interaction_entries`
- `public.collection_follow_up_entries`

Required table rules:

- Every table has `created_by`, `updated_by`, `created_at`, and `updated_at`.
- Every table references `public.units(unit_id)`.
- Versioned tables keep superseded/cancelled/completed rows instead of deleting history.
- `collection_case_versions.source_kind` and `collection_follow_up_entries.source_kind` allow `construction_milestone` for future integration.
- Add indexes for `unit_id`, active status lookups, owner/assignee, priority, and due/contact timestamps.

- [ ] **Step 2: Add RLS, grants, updated-at triggers, and audit triggers**

Required policies:

- Select policies for collection operational tables:
  - `admin`, `management`, `crm_staff`, and `accounts` can read collection workspace data.
  - `legal` is excluded from v1 collection tables.
- No direct insert/update/delete grants to browser clients.
- Grant `select` on collection tables and views to `authenticated`.
- Grant RPC `execute` only to `authenticated`.
- Use `crm_private.set_updated_at()` on update.
- Use `crm_private.log_app_change()` after insert/update/delete.

- [ ] **Step 3: Add RPC functions**

Create these functions:

- `public.save_collection_case_update(request jsonb)`
- `public.create_collection_interaction(request jsonb)`
- `public.update_collection_interaction(request jsonb)`
- `public.cancel_collection_interaction(request jsonb)`
- `public.create_collection_follow_up(request jsonb)`
- `public.update_collection_follow_up(request jsonb)`
- `public.complete_collection_follow_up(request jsonb)`
- `public.cancel_collection_follow_up(request jsonb)`

RPC rules:

- All functions require `auth.uid()` to be present.
- Collection write roles are `admin`, `management`, and `crm_staff`.
- Admin/management can edit all collection records.
- CRM staff can update/cancel their own interactions.
- CRM staff can update/complete/cancel follow-ups they created or that are assigned to them.
- Case updates create the case if missing, supersede the active version, and insert a new active version.
- Interaction updates supersede the active interaction and insert a replacement.
- Follow-up updates supersede the active follow-up and insert a replacement.
- Completion and cancellation require notes.
- All functions use `security definer` and `set search_path = public, crm_private, pg_temp`.

- [ ] **Step 4: Add read views**

Create:

- `public.collection_worklist`
- `public.collection_case_history`
- `public.collection_interaction_history`
- `public.collection_follow_up_history`
- `public.collection_timeline_history`

View rules:

- Use `with (security_invoker = true)`.
- Join worklist data to `public.ledger_unit_summaries`.
- Compute `financial_pending_amount` from demand minus receipt totals when that signal is usable, falling back to ledger balance when totals are missing or internally overpaid/mismatched.
- Include masked customer name from `public.customer_redactions`, plus a role-gated collection display name that shows the full customer name only to collection-capable roles.
- Include active case, latest interaction, active follow-up, overdue follow-up, and hot/urgent fields.
- `collection_timeline_history` unions case versions, interaction entries, and follow-up entries into one timestamped stream with `event_kind`, `event_status`, `event_at`, `created_at`, `updated_at`, `actor_user_id`, `title`, `body`, `metadata`, and `source_kind`.
- Grant select to `authenticated`.

- [ ] **Step 5: Run migration tests**

Run:

```powershell
python -m unittest tests.test_migration_sql
```

Expected: all migration SQL tests pass.

## Task 3: Add Collection Roles

**Files:**
- Modify: `apps/crm-web/src/lib/roles.ts`
- Modify: `apps/crm-web/src/lib/roles.test.ts`

- [ ] **Step 1: Add permission helpers**

Add helpers:

```ts
const collectionViewerRoles = new Set<AppRole>(["admin", "management", "accounts", "crm_staff"]);
const collectionManagerRoles = new Set<AppRole>(["admin", "management", "crm_staff"]);
const collectionAdminRoles = new Set<AppRole>(["admin", "management"]);

export function canViewCollections(role: AppRole | null | undefined) {
  return role ? collectionViewerRoles.has(role) : false;
}

export function canManageCollections(role: AppRole | null | undefined) {
  return role ? collectionManagerRoles.has(role) : false;
}

export function canManageAllCollections(role: AppRole | null | undefined) {
  return role ? collectionAdminRoles.has(role) : false;
}
```

- [ ] **Step 2: Add tests**

Test matrix:

- `admin`: view/manage/manage all.
- `management`: view/manage/manage all.
- `crm_staff`: view/manage, not manage all.
- `accounts`: view only.
- `legal`: no collection access.
- `null`: no collection access.

- [ ] **Step 3: Run role tests**

Run:

```powershell
pnpm --dir apps/crm-web test -- src/lib/roles.test.ts
```

Expected: role tests pass.

## Task 4: Add Collection Types And Workflow Model

**Files:**
- Create: `apps/crm-web/src/features/collections/types.ts`
- Create: `apps/crm-web/src/features/collections/collectionWorkflowModel.ts`
- Create: `apps/crm-web/src/features/collections/collectionWorkflowModel.test.ts`

- [ ] **Step 1: Define TypeScript types**

Include:

- `CollectionWorklistRow`
- `CollectionCaseHistoryRow`
- `CollectionInteractionHistoryRow`
- `CollectionFollowUpHistoryRow`
- `CollectionTimelineEntry`
- `CollectionFilters`
- `CollectionCaseUpdateDraft`
- `CollectionInteractionDraft`
- `CollectionFollowUpDraft`
- `CollectionCompletionDraft`
- `CollectionCancellationDraft`

Status unions must match the SQL checks:

```ts
export type CollectionStatus =
  | "open"
  | "in_progress"
  | "promise_to_pay"
  | "dispute"
  | "on_hold"
  | "escalated"
  | "resolved"
  | "closed";

export type CollectionPriority = "low" | "normal" | "high" | "urgent";
export type FollowUpBand = "all" | "overdue" | "today" | "next7" | "none";
export type PendingBand = "all" | "positive" | "cleared" | "activeOnly";
```

- [ ] **Step 2: Add workflow model helpers**

Create pure helpers:

- `createEmptyCaseUpdateDraft(unitId: string)`
- `createEmptyInteractionDraft(unitId: string)`
- `createEmptyFollowUpDraft(unitId: string)`
- `validateCaseUpdateDraft`
- `validateInteractionDraft`
- `validateFollowUpDraft`
- `validateCompletionDraft`
- `validateCancellationDraft`
- `buildCollectionCaseUpdatePayload`
- `buildCreateCollectionInteractionPayload`
- `buildUpdateCollectionInteractionPayload`
- `buildCancelCollectionInteractionPayload`
- `buildCreateCollectionFollowUpPayload`
- `buildUpdateCollectionFollowUpPayload`
- `buildCompleteCollectionFollowUpPayload`
- `buildCancelCollectionFollowUpPayload`

Validation rules:

- Case progress requires unit ID, status, stage, and priority.
- Interaction requires unit ID, contacted time, channel, outcome, and non-empty note.
- Follow-up requires unit ID, due time, follow-up type, and priority.
- Completion and cancellation require a non-empty note.
- Promised amount parses as number or `null`.

- [ ] **Step 3: Add workflow model tests**

Cover:

- Empty interaction fails.
- Valid interaction payload keeps promise fields and raw values.
- Empty follow-up fails.
- Valid follow-up payload keeps assignment and priority.
- Case update payload trims optional fields.
- Completion/cancellation reject empty notes.

- [ ] **Step 4: Run collection model tests**

Run:

```powershell
pnpm --dir apps/crm-web test -- src/features/collections/collectionWorkflowModel.test.ts
```

Expected: collection workflow model tests pass.

## Task 5: Add Filtering And Sorting

**Files:**
- Create: `apps/crm-web/src/features/collections/filtering.ts`
- Create: `apps/crm-web/src/features/collections/filtering.test.ts`

- [ ] **Step 1: Implement pure filtering helpers**

Create:

- `filterCollectionRows(rows, filters)`
- `sortCollectionRows(rows)`
- `collectionPendingAmount(row)`
- `isCollectionHot(row)`
- `matchesFollowUpBand(row, band, now)`
- `paginateCollectionRows(rows, page, pageSize)`

Rules:

- Default sorting: overdue follow-up, urgent/high priority, larger pending amount, oldest last contact.
- Hot is true for priority `high` or `urgent`, overdue follow-up count greater than zero, or expired promise with remaining pending amount.
- Search includes unit, tower, customer display name, funding, status, priority, stage, notes, latest outcome, and source fields.

- [ ] **Step 2: Add filtering tests**

Cover:

- Search finds unit, customer display, note, and outcome.
- Tower/status/funding filters work.
- Priority filter works.
- Pending bands work.
- Follow-up bands work for overdue, today, next 7 days, and none.
- Hot detection is explainable.
- Sort order puts overdue urgent high-value work first.

- [ ] **Step 3: Run filtering tests**

Run:

```powershell
pnpm --dir apps/crm-web test -- src/features/collections/filtering.test.ts
```

Expected: filtering tests pass.

## Task 6: Add Collection API Layer

**Files:**
- Create: `apps/crm-web/src/features/collections/api.ts`

- [ ] **Step 1: Add query hooks**

Create hooks:

- `useCollectionWorklist()`
- `useCollectionCaseHistory(unitId)`
- `useCollectionInteractionHistory(unitId)`
- `useCollectionFollowUpHistory(unitId)`
- `useCollectionTimelineHistory(unitId)`
- `useRefreshCollections()`

Query keys:

- `["collections", "worklist"]`
- `["collections", "case-history", unitId]`
- `["collections", "interactions", unitId]`
- `["collections", "follow-ups", unitId]`
- `["collections", "timeline", unitId]`

Refresh should invalidate:

- `["collections"]`
- `["ledger"]`
- `["unit-detail"]`
- `["units"]`

- [ ] **Step 2: Add RPC wrappers**

Create wrappers for all collection RPC functions and use workflow payload builders.

- [ ] **Step 3: Run typecheck**

Run:

```powershell
pnpm --dir apps/crm-web typecheck
```

Expected: type errors are limited to route/components not yet added.

## Task 7: Build Collection Page Shell

**Files:**
- Create: `apps/crm-web/src/features/collections/CollectionPage.tsx`
- Create: `apps/crm-web/src/features/collections/CollectionWorklistTable.tsx`
- Modify: `apps/crm-web/src/App.tsx`
- Modify: `apps/crm-web/src/features/layout/AppShell.tsx`

- [ ] **Step 1: Add route**

Add:

```tsx
import { CollectionPage } from "./features/collections/CollectionPage";
```

Add route inside `AppShell`:

```tsx
<Route path="/collections" element={<CollectionPage />} />
```

- [ ] **Step 2: Update sidebar**

Change Collections nav item from:

```ts
{ label: "Collections", path: "/units?focus=collections", icon: Database },
```

to:

```ts
{ label: "Collections", path: "/collections", icon: Database },
```

- [ ] **Step 3: Build page state**

`CollectionPage` should include:

- `useOutletContext` for profile.
- Permission guard using `canViewCollections`.
- `useCollectionWorklist`.
- Search/filter state.
- Selected unit state.
- Pagination.
- Summary totals.
- Worklist table.
- Unit panel placeholder.

- [ ] **Step 4: Build worklist table**

Columns:

- Unit.
- Tower.
- Customer.
- Status.
- Funding.
- Pending.
- Receipts.
- Latest receipt.
- Collection status.
- Stage.
- Priority.
- Owner.
- Last contacted.
- Next follow-up.

- [ ] **Step 5: Run typecheck**

Run:

```powershell
pnpm --dir apps/crm-web typecheck
```

Expected: remaining errors are limited to panel/drawer imports not yet created.

## Task 8: Build Unit Panel And Drawers

**Files:**
- Create: `apps/crm-web/src/features/collections/CollectionUnitPanel.tsx`
- Create: `apps/crm-web/src/features/collections/CollectionProgressDrawer.tsx`
- Create: `apps/crm-web/src/features/collections/CollectionInteractionDrawer.tsx`
- Create: `apps/crm-web/src/features/collections/CollectionFollowUpDrawer.tsx`
- Modify: `apps/crm-web/src/features/collections/CollectionPage.tsx`

- [ ] **Step 1: Build selected-unit panel**

Panel sections:

- Unit/customer header.
- Ledger summary metrics.
- Current collection state.
- Action buttons gated by `canManageCollections`.
- Conversation timeline.
- Unified vertical timestamped timeline for every case update, conversation, follow-up creation/edit/completion/cancellation.
- Follow-up list.
- Link to `/ledger` with the selected unit carried in route state or search params if the Ledger page supports it later.

- [ ] **Step 2: Build progress drawer**

Fields:

- Status.
- Stage.
- Priority.
- Owner.
- Promised amount.
- Promised date.
- Hot reason.
- Progress note.

- [ ] **Step 3: Build interaction drawer**

Fields:

- Contacted at.
- Channel.
- Direction.
- Contacted party.
- Outcome.
- Conversation note.
- Promised amount.
- Promised date.
- Follow-up required.
- Suggested follow-up time.

- [ ] **Step 4: Build follow-up drawer**

Fields:

- Due date/time.
- Follow-up type.
- Assigned to.
- Priority.
- Reason note.
- Completion note for complete action.
- Cancellation note for cancel action.

- [ ] **Step 5: Wire mutations and refresh**

On successful mutation:

- Close drawer.
- Invalidate collection, ledger, units, and unit detail queries through `useRefreshCollections`.
- Keep selected unit stable.

- [ ] **Step 6: Run frontend tests and typecheck**

Run:

```powershell
pnpm --dir apps/crm-web test
pnpm --dir apps/crm-web typecheck
```

Expected: tests and typecheck pass.

## Task 9: Add Styles

**Files:**
- Modify: `apps/crm-web/src/styles.css`

- [ ] **Step 1: Add collection workspace styles**

Add styles for:

- `.collection-workspace`
- `.collection-main-pane`
- `.collection-worklist-table`
- `.collection-unit-panel`
- `.collection-priority`
- `.collection-priority.urgent`
- `.collection-priority.high`
- `.collection-timeline`
- `.collection-timeline-entry`
- `.collection-timeline-marker`
- `.collection-timeline-meta`
- `.collection-follow-up-list`
- `.collection-hot-chip`

Style guidance:

- Match Ledger density.
- Keep cards radius at 8px or less.
- Use table overflow for wide content.
- Keep panel stacked below table on small screens.

- [ ] **Step 2: Verify responsive layout**

Run the dev server and inspect desktop and narrow widths:

```powershell
pnpm --dir apps/crm-web dev
```

Expected: Collection table and panel do not overlap or clip controls.

## Task 10: Apply Migration And Update Runbook

**Files:**
- Modify: `docs/live-supabase-import-runbook.md`

- [ ] **Step 1: Apply migration**

Apply `migrations/009_collection_workspace.sql` through the same live Supabase process used for prior migrations with migration name:

```text
collection_workspace
```

Expected: SQL completes without errors.

- [ ] **Step 2: Update runbook**

Add to Applied Migrations:

```markdown
- `collection_workspace`
```

Add safety note:

```markdown
Collection conversations, follow-ups, and progress are operational records stored separately from imported Excel evidence. Collection pending amounts are read from Ledger/effective receipt views; received money remains controlled by Accounts receipt data.
```

## Task 11: Final Verification

**Files:**
- No code files.

- [ ] **Step 1: Run all local checks**

Run:

```powershell
python -m unittest
pnpm --dir apps/crm-web test
pnpm --dir apps/crm-web typecheck
pnpm --dir apps/crm-web build
```

Expected:

- Python unittest suite passes.
- Vitest suite passes.
- TypeScript typecheck passes.
- Vite build passes, allowing any existing chunk-size warning.

- [ ] **Step 2: Confirm import-table immutability**

Run:

```powershell
rg -n "insert into public\\.units|update public\\.units|delete from public\\.units|insert into public\\.customers|update public\\.customers|delete from public\\.customers|insert into public\\.bookings|update public\\.bookings|delete from public\\.bookings|insert into public\\.payment_plan_milestones|update public\\.payment_plan_milestones|delete from public\\.payment_plan_milestones|insert into public\\.receipt_lines|update public\\.receipt_lines|delete from public\\.receipt_lines|insert into public\\.demand_lines|update public\\.demand_lines|delete from public\\.demand_lines" migrations apps\\crm-web\\src
```

Expected: no matches introduced by the collection implementation.

- [ ] **Step 3: Confirm no service-role exposure**

Run:

```powershell
rg -n "service_role|SUPABASE_SERVICE|sk-[A-Za-z0-9]" apps\\crm-web migrations
```

Expected: no matches.

- [ ] **Step 4: Manual browser QA**

Checks:

- Admin can open `/collections` and see all collection rows.
- CRM staff can open `/collections`.
- CRM staff can record a conversation.
- CRM staff can schedule and complete a follow-up.
- CRM staff can update progress.
- CRM staff cannot mutate receipts or imported ledger rows from Collections.
- Admin/management can edit all collection records.
- Accounts can view collection context and ledger status.
- Legal cannot access the Collection workspace.
- Adding an Accounts receipt changes Collection pending amount after refresh.
- Construction milestone fields are invisible in the UI unless a future source creates records.

## Future Slices

- Construction milestone notification generator.
- Collection assignment and bulk reassignment.
- Legal escalation from disputed collection cases.
- Collection dashboard/reporting.
- Communication channel integrations.
- SLA reminders and automation.
- Export/download.
- Expanded PII policy if CRM staff need raw contact details inside the app.
