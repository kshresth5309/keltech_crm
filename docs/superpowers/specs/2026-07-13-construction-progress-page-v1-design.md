# Construction Progress Page v1 Design

**Status:** Proposed for implementation

**Date:** 2026-07-13

**Scope:** Design only; no Construction Progress implementation is included in this document.

## Goal

Build a practical construction milestone tracker where `construction_head`, `admin`, and `management` can record milestone completion across a tower, floor, or selected units. CRM staff can view progress. Completed construction milestones can be connected safely to unit payment-plan rows so later Collection Page work can show when collection should begin.

The first release prioritizes a trustworthy checklist, correction history, and downstream data contracts. It does not send automated notifications or create collection work automatically.

## Existing System Context

- Imported unit, customer, payment-plan, demand, and receipt tables are source evidence and remain unchanged.
- Imported payment plans currently live in `public.payment_plan_milestones`.
- Manually created booking payment plans live in versioned operational tables.
- `public.effective_payment_plan_rows` exposes imported and active operational payment-plan rows together.
- `public.effective_units` provides the current operational unit, tower, and floor values.
- Collection and Dashboard already use separate operational records, guarded write functions, audited history, RLS, and role-gated views.
- The current role constraint allows `admin`, `management`, `accounts`, `crm_staff`, and `legal`; Construction v1 must add `construction_head` consistently in the database and TypeScript role model.
- The imported dataset contains about 3,452 payment-plan rows across about 325 unit ledgers. Wording and row structure vary, so raw text cannot be treated as a canonical construction checklist.

## Product Principles

1. **Imported evidence is immutable.** Construction work never updates imported or operational payment-plan lines.
2. **Operational progress is unit-level.** A tower or floor action is a convenient bulk submission, not a single ambiguous status row.
3. **Every correction is historical.** Completion, reopening, and correction create new versions; old versions are superseded, not overwritten or deleted.
4. **Payment connections must be explicit.** A text match can suggest a connection, but only an approved link can become collection-eligible.
5. **Collection triggers are derived, not financial postings.** Construction completion does not create a demand, receipt, ledger entry, or change an amount.
6. **V1 stays operationally small.** Checklist and progress review come first. Delivery queues, push/email messages, and automatic collection tasks are later phases.
7. **No PII is needed.** The Construction page uses unit identifiers, tower/floor, milestone state, and limited payment-plan context; it does not expose customer contact or identity data.

## V1 Scope

### Included

- A Construction navigation item and `/construction` route.
- Construction summary by milestone and tower.
- Cascading selection flow: milestone -> tower -> floor -> units.
- Unit checklist with select-all-visible and clear selected counts.
- Atomic bulk completion of selected units.
- Reopen/correct flow with a mandatory reason.
- Current status and full version history.
- A versioned canonical milestone catalog.
- Versioned, reviewable links from canonical milestones to effective payment-plan rows.
- A read-only derived collection-trigger candidate view.
- Role-aware read and write boundaries for `construction_head`, `admin`, `management`, and `crm_staff`.
- Downstream read contracts for later Unit, Collection, Ledger, and Dashboard integrations.

### Deferred

- Email, SMS, WhatsApp, browser push, or realtime toast delivery.
- Automatically creating or changing Collection cases, owners, follow-ups, priority, or status.
- Automatically generating a legal demand or posting to the ledger.
- Evidence uploads, photographs, engineer certificates, approvals, and multi-step sign-off.
- Date forecasts, dependencies between milestones, critical-path planning, contractor workflows, and delay analytics.
- Arbitrary project/template builders beyond a small admin/management milestone-and-mapping review surface.
- Background matching based only on fuzzy text.

## Users And Permissions

| Capability | construction_head | admin | management | crm_staff |
| --- | --- | --- | --- | --- |
| View Construction page and current progress | Yes | Yes | Yes | Yes, read-only |
| View unit-level construction history | Yes | Yes | Yes | Yes, read-only |
| Mark selected units complete | Yes | Yes | Yes | No |
| Reopen/correct completed progress | Yes, reason required | Yes | Yes | No |
| Create/edit/deactivate canonical milestones | No | Yes | Yes | No |
| Approve/reject payment-plan links | No | Yes | Yes | No |
| View collection-trigger candidates | Limited construction context | Yes | Yes | Yes |
| See customer PII | No new access | Existing rules | Existing rules | Existing rules |

`accounts` and `legal` receive no Construction page access in v1. A later Ledger integration may expose a narrow read-only construction status to Accounts without granting access to Construction operational tables.

Admin and management can review and correct all Construction records. Corrections still append a new version and never erase the original action.

## Primary User Flow

### Record progress

1. Choose a canonical milestone, for example **Internal Painting Done**.
2. Choose a tower, for example **K1**.
3. Choose a floor from the current `effective_units.floor_raw` values, for example **14**.
4. Review the units on that floor.
5. Select individual units or **Select all visible**.
6. Review a confirmation summary showing milestone, tower, floor, selected count, already-completed count, and any units with approved collection links.
7. Add an optional progress note and completion date/time. The server records the authenticated actor and server timestamp.
8. Confirm **Mark complete**.
9. The server writes one batch plus one new unit progress version per changed unit in a single transaction.

Already-completed units are not silently rewritten. The confirmation identifies them and the server treats them as unchanged unless the user is performing an explicit correction.

### Correct or reopen progress

1. Open a completed milestone/unit row or select completed units in correction mode.
2. Choose **Reopen / correct**.
3. Enter a required reason.
4. Confirm the affected units.
5. The server supersedes each current version and appends a new `reopened` version linked to a correction batch.

Deleting progress is not a user action. A mistaken completion is reopened with history.

### Review progress

- CRM staff can filter by milestone, tower, floor, unit, and status.
- A unit drawer shows current state, completion date, actor display name, note, batch reference, approved payment-plan connection count, and chronological history.
- Admin and management additionally see mapping review state and correction controls.

## Page Design

### Header and summary

- Title: **Construction Progress**.
- Role pill consistent with the current app shell.
- KPI cards: total tracked units, completed for selected milestone, remaining, completion percentage, and payment-linked completions.
- The percentage denominator must be explicit: eligible units in the current filters, not all project units unless no filters are active.

### Selection panel

The left/top workflow is deliberately sequential:

1. **Milestone** dropdown from active canonical milestone versions.
2. **Tower** dropdown from `effective_units`.
3. **Floor** dropdown limited to the chosen tower. Preserve and display the current raw floor label.
4. **Units** checklist limited to the chosen tower and floor.

Changing an upstream selection clears downstream selections. The UI must never retain hidden selected units after tower or floor changes.

### Unit checklist

Each row shows:

- checkbox
- unit ID
- current milestone status
- completed/reopened timestamp
- actor display name
- payment-plan link badge: `Approved`, `Suggested`, `No link`, or `Review`
- collection eligibility badge when applicable

Useful controls:

- search unit
- status filter: all, not started, completed, reopened
- select all visible
- clear selection
- selected count
- action button fixed near the selection count

### Progress table and history drawer

The main review table groups by milestone or tower and supports drill-down. A selected row opens a drawer with:

- unit/tower/floor
- canonical milestone label and code
- current progress status
- current completion metadata
- raw payment-plan milestone text beside canonical mapping when linked
- due percent/amount only for roles already allowed to see that financial context
- chronological versions and batch/correction notes

## Milestone Semantics

- Canonical milestones have stable codes and versioned labels/configuration.
- Example seed milestones may include floor slab, superstructure, internal painting, tile work, and possession readiness, but the final seed list must be confirmed from actual Keltech construction operations before migration.
- A milestone can be active/inactive and can be marked `collection_relevant`.
- Progress is always recorded per unit, even when the physical milestone is tower-wide or floor-wide. This supports partial completion, exceptions, and exact payment-plan linking.
- Absence of a progress record means `not_started`.
- Current explicit states are `completed` and `reopened`. `reopened` is treated as incomplete in summaries and collection eligibility.
- A completion date may be supplied for back-entry but cannot be unreasonably in the future. The server always keeps its own `created_at` audit time.

## Proposed Data Model

Names are proposed and can be adjusted during implementation, but the separation of responsibilities should remain.

### `construction_milestones`

Stable milestone identity.

- `id uuid primary key`
- `code text unique not null`
- `created_by`, `created_at`

### `construction_milestone_versions`

Versioned catalog configuration.

- `id`, `milestone_id`, `version_no`
- `label`, `description`, `display_order`
- `collection_relevant boolean`
- `version_status active|superseded`
- `change_note`
- `created_by`, `created_at`, `superseded_at`
- one active version per milestone

### `construction_progress_batches`

Immutable submission/correction envelope for a bulk user action.

- `id`
- `milestone_id` and the selected active `milestone_version_id`
- `action complete|reopen`
- `tower_snapshot`, `floor_raw_snapshot`
- `effective_at`, `note`, `reason`
- `submitted_by`, `created_at`
- `selected_count`, `changed_count`, `unchanged_count`

### `construction_progress_batch_units`

Immutable snapshot of every unit submitted in a batch.

- `batch_id`, `unit_id`
- `tower_snapshot`, `floor_raw_snapshot`
- `result changed|already_complete|already_reopened|rejected`
- `result_note`
- unique `(batch_id, unit_id)`

This table proves exactly which units the user selected even if unit metadata changes later.

### `construction_unit_progress`

Stable unit/milestone identity.

- `id`
- `milestone_id`
- `unit_id`
- `created_by`, `created_at`
- unique `(milestone_id, unit_id)`

### `construction_unit_progress_versions`

Append-only operational history.

- `id`, `progress_id`, `version_no`
- `batch_id`
- `milestone_version_id`
- `progress_status completed|reopened`
- `effective_at`, `progress_note`, `correction_reason`
- `version_status active|superseded`
- `created_by`, `created_at`, `superseded_at`
- one active version per progress header

### `construction_payment_plan_links`

Stable identity joining one effective payment-plan source row to one canonical milestone.

- `id`
- `unit_id`
- `payment_plan_source_kind imported_excel|operational_booking`
- `payment_plan_row_id`
- `milestone_id`
- unique source-row/milestone identity

No foreign key should point only at the union view. The guarded write function must validate the referenced row against its actual imported or operational source table.

### `construction_payment_plan_link_versions`

Reviewable mapping decision history.

- `id`, `link_id`, `version_no`
- `review_status suggested|approved|rejected`
- `match_method exact_rule|normalized_rule|manual`
- `confidence exact|inferred|manual_review|unparsed`
- `review_note`
- `created_by`, `created_at`, `superseded_at`, `version_status`
- one active version per link

Suggested links do not trigger collection. Only an active `approved` link does.

### Existing audit log

All new operational tables also feed `crm_change_log` through the existing audit trigger pattern. The version tables remain the user-facing history; `crm_change_log` is the lower-level audit record.

## Read Models

All public views use `security_invoker = true`, explicit grants, and underlying RLS.

### `construction_progress_workspace`

One row per active milestone and effective unit, with current progress, tower/floor, latest actor, payment-link status, and collection eligibility. This is the primary Construction page query.

### `construction_progress_history`

All versions for a selected milestone/unit, including batch metadata and actor display fields.

### `construction_progress_summary`

Aggregates by milestone/tower/floor with eligible, complete, reopened, remaining, and percent complete counts. It must emit only rows allowed for the current app role.

### `construction_collection_trigger_candidates`

One row per approved payment-plan link whose canonical milestone is collection-relevant and whose current unit progress is completed.

Expected fields:

- stable `trigger_key`
- `unit_id`, tower, floor
- `milestone_id`, code, label
- payment-plan source kind and row ID
- raw payment-plan milestone text
- due percent and amount
- construction completion version ID and effective timestamp
- `became_eligible_at`
- later delivery state, when notification delivery is implemented

This view is evidence that collection *may* begin. It is not proof that a demand was issued, is not a receivable posting, and does not change the Collection case automatically.

### Downstream contracts

Later pages consume narrow views rather than joining raw tables independently:

- **Unit:** current milestones plus unit history.
- **Collection:** new trigger candidates, raw/canonical milestone, due context, and acknowledged/dismissed state after delivery work exists.
- **Ledger:** read-only construction status adjacent to raw payment-plan rows; raw payment rows remain visible.
- **Dashboard:** completion percentage and payment-linked completion counts by tower/milestone.

## Payment-Plan Mapping Rules

1. Start from `effective_payment_plan_rows`, never by rewriting its source rows.
2. Preserve `milestone_raw`, `raw_values`, source file/sheet/row, and source kind.
3. Reuse the existing normalizer only to create suggestions. The client-side normalizer is not an authorization or trigger engine.
4. Treat variations and spelling-tolerant matches as suggestions unless an admin/management mapping rule has been approved.
5. A link is unit-specific in V1. Bulk review may group identical raw labels and tower/template context, but the resulting approved rows remain traceable to individual source lines.
6. If an operational payment-plan version is superseded, its link remains historical and stops appearing in the active trigger candidate view. The new active plan lines require new suggestions/approval.
7. One construction completion can satisfy multiple approved payment-plan rows for a unit; each row remains a separate trigger candidate with its own amount/percent.
8. A payment-plan row must not link to multiple active canonical milestones unless admin/management explicitly resolves the ambiguity.

## Guarded Write Operations

Browser clients do not write version rows directly. Proposed RPCs:

- `record_construction_progress(request jsonb)` for complete/reopen batches.
- `save_construction_milestone(request jsonb)` for admin/management catalog versions.
- `review_construction_payment_link(request jsonb)` for mapping decisions.

`record_construction_progress` must:

- require `construction_head`, `admin`, or `management`
- use `auth.uid()` as actor; never trust an actor ID supplied by the client
- validate milestone, tower/floor selection, and every unit against `effective_units`
- reject an empty or duplicate unit list
- cap batch size at a documented safe limit
- lock affected progress headers in a deterministic order
- supersede current versions and insert new versions atomically
- require a reason for reopen/correction
- return changed/unchanged counts and per-unit results
- avoid modifying payment plans, demand rows, receipt rows, collection rows, or imported evidence

If `SECURITY DEFINER` is necessary for an atomic multi-table RPC, it belongs in `crm_private`, has a fixed `search_path`, validates `auth.uid()` and app role internally, revokes execute from `PUBLIC`/`anon`, and grants only to `authenticated`.

## RLS Design

- Add `construction_head` to the `app_profiles.role` check constraint and TypeScript `AppRole` union.
- Authorization continues to come from active `app_profiles`, not user-editable JWT metadata.
- Enable RLS on every new public table.
- `SELECT` on progress/catalog tables: active `construction_head`, `admin`, `management`, and `crm_staff` where required by the read contract.
- Direct `INSERT`, `UPDATE`, and `DELETE`: revoked from browser roles for versioned operational tables.
- Writes: guarded RPCs with explicit internal role checks.
- Catalog/mapping changes: `admin` and `management` only.
- Progress changes: `construction_head`, `admin`, and `management` only.
- CRM staff: read-only current progress/history and collection-trigger candidates.
- Views: `security_invoker = true`; revoke all, then grant only required `SELECT`.
- Index foreign keys and role/policy filter columns, especially `unit_id`, `milestone_id`, active-version predicates, batch ID, source row ID, and actor ID.

## Collection Trigger Lifecycle

### V1: derive only

- Completion plus an approved payment link produces a row in `construction_collection_trigger_candidates`.
- Construction users can see that the action is payment-linked.
- No collection case or notification record is created automatically.

### V1.1: surface in existing pages

- Add a Collection Page filter/card for unacknowledged construction triggers.
- Add current progress to Unit, Ledger, and Dashboard read surfaces.
- Introduce an acknowledgement/dismissal model with actor, timestamp, reason, and history.

### V2: durable delivery

- Add a delivery/outbox table keyed by stable trigger key.
- Create exactly one active notification per eligible completion/payment row.
- Handle reopen by withdrawing or invalidating an unprocessed trigger, never deleting history.
- Handle re-completion as a new eligibility event without duplicating the old delivery.
- Add in-app notification delivery first. External channels require a separate approval and failure/retry design.

## Edge Cases

- **Missing floor:** keep the unit in a `Floor not set` group; do not guess.
- **Raw floor spelling/order:** display raw/current label and sort using a UI helper; do not rewrite source data.
- **Unit moves between floor labels:** batch snapshots preserve old selection context; current views use `effective_units`.
- **Partially completed floor:** completion percentage is unit count based and the floor remains partial.
- **Duplicate submit:** server returns unchanged results for already-completed units.
- **Concurrent submit:** lock and unique active-version constraints prevent two current states.
- **Reopen after collection staff has acted:** later delivery logic must preserve both histories and show that eligibility was withdrawn; it must not delete collection notes or financial records.
- **Unmapped payment plan:** progress is still valid, but no collection trigger candidate is produced.
- **Suggested-only mapping:** display review state; do not trigger.
- **Operational plan replaced:** historical links remain auditable, while active candidate views follow only the active plan version.
- **Unsold/cancelled/legal units:** physical progress can still be tracked. Collection eligibility additionally requires an approved active payment-plan link; later collection policy can add booking/status gates.
- **Future date:** reject or require admin override under an explicit rule; never silently accept a clearly invalid completion date.

## Acceptance Criteria

- A construction head can select milestone -> tower -> floor -> units and atomically mark selected units complete.
- A correction creates a new `reopened` version with a mandatory reason; the completion remains visible in history.
- Bulk selection is stored as a batch and as unit-level current/versioned records.
- Imported and operational payment-plan rows are unchanged.
- Only approved payment links create derived collection-trigger candidates.
- CRM staff can read progress and eligible trigger context but cannot change construction progress.
- Admin/management can review and correct all progress and mapping decisions.
- Direct browser writes to version tables are denied.
- Role tests prove `construction_head`, `admin`, `management`, and `crm_staff` boundaries.
- Unit, Collection, Ledger, and Dashboard have stable read contracts for later integration.
- No automated notification, demand, receipt, or Collection case mutation occurs in V1.

## Open Business Inputs Before Implementation

These inputs should be resolved during the first implementation task by profiling source rows and confirming operations; they do not block this design:

1. Final canonical seed milestone list and display order.
2. Whether back-dated completion is unrestricted for construction head or limited to admin/management beyond a threshold.
3. Maximum bulk selection size; the proposed default is one floor at a time with a server cap.
4. Which unit status buckets should appear by default in the checklist. The safe default is all physical units, with status filters.
5. Which approved canonical milestones are collection-relevant. Default to false until management approves each one.

## Security References

- Supabase Row Level Security guidance: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase role-based access guidance: https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac
- Supabase Postgres trigger guidance: https://supabase.com/docs/guides/database/postgres/triggers
