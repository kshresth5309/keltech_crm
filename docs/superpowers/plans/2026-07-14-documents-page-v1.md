# Documents Page v1 Implementation Plan

**Status:** Implemented and migrated live on 2026-07-15. Role-specific manual QA remains in `docs/qa/documents-v1-live-checklist.md`.

**Goal:** Deliver a secure per-unit Google Drive link register at `/documents` and inside Unit Detail, with lean data entry, role-scoped viewing and maintenance, guarded updates, and append-only history.

**Design:** `docs/superpowers/specs/2026-07-14-documents-page-v1-design.md`

**Architecture:** Store a stable unit-document header and append-only versions in new operational tables. Read current data through a shared role-filtered view and history through a narrower view. Submit all changes through one authenticated, role-checked RPC. Do not upload files or modify imported evidence.

**Likely stack:** Supabase Postgres/RLS/RPC/views, React, TypeScript, TanStack Query, Vitest, Python migration contract tests, Vite.

## Release Boundary

V1 includes current Drive links, categories, statuses, notes, actor/timestamps, version history, Documents Page, and Unit Detail integration.

It excludes file storage, Drive API integration, required-document checklists, reminders, approval workflows, and every Legal case/progress feature.

## Implementation Rules

- Preserve all imported tables and raw values.
- Store no file bytes, base64, thumbnails, OAuth tokens, or signed credentials.
- Keep the staff form to title, category, Drive URL, status, and optional notes.
- Derive unit, actors, and timestamps from page context/authentication/server state.
- Follow the existing active/superseded version and `crm_change_log` audit patterns.
- Use test-first changes for role helpers, workflow validation, and migration contracts.
- Check the current migration order before creating a migration; use the Supabase CLI migration workflow when implementation begins.
- Apply a remote migration only with explicit authorization in the implementation turn.
- Preserve unrelated dirty-worktree changes.

## Phase 0: Confirm The Narrow Policy

### Task 0.1: Confirm contributor and deletion policy

- [x] CRM staff, Accounts, and Legal can read and maintain every category.
- [x] Categories do not divide contributor upload or viewing permissions.
- [x] All contributors can request deletion.
- [x] Only admin/management can approve or reject deletion.
- [ ] Confirm Construction Head can read `possession`.
- [ ] Keep admin, management, and CRM staff on all categories.
- [ ] Record any approved changes in the design and tests before schema work.

### Task 0.2: Confirm Drive operating rules

- [ ] Confirm accepted hosts are `drive.google.com` and `docs.google.com`, HTTPS only.
- [ ] Confirm company guidance for named-account or Google Group sharing.
- [ ] Confirm archived links do not need restore in v1.

**Gate:** No database work begins until the category visibility matrix is explicit because it controls RLS and potentially exposes KYC links.

## Phase 1: Role And Validation Contracts

### Task 1.1: Add failing role tests

**Modify:**

- `apps/crm-web/src/lib/roles.test.ts`

- [ ] Test `canViewDocuments` for every active role.
- [ ] Test document contributor access for CRM staff, Accounts, and Legal across every category.
- [ ] Test deletion approval for admin/management only.
- [ ] Test category read-only visibility for Construction Head.
- [ ] Test null/inactive behavior.

### Task 1.2: Add failing document model tests

**Create:**

- `apps/crm-web/src/features/documents/documentModel.ts`
- `apps/crm-web/src/features/documents/documentModel.test.ts`

- [ ] Test required title, category, URL, and status.
- [ ] Test HTTPS and allowed Google host validation.
- [ ] Reject embedded credentials and unsupported URLs.
- [ ] Test field length limits and optional note normalization.
- [ ] Test no-change detection for prefilled edit forms.
- [ ] Test default status `active`.

### Task 1.3: Add migration contract tests

**Modify:**

- `tests/test_migration_sql.py`

- [ ] Assert both tables, constraints, foreign keys, indexes, and RLS exist.
- [ ] Assert one-active-version uniqueness.
- [ ] Assert the guarded RPC validates role and actor.
- [ ] Assert current/history views use `security_invoker = true`.
- [ ] Assert grants/revokes and audit triggers.
- [ ] Assert no writes to imported unit, customer, booking, demand, receipt, payment-plan, or source tables.
- [ ] Run focused tests and confirm they fail for the intended missing implementation.

## Phase 2: Operational Schema And Audit

### Task 2.1: Create the document tables

**Create through one new migration:**

- `unit_documents`
- `unit_document_versions`
- `unit_document_deletion_requests`

- [ ] Add stable unit/document identity and server-derived creation metadata.
- [ ] Add title, category, URL, status, optional notes, and version metadata.
- [ ] Add enum/check constraints for the ten categories, three document statuses, and active/superseded version status.
- [ ] Add unique `(document_id, version_no)` and a partial one-active-version index.
- [ ] Add foreign-key and filter indexes for unit, document, actors, active category, status, and timestamps.
- [ ] Register both tables with the existing `crm_change_log` audit trigger pattern.
- [ ] Add one-pending-request-per-document protection and audit the approval state.

### Task 2.2: Add database authorization helpers

- [ ] Add one role/category visibility helper in `crm_private`.
- [ ] Treat admin, management, and CRM staff as full document viewers and managers.
- [ ] Encode full contributor access and the Construction read scope.
- [ ] Deny inactive profiles and anonymous users.
- [ ] Keep the mapping stable and covered by SQL tests.

## Phase 3: Guarded Writes And RLS

### Task 3.1: Implement `save_unit_document(request jsonb)`

- [ ] Support `create`, `update`, `request_delete`, and `review_delete` actions.
- [ ] Require admin, management, CRM staff, Accounts, or Legal.
- [ ] Derive actor from `auth.uid()` and validate the active app profile.
- [ ] Validate the unit through `effective_units`.
- [ ] Validate category/status/length limits and allowed Drive URL server-side.
- [ ] Permit CRM staff, Accounts, and Legal to use every category.
- [ ] Lock the stable record/current version for update and archive.
- [ ] Supersede and append atomically.
- [ ] Return explicit create/update/request/approval/rejection results.
- [ ] Require admin/management approval before appending an archived version.
- [ ] Never hard delete document records, versions, or approval history.
- [ ] Revoke from `PUBLIC`/`anon` and grant only the necessary authenticated execute permission.

### Task 3.2: Apply RLS and direct-write denial

- [ ] Enable RLS on both tables.
- [ ] Revoke direct inserts, updates, and deletes from browser roles.
- [ ] Permit full current/history reads for admin, management, and CRM staff.
- [ ] Permit CRM staff, Accounts, and Legal to read and maintain every category and read history.
- [ ] Permit Construction Head read-only access to the confirmed mapped category.
- [ ] Deny superseded-version and deletion-request reads to Construction Head.
- [ ] Test all six roles, inactive profiles, and anonymous access.
- [ ] Test that changing category never removes access from CRM staff, Accounts, or Legal.

## Phase 4: Shared Read Models

### Task 4.1: Create `unit_document_workspace`

- [ ] Use `security_invoker = true`.
- [ ] Return only active versions allowed by underlying RLS.
- [ ] Join current tower/floor from `effective_units`.
- [ ] Join safe actor display names for added/updated metadata.
- [ ] Include the current version number and all table/filter fields.
- [ ] Include the latest deletion-request state.
- [ ] Sort/filter efficiently at the expected unit volume.

### Task 4.2: Create `unit_document_history`

- [ ] Use `security_invoker = true`.
- [ ] Allow full history to admin, management, CRM staff, Accounts, and Legal.
- [ ] Include version, values, actor display name, recorded time, and active/superseded state.
- [ ] Verify Construction Head cannot reach historical URLs through the view or base tables.

### Task 4.3: Create `unit_document_deletion_queue`

- [ ] Expose pending/reviewed requests to admin and management.
- [ ] Include current document/unit context plus requester/reviewer metadata.
- [ ] Keep approval actions in the guarded RPC.

### Task 4.4: Verify database behavior

- [ ] Test create -> identical update -> real update -> deletion request -> reject and request -> approve/archive.
- [ ] Confirm version counts and current row selection after every action.
- [ ] Test invalid unit, invalid role, invalid URL, and concurrent update behavior.
- [ ] Run database security/performance advisors and address new actionable warnings.

## Phase 5: Frontend Feature Foundation

### Task 5.1: Add document roles and types

**Modify:**

- `apps/crm-web/src/lib/roles.ts`

**Create:**

- `apps/crm-web/src/features/documents/types.ts`
- `apps/crm-web/src/features/documents/api.ts`

- [ ] Add contributor, deletion-approver, and Construction-view helpers matching database policy.
- [ ] Type workspace rows, history rows, form draft, and RPC result.
- [ ] Add queries for the current workspace and per-document history.
- [ ] Add create/update/archive mutations.
- [ ] Invalidate Documents Page and Unit Detail document queries after successful writes.

### Task 5.2: Build the reusable form drawer

**Create:**

- `apps/crm-web/src/features/documents/DocumentDrawer.tsx`

- [ ] Support create and prefilled edit modes.
- [ ] On Unit Detail, lock the unit field to the selected unit.
- [ ] On Documents Page, provide searchable unit selection.
- [ ] Keep inputs limited to title, category, URL, status, and optional notes.
- [ ] Default status to Active and avoid asking users to type actor/time metadata.
- [ ] Disable repeated submits and show server errors clearly.
- [ ] Add safe **Open in Drive** behavior.

## Phase 6: Dedicated Documents Page

### Task 6.1: Add the route and navigation permission

**Modify:**

- `apps/crm-web/src/App.tsx`
- `apps/crm-web/src/features/layout/AppShell.tsx`

- [ ] Replace `/units?focus=documents` with `/documents`.
- [ ] Show the navigation item only to roles passing `canViewDocuments`.
- [ ] Add a route-level permission denial as defense in depth.

### Task 6.2: Build `DocumentsPage`

**Create:**

- `apps/crm-web/src/features/documents/DocumentsPage.tsx`
- focused presentational components as needed in the same feature folder

- [ ] Add search plus tower, unit, category, and status filters.
- [ ] Exclude archived by default.
- [ ] Add result count and current-documents table.
- [ ] Show unit, tower, title, category, status, actors/times, and Open in Drive.
- [ ] Show add/edit/request-deletion actions to contributors and review actions only to admin/management.
- [ ] Add loading, error, empty, and filtered-empty states.
- [ ] Add a detail drawer with notes and metadata.
- [ ] Add history to the drawer for every document contributor.
- [ ] Add the admin/management deletion-review queue.
- [ ] Preserve `?unit=<unit_id>` as a shareable Unit Detail handoff/filter.

## Phase 7: Unit Detail Integration

### Task 7.1: Add isolated document reads

**Modify:**

- `apps/crm-web/src/features/units/api.ts`
- `apps/crm-web/src/features/units/UnitDetail.tsx`

- [ ] Query the current document workspace by selected unit and role.
- [ ] Keep document loading/error state isolated from the existing combined Unit Detail query where practical.
- [ ] Avoid refetching unrelated ledger/construction data for a simple document filter change.

### Task 7.2: Add the Documents section

- [ ] Show current visible count and a compact document list.
- [ ] Show title, category, status, updated time, and Open in Drive.
- [ ] Add create/edit/request-deletion actions for admin, management, CRM staff, Accounts, and Legal across all categories.
- [ ] Preselect and lock the current unit in create mode.
- [ ] Link to `/documents?unit=<unit_id>` for the full view/history.
- [ ] Verify CRM staff, Accounts, and Legal all receive every category while Construction Head remains possession-only.

## Phase 8: Verification And Handoff

### Task 8.1: Local verification

- [ ] Run Python migration contract tests.
- [ ] Run focused role/document Vitest suites.
- [ ] Run the full frontend test suite.
- [ ] Run TypeScript typecheck.
- [ ] Run the production build.
- [ ] Inspect the diff for unrelated or imported-data changes.

### Task 8.2: Database and role verification

- [ ] Apply only to the approved target after explicit authorization.
- [ ] Verify unrestricted CRUD-through-RPC behavior with admin/management/CRM authenticated sessions.
- [ ] Verify unrestricted category create/view/update/request-delete behavior with Accounts and Legal sessions.
- [ ] Verify only admin/management can approve or reject deletion.
- [ ] Verify read-only filtered views with a Construction Head session.
- [ ] Verify direct table writes and scoped-role history reads fail.
- [ ] Confirm imported table counts and representative raw values remain unchanged.
- [ ] Run post-migration advisors.

### Task 8.3: Browser and operational QA

- [ ] Add a Drive link from Documents Page and confirm it appears in Unit Detail.
- [ ] Add a link from Unit Detail and confirm it appears under the correct page filter.
- [ ] Open a valid permitted Drive link in a new tab.
- [ ] Verify edit history and automatic actor/timestamps.
- [ ] Verify identical save produces no new version.
- [ ] Verify archive hides the row by default but retains history.
- [ ] Verify the Construction Head possession-only boundary and unrestricted contributor categories.
- [ ] Verify responsive layout and accessible action labels.
- [ ] Create a separate Documents v1 QA checklist under `docs/qa/`.

## Definition Of Done

Documents Page v1 is complete only when:

- per-unit Google Drive links can be created, viewed, updated, categorized, and archived
- the same current records appear on `/documents` and Unit Detail
- staff type only the five approved operational fields
- added/updated actors and timestamps are server-derived
- every real update creates a preserved version and unchanged submits do not
- CRM/Accounts/Legal full category contributor access, admin/management deletion approval, and Construction read scope pass database tests
- no file content is stored and no Google Drive API is introduced
- imported raw data remains unchanged
- Legal workflows remain outside the module
- tests, typecheck, build, RLS checks, and authorized live QA pass

## Suggested Implementation Order

1. Confirm category/Drive policy.
2. Add failing role, validation, and migration tests.
3. Implement schema, RPC, RLS, and views.
4. Build shared document types/API/form.
5. Build `/documents`.
6. Integrate Unit Detail.
7. Run local, database, and role-specific QA.
