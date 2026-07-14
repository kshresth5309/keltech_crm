# Construction Progress Page v1 Implementation Plan

> **Current status:** Implemented and live on 2026-07-13. Role-specific manual QA remains tracked separately.

## Implementation Outcome

- Construction Progress v1 is implemented at `/construction`.
- Live migrations: `017_construction_progress_workspace.sql` and `018_construction_milestone_catalog.sql`.
- Five practical canonical seeds are live: floor/roof slab, superstructure, tile work, internal painting, and possession readiness.
- Every seed defaults to `collection_relevant = false`; a trigger candidate requires an explicit admin/management-approved payment-plan mapping and a current completion.
- Construction progress writes are atomic, versioned, audited, role checked, capped at 250 units, and idempotent for repeated state submissions.
- Imported payment plans, demands, receipts, and units were not changed.
- Supabase pagination is explicit for the 1,800-row workspace and 3,452-row mapping review.
- Admin browser smoke testing covered navigation, five milestones, tower/floor filtering, unit selection, action enablement, configuration, and payment mapping review.
- A rollback-only live workflow verified complete -> duplicate complete -> reopen -> two history versions while leaving zero persisted test progress.
- Live session checks for `construction_head`, `management`, and `crm_staff` remain in the separate QA checklist because the live project currently has only one active admin profile.

**Goal:** Deliver a secure, versioned construction milestone checklist with unit-level progress, bulk tower/floor/unit updates, reviewed payment-plan connections, and read-only collection-trigger candidates.

**Design:** `docs/superpowers/specs/2026-07-13-construction-progress-page-v1-design.md`

**Architecture:** Keep imported evidence untouched. Store stable milestone/progress/link identities separately from append-only active/superseded versions. Treat every bulk update as an immutable batch whose selected units are snapshotted. Use role-checked database RPCs for writes and security-invoker views for reads.

**Likely stack:** Supabase Postgres/RLS/RPC/views, React, TypeScript, TanStack Query, Vitest, Python migration contract tests, Vite.

## Release Boundary

Construction Page v1 includes checklist/progress tracking, corrections/history, payment-link review, and a derived trigger candidate view.

It does **not** send notifications, mutate Collection cases, generate demands, or post ledger entries. Integration UI work is scheduled after the tracker is stable.

## Implementation Rules

- Preserve `units`, `payment_plan_milestones`, `demand_lines`, `receipt_lines`, and all imported source fields.
- Do not modify active operational payment-plan lines to store construction state.
- Follow test-first steps for role helpers, filtering, workflow modeling, and migration contracts.
- Create migrations with the installed Supabase CLI's documented `migration new` command when implementation starts; do not invent a timestamped CLI migration filename.
- Use the next available repository migration number only after checking the branch at implementation time. Based on the current workspace, the expected descriptive migration is `017_construction_progress_workspace.sql`.
- Run Supabase advisors and the repository verification suite before any live schema application.
- Apply a live migration only with explicit authorization for that implementation turn.
- Preserve unrelated dirty-worktree changes.

## Phase 0: Confirm Source And Business Inputs

### Task 0.1: Profile payment-plan construction wording

**Read:**

- `data/importer_dry_run/import_preview.json`
- `public.effective_payment_plan_rows` through a read-only query if live access is available
- `apps/crm-web/src/features/units/paymentPlanNormalizer.ts`

- [ ] Count unique raw construction-like milestone labels by tower.
- [ ] Record exact, inferred, manual-review, and unparsed counts.
- [ ] Identify repeated floor slab, superstructure, tile, painting, and possession patterns.
- [ ] Identify source lines that could match more than one canonical milestone.
- [ ] Produce a short mapping appendix without changing source rows.

### Task 0.2: Confirm minimal operating choices

- [ ] Confirm the seed milestone list and order with management/construction operations.
- [ ] Keep `collection_relevant = false` for every seed not explicitly approved.
- [ ] Confirm back-date rule and server batch cap.
- [ ] Confirm the default checklist unit-status filter.

**Gate:** No schema or UI work begins until the milestone seed list is explicit. Unclear payment rows remain `manual_review`.

## Phase 1: Role And Migration Contracts

### Task 1.1: Add failing role tests

**Modify:**

- `apps/crm-web/src/lib/roles.test.ts`
- `tests/test_migration_sql.py`

- [ ] Test that `construction_head` is a valid `AppRole` and has a label.
- [ ] Test `canViewConstruction` for construction head, admin, management, and CRM staff.
- [ ] Test `canManageConstructionProgress` for construction head/admin/management only.
- [ ] Test `canManageConstructionConfiguration` for admin/management only.
- [ ] Test that accounts/legal have no Construction page access in v1.
- [ ] Add migration contract assertions for the role constraint, all new tables, RLS, active-version indexes, guarded RPCs, security-invoker views, grants/revokes, and audit triggers.
- [ ] Assert the migration contains no update/delete against imported evidence tables.
- [ ] Run the focused tests and confirm they fail for the intended missing functionality.

### Task 1.2: Extend the role model

**Modify:**

- `apps/crm-web/src/lib/roles.ts`
- the new Construction migration

- [ ] Add `construction_head` to the database role check constraint without dropping existing valid roles.
- [ ] Add `construction_head` to the TypeScript union and label map.
- [ ] Add view/manage/configuration helper functions matching the approved matrix.
- [ ] Verify existing role tests continue to pass.

## Phase 2: Construction Operational Schema

### Task 2.1: Create versioned catalog tables

**Create via migration:**

- `construction_milestones`
- `construction_milestone_versions`

- [ ] Add stable code uniqueness.
- [ ] Add version status and one-active-version partial unique index.
- [ ] Add change-note and actor/timestamp fields.
- [ ] Seed only the confirmed minimal catalog.
- [ ] Default `collection_relevant` to false.

### Task 2.2: Create batch and progress tables

**Create via migration:**

- `construction_progress_batches`
- `construction_progress_batch_units`
- `construction_unit_progress`
- `construction_unit_progress_versions`

- [ ] Add unit/milestone uniqueness for stable progress headers.
- [ ] Add one-active-progress-version partial unique index.
- [ ] Constrain action, status, version status, and batch result values.
- [ ] Snapshot tower/floor for every selected batch unit.
- [ ] Add foreign-key indexes and summary/filter indexes.
- [ ] Register audit triggers using the existing `crm_change_log` pattern.

### Task 2.3: Create payment-link tables

**Create via migration:**

- `construction_payment_plan_links`
- `construction_payment_plan_link_versions`

- [ ] Store source kind and source row ID without changing either payment-plan source table.
- [ ] Validate actual source rows in guarded functions because the union view cannot be a foreign-key target.
- [ ] Add suggestion/approval/rejection and confidence fields.
- [ ] Add one-active-link-version partial unique index.
- [ ] Prevent ambiguous active mappings unless explicitly resolved.
- [ ] Add audit triggers and lookup indexes.

## Phase 3: RLS And Guarded RPCs

### Task 3.1: Enable and test RLS

- [ ] Enable RLS on every new public table.
- [ ] Revoke all direct privileges from public, anon, and authenticated before adding narrow grants.
- [ ] Add read policies for the four in-scope roles.
- [ ] Keep direct version-table writes unavailable to authenticated browser clients.
- [ ] Add focused SQL role tests for construction head/admin/management/CRM staff plus denial tests for accounts/legal/inactive/anon.
- [ ] Confirm UPDATE behavior is never accidentally dependent on a missing SELECT policy because writes go through guarded RPCs.

### Task 3.2: Implement `record_construction_progress`

- [ ] Put privileged helper logic in `crm_private` with a fixed search path.
- [ ] Revoke function execution from `PUBLIC` and `anon`; grant only to `authenticated` as needed.
- [ ] Validate `auth.uid()` and active app role internally.
- [ ] Validate milestone, units, tower, and floor against effective data.
- [ ] Enforce unique, non-empty unit list and batch cap.
- [ ] Lock progress headers in deterministic order.
- [ ] Complete all batch and unit-version changes atomically.
- [ ] Require a reopen reason.
- [ ] Return selected/changed/unchanged counts and per-unit results.
- [ ] Add tests for duplicate submission, mixed current states, invalid unit, role denial, concurrent active-version protection, and rollback on one invalid unit.

### Task 3.3: Implement catalog and mapping review RPCs

- [ ] Restrict both RPCs to admin/management.
- [ ] Append versions rather than updating active rows in place.
- [ ] Validate source payment-plan rows and active operational plan versions.
- [ ] Require review notes for rejection and remapping.
- [ ] Test that suggested mappings never become approved implicitly.

## Phase 4: Read Models And Data Contracts

### Task 4.1: Build Construction views

**Create:**

- `construction_progress_workspace`
- `construction_progress_history`
- `construction_progress_summary`

- [ ] Use `security_invoker = true`.
- [ ] Join current unit metadata from `effective_units`.
- [ ] Treat no progress row as `not_started`.
- [ ] Treat reopened as incomplete.
- [ ] Include actor display labels without exposing unrelated profile data.
- [ ] Expose raw and canonical payment milestone labels together where linked.
- [ ] Make aggregation denominators explicit and test tower/floor filters.

### Task 4.2: Build the trigger candidate view

**Create:** `construction_collection_trigger_candidates`

- [ ] Require current completed progress.
- [ ] Require active approved link.
- [ ] Require current milestone version to be collection-relevant.
- [ ] Require the source payment row to remain active/effective.
- [ ] Produce a stable trigger key and completion version reference.
- [ ] Include raw milestone and financial context without mutating financial sources.
- [ ] Test that suggested, rejected, reopened, superseded-plan, and non-collection milestones emit no candidate.

### Task 4.3: Verify grants and query plans

- [ ] Revoke then grant view access explicitly.
- [ ] Verify each role receives only intended rows/columns.
- [ ] Add indexes for any sequential scans found on policy/join predicates at expected data volume.
- [ ] Run database advisors and resolve actionable warnings.

## Phase 5: Frontend Workflow Models

### Task 5.1: Add Construction types and API hooks

**Create:**

- `apps/crm-web/src/features/construction/types.ts`
- `apps/crm-web/src/features/construction/api.ts`

- [ ] Type workspace, history, summary, mapping, and RPC result rows.
- [ ] Add query keys by milestone/tower/floor/status.
- [ ] Invalidate summary/workspace/history/trigger queries after a successful action.
- [ ] Keep payment amount fields nullable and role-aware.

### Task 5.2: Build tested selection model

**Create:**

- `apps/crm-web/src/features/construction/constructionWorkflowModel.ts`
- `apps/crm-web/src/features/construction/constructionWorkflowModel.test.ts`

- [ ] Test milestone -> tower -> floor -> units cascading resets.
- [ ] Test raw floor grouping and missing-floor bucket.
- [ ] Test select-all-visible without retaining hidden units.
- [ ] Test already-completed counts and action eligibility.
- [ ] Test confirmation payload generation and duplicate unit removal.
- [ ] Test completed/reopened/not-started filters.

### Task 5.3: Build formatting and aggregation helpers

- [ ] Add stable natural sorting for tower, floor, and unit labels without rewriting raw values.
- [ ] Add percentage calculation with zero-denominator handling.
- [ ] Test partial floors, missing floor, and mixed status results.

## Phase 6: Construction Page UI

### Task 6.1: Add route and navigation

**Modify:**

- `apps/crm-web/src/App.tsx`
- `apps/crm-web/src/features/layout/AppShell.tsx`

- [ ] Add `/construction`.
- [ ] Show navigation only for users passing `canViewConstruction`.
- [ ] Render a route-level denial state as defense in depth.

### Task 6.2: Build the page shell and summary

**Create:**

- `apps/crm-web/src/features/construction/ConstructionPage.tsx`
- focused presentational components under the same feature folder

- [ ] Add milestone/tower/floor filters and KPIs.
- [ ] Add loading, empty, error, and permission states.
- [ ] Keep layout usable at current desktop widths and narrow screens.

### Task 6.3: Build checklist and confirmation flow

- [ ] Add searchable unit checklist and status filter.
- [ ] Add select-all-visible, clear, and selected counts.
- [ ] Display payment-link and collection-eligibility badges.
- [ ] Add complete confirmation with changed/unchanged preview.
- [ ] Add reopen confirmation with mandatory reason.
- [ ] Disable repeat submission while the RPC is pending.
- [ ] Present server per-unit results after completion.

### Task 6.4: Build history and mapping review

- [ ] Add unit progress history drawer for all in-scope viewers.
- [ ] Show actor, effective time, recorded time, batch, note, and correction reason.
- [ ] Show raw payment milestone beside canonical milestone.
- [ ] Add admin/management-only suggested mapping review.
- [ ] Keep construction head mapping access read-only.

## Phase 7: Verification And V1 Handoff

### Task 7.1: Local verification

- [ ] Run Python migration tests.
- [ ] Run focused Construction Vitest suites.
- [ ] Run full frontend tests.
- [ ] Run TypeScript typecheck.
- [ ] Run production build.
- [ ] Inspect git diff to confirm no imported data, generated source evidence, or unrelated user changes were modified.

### Task 7.2: Database verification

- [ ] Apply first to the approved development/live Supabase target only after authorization.
- [ ] Test four in-scope roles and denied roles with real authenticated sessions or equivalent claims.
- [ ] Verify direct table writes fail and RPC writes succeed only for permitted roles.
- [ ] Verify completion, duplicate completion, reopen, history, and trigger candidate behavior.
- [ ] Verify all source payment-plan row counts and checksums/representative raw values remain unchanged.
- [ ] Run Supabase advisors after migration.

### Task 7.3: Visual and operational QA

- [ ] Test milestone -> tower -> floor -> selected units end to end.
- [ ] Test a mixed batch containing already-completed units.
- [ ] Test correction history.
- [ ] Test payment-linked and unmapped milestones.
- [ ] Test CRM staff read-only experience.
- [ ] Test admin/management mapping review.
- [ ] Capture a Construction v1 live checklist under `docs/qa/`.

### Task 7.4: Handoff

- [ ] Document seed milestones and mapping-review backlog.
- [ ] Record unresolved manual-review payment rows.
- [ ] Document the downstream view contracts.
- [ ] Mark Construction Page v1 complete only when tracker, audit, mapping safety, and RLS acceptance criteria pass.

## Post-V1 Roadmap

### V1.1: Downstream visibility

- [ ] Unit page: construction summary and history.
- [ ] Collection page: unacknowledged construction-trigger queue/filter.
- [ ] Ledger page: construction status beside the related raw payment-plan row.
- [ ] Management dashboard: tower/milestone progress and collection-linked completions.
- [ ] Add versioned acknowledgement/dismissal state for CRM staff.

### V2: Durable notification delivery

- [ ] Add outbox/delivery records keyed by trigger key.
- [ ] Define reopen/withdraw/re-completion behavior.
- [ ] Add idempotent in-app notification generation.
- [ ] Add retries, failure visibility, and admin replay controls.
- [ ] Consider realtime UI updates only after durable state exists.
- [ ] Treat external messaging as a separate approved project.

## Definition Of Done

Construction Page v1 is done only when:

- checklist completion and reopening work at unit and bulk floor scope
- every change has actor/time/batch/version history
- imported and operational payment-plan source rows remain untouched
- only approved mappings yield trigger candidates
- construction head/admin/management can update according to policy
- CRM staff can view but cannot update
- admin/management can review and correct everything through append-only versions
- local tests, typecheck, build, RLS checks, and live verification pass
- no notification or Collection/ledger mutation is hidden inside V1
