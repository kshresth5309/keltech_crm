# Collection Page v1 Design

## Purpose

Create a CRM-staff collection management workspace where staff can see units with pending collection, understand the customer and ledger context, record collection conversations, schedule follow-ups, mark collection progress, identify hot or urgent clients, and keep the workflow connected to ledger/payment-plan status.

V1 must stay operational. It should create collection records beside the imported ledger evidence, not rewrite imported Excel data and not become the financial source for received amounts.

## Current Foundation

The project already has the right separation of responsibilities:

- Imported Excel tables remain immutable source evidence.
- `effective_units`, `effective_payment_plan_rows`, and `effective_receipt_rows` merge imported data with operational overlays.
- The Ledger page reads financial status from read-only ledger views.
- Operational booking/payment-plan and operational receipt workflows use separate tables, audited RPC writes, `workflow_status`, history views, and RLS.
- `crm_change_log` records operational table changes.
- PII is role-aware: `admin`, `management`, and `accounts` can read privileged customer details; other active staff read customer redactions.

Collection Page v1 should reuse this pattern. It should not create a second source of truth for money received.

## Recommended V1 Shape

Build a dedicated `/collections` workspace with a unit-centered queue and a selected-unit detail panel.

The first screen should be useful to CRM staff immediately:

- A worklist of units that have pending collection or active collection work.
- Hot/urgent cues based on explicit priority and overdue follow-ups.
- Ledger context beside collection state: demand, receipts, pending amount, latest receipt, payment-plan total, and source status.
- A conversation timeline per selected unit.
- Follow-up scheduling and completion.
- A progress update form for status, stage, priority, owner, and notes.

The page should feel like an internal operations tool: dense, scannable, and action-oriented.

## V1 Scope

In scope:

- Add a real `/collections` route and sidebar item.
- Add collection worklist view backed by Supabase read views.
- Show units where:
  - ledger-derived pending amount is positive, or
  - an active collection case exists, or
  - an active/overdue follow-up exists.
- Show summary cards:
  - Pending units.
  - Total pending amount.
  - Hot/urgent cases.
  - Overdue follow-ups.
  - Follow-ups due today.
- Add filters:
  - Search by unit, customer display label, tower, funding, status, collection notes, priority, follow-up note, or source.
  - Tower.
  - Unit status.
  - Funding.
  - Collection status.
  - Priority.
  - Follow-up band: all, overdue, today, next 7 days, no active follow-up.
  - Pending band: all, positive pending, zero/cleared, collection active only.
- Add collection worklist table:
  - Unit.
  - Tower.
  - Customer display label.
  - Unit status.
  - Funding.
  - Ledger pending amount.
  - Demand total.
  - Receipt total.
  - Latest receipt date.
  - Collection status.
  - Stage.
  - Priority.
  - Owner.
  - Last contacted.
  - Next follow-up.
  - Hot/urgent indicator.
- Add selected-unit panel:
  - Unit/customer summary.
  - Ledger mini-summary.
  - Payment-plan summary.
  - Current collection state.
  - Buttons to record conversation, schedule follow-up, and update progress.
  - Unified vertical timestamped history timeline for every collection update, conversation, follow-up creation, follow-up edit, completion, and cancellation.
  - Follow-up list for active work.
  - Link to Ledger detail for the same unit.
- Add operational collection records with audit/version history.
- Let `crm_staff` create/update collection conversations, follow-ups, and progress.
- Let `admin` and `management` view/edit everything.
- Let `accounts` view collection context but keep receipt/ledger edits inside existing Accounts receipt workflows.
- Keep all writes behind audited RPC functions.

Out of scope:

- Mutating imported `units`, `customers`, `bookings`, `payment_plan_milestones`, `demand_lines`, or `receipt_lines`.
- Treating collection promises as received money.
- Receipt entry inside the Collection page.
- Automatic construction milestone notification generation.
- Legal escalation workflow.
- Bulk assignment.
- Exports.
- SLA dashboards.
- SMS/WhatsApp/email integration.
- A full user assignment admin screen.

## Data Ownership

Financial source of truth:

- Received amounts come from `effective_receipt_rows` and ledger views.
- Pending collection amount is computed from ledger data.
- Collection promises are operational commitments only. They do not reduce pending amount until Accounts records a receipt.

Imported source data:

- Imported tables remain unchanged.
- Collection records can reference imported/effective ledger state but never overwrite it.
- Every operational record keeps `created_by`, `updated_by`, timestamps, source kind, and audit history.

Collection source of truth:

- Collection conversations, follow-ups, progress, priority, hot/urgent status, and owner are operational records in new collection tables.
- Current state is read through active-version views.
- Version/history views expose superseded/cancelled/completed records for audit.

## Ledger Connection

Collection pending amount should be ledger-derived:

```sql
case
    when coalesce(demand_total, 0) > 0
      and coalesce(receipt_credit_total, 0) <= coalesce(demand_total, 0)
        then greatest(coalesce(demand_total, 0) - coalesce(receipt_credit_total, 0), 0)
    else greatest(coalesce(balance_amount, 0), 0)
end
```

Rationale:

- `ledger_unit_summaries.balance_amount` is useful source context and remains the fallback when demand/receipt totals are missing or internally overpaid/mismatched.
- `ledger_unit_summaries.receipt_credit_total` now reads from `effective_receipt_rows`, so it includes Accounts operational receipt rows.
- Demand minus receipts is the safer v1 operational pending amount when demand/receipt rows form a usable ledger signal.
- If demand/receipt rows are absent or internally mismatched, fall back to the imported/effective unit balance so balance-positive units remain visible for collection follow-up.

Collection views should also expose:

- `ledger_balance_amount`.
- `demand_total`.
- `receipt_credit_total`.
- `latest_receipt_date`.
- `payment_plan_due_total`.
- `payment_plan_row_count`.
- `open_issue_count`.

## Proposed Data Model

Create a new migration after `008_operational_receipts.sql`, likely:

- `migrations/009_collection_workspace.sql`

### `public.collection_cases`

Stable one-per-unit collection case header.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `unit_id text not null references public.units(unit_id) on delete cascade`
- `created_by uuid not null default auth.uid() references auth.users(id)`
- `updated_by uuid not null default auth.uid() references auth.users(id)`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `unique (unit_id)`

### `public.collection_case_versions`

Versioned current collection state. Updating progress supersedes the active row and inserts a new active version.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `case_id uuid not null references public.collection_cases(id) on delete cascade`
- `unit_id text not null references public.units(unit_id) on delete cascade`
- `version_no integer not null`
- `version_status text not null default 'active' check (version_status in ('active', 'superseded'))`
- `supersedes_version_id uuid references public.collection_case_versions(id)`
- `collection_status text not null default 'open' check (collection_status in ('open', 'in_progress', 'promise_to_pay', 'dispute', 'on_hold', 'escalated', 'resolved', 'closed'))`
- `collection_stage text not null default 'not_started' check (collection_stage in ('not_started', 'contacted', 'promise_received', 'partial_payment', 'payment_received', 'disputed', 'escalated', 'on_hold', 'closed'))`
- `priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent'))`
- `owner_user_id uuid references auth.users(id)`
- `promised_amount numeric(14, 2)`
- `promised_date date`
- `hot_reason text`
- `progress_note text`
- `source_kind text not null default 'manual_collection' check (source_kind in ('manual_collection', 'ledger_balance', 'construction_milestone'))`
- `source_ref_table text`
- `source_ref_id text`
- `raw_values jsonb not null default '{}'::jsonb`
- `created_by uuid not null default auth.uid() references auth.users(id)`
- `updated_by uuid not null default auth.uid() references auth.users(id)`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `superseded_at timestamptz`
- `unique (case_id, version_no)`

Indexes:

- Unique active version per case.
- `unit_id`.
- `priority`.
- `owner_user_id`.

### `public.collection_interaction_entries`

Versioned collection conversation/contact records. Editing a conversation supersedes the active row and inserts a replacement.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `case_id uuid not null references public.collection_cases(id) on delete cascade`
- `unit_id text not null references public.units(unit_id) on delete cascade`
- `workflow_status text not null default 'active' check (workflow_status in ('active', 'superseded', 'cancelled'))`
- `supersedes_interaction_id uuid references public.collection_interaction_entries(id)`
- `contacted_at timestamptz not null`
- `channel text not null check (channel in ('phone', 'whatsapp', 'email', 'sms', 'office_visit', 'site_visit', 'other'))`
- `direction text not null default 'outbound' check (direction in ('outbound', 'inbound'))`
- `contacted_party_raw text`
- `outcome text not null check (outcome in ('connected', 'no_answer', 'switched_off', 'callback_requested', 'promise_to_pay', 'dispute', 'paid_claimed', 'wrong_number', 'other'))`
- `conversation_note text not null`
- `promised_amount numeric(14, 2)`
- `promised_date date`
- `follow_up_required boolean not null default false`
- `suggested_follow_up_at timestamptz`
- `source_kind text not null default 'manual_collection' check (source_kind in ('manual_collection', 'construction_milestone'))`
- `raw_values jsonb not null default '{}'::jsonb`
- `created_by uuid not null default auth.uid() references auth.users(id)`
- `updated_by uuid not null default auth.uid() references auth.users(id)`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `cancelled_at timestamptz`
- `cancelled_by uuid references auth.users(id)`
- `cancellation_note text`

Indexes:

- `unit_id`.
- `case_id`.
- `contacted_at desc`.
- `workflow_status`.

### `public.collection_follow_up_entries`

Versioned follow-up task records.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `case_id uuid not null references public.collection_cases(id) on delete cascade`
- `unit_id text not null references public.units(unit_id) on delete cascade`
- `workflow_status text not null default 'active' check (workflow_status in ('active', 'completed', 'cancelled', 'superseded'))`
- `supersedes_follow_up_id uuid references public.collection_follow_up_entries(id)`
- `due_at timestamptz not null`
- `follow_up_type text not null default 'call' check (follow_up_type in ('call', 'whatsapp', 'email', 'visit', 'internal_review', 'other'))`
- `assigned_to uuid references auth.users(id)`
- `priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent'))`
- `reason_note text`
- `completion_note text`
- `completed_at timestamptz`
- `completed_by uuid references auth.users(id)`
- `source_kind text not null default 'manual_collection' check (source_kind in ('manual_collection', 'construction_milestone'))`
- `source_ref_table text`
- `source_ref_id text`
- `raw_values jsonb not null default '{}'::jsonb`
- `created_by uuid not null default auth.uid() references auth.users(id)`
- `updated_by uuid not null default auth.uid() references auth.users(id)`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `cancelled_at timestamptz`
- `cancelled_by uuid references auth.users(id)`
- `cancellation_note text`

Indexes:

- `unit_id`.
- `case_id`.
- `assigned_to`.
- `due_at`.
- `workflow_status`.
- `priority`.

## RPC Write Surface

Direct browser writes should not be granted. Use `SECURITY DEFINER` RPC functions with explicit role checks and fixed `search_path`, matching existing booking/receipt patterns.

Recommended RPCs:

- `public.save_collection_case_update(request jsonb) returns uuid`
  - Allows `admin`, `management`, and `crm_staff`.
  - Creates the case if it does not exist.
  - Supersedes the active case version.
  - Inserts a new active case version.
  - Admin/management can set any owner.
  - CRM staff can set owner to self or leave owner unchanged.

- `public.create_collection_interaction(request jsonb) returns uuid`
  - Allows `admin`, `management`, and `crm_staff`.
  - Creates the case if missing.
  - Inserts an active interaction entry.
  - Optionally creates an active follow-up when `follow_up_required = true` and `suggested_follow_up_at` is supplied.
  - Optionally refreshes case version with promise fields from the conversation.

- `public.update_collection_interaction(request jsonb) returns uuid`
  - Allows admin/management for all rows.
  - Allows CRM staff for their own active rows.
  - Supersedes the target active interaction and inserts a replacement.

- `public.cancel_collection_interaction(request jsonb) returns uuid`
  - Allows admin/management for all rows.
  - Allows CRM staff for their own active rows.
  - Requires `cancellation_note`.

- `public.create_collection_follow_up(request jsonb) returns uuid`
  - Allows `admin`, `management`, and `crm_staff`.
  - Creates the case if missing.
  - Inserts an active follow-up.

- `public.update_collection_follow_up(request jsonb) returns uuid`
  - Allows admin/management for all rows.
  - Allows CRM staff for their own or assigned active rows.
  - Supersedes the target active follow-up and inserts a replacement.

- `public.complete_collection_follow_up(request jsonb) returns uuid`
  - Allows admin/management for all rows.
  - Allows CRM staff for their own or assigned active rows.
  - Requires `completion_note`.

- `public.cancel_collection_follow_up(request jsonb) returns uuid`
  - Allows admin/management for all rows.
  - Allows CRM staff for their own or assigned active rows.
  - Requires `cancellation_note`.

## Read Views

### `public.collection_worklist`

Read surface for the main page.

Source:

- `public.ledger_unit_summaries`
- `public.collection_cases`
- active `public.collection_case_versions`
- active `public.collection_interaction_entries`
- active `public.collection_follow_up_entries`
- `public.customer_redactions`

Important fields:

- Unit/ledger fields from `ledger_unit_summaries`.
- `customer_name_masked` from `customer_redactions.name_masked`.
- `customer_display_name` from a collection-specific role-gated helper that returns full customer name only for `admin`, `management`, `crm_staff`, and `accounts`; fallback to masked name.
- `customer_city`.
- `ledger_balance_amount`.
- `financial_pending_amount`.
- `collection_case_id`.
- `collection_version_id`.
- `collection_status`.
- `collection_stage`.
- `priority`.
- `owner_user_id`.
- `promised_amount`.
- `promised_date`.
- `hot_reason`.
- `last_contacted_at`.
- `latest_interaction_outcome`.
- `interaction_count`.
- `next_follow_up_at`.
- `active_follow_up_count`.
- `overdue_follow_up_count`.
- `today_follow_up_count`.
- `is_pending_collection`.
- `is_hot`.

`is_hot` should be explicit and explainable:

```sql
priority in ('high', 'urgent')
or overdue_follow_up_count > 0
or (promised_date is not null and promised_date < current_date and financial_pending_amount > 0)
```

### `public.collection_case_history`

All case versions for selected-unit history.

### `public.collection_interaction_history`

All conversation records, including superseded and cancelled entries.

### `public.collection_follow_up_history`

All follow-up records, including active, completed, superseded, and cancelled entries.

### `public.collection_timeline_history`

Unified selected-unit history for the vertical timeline UI. This view should union case versions, interaction entries, and follow-up entries into one chronological stream.

Important fields:

- `id`
- `unit_id`
- `case_id`
- `event_kind` with values `case_update`, `conversation`, and `follow_up`
- `event_status`
- `event_at`
- `created_at`
- `updated_at`
- `actor_user_id`
- `title`
- `body`
- `metadata`
- `source_kind`

Ordering:

- Newest first in the selected-unit panel.
- Ties should sort by `created_at desc`.

Every operational mutation must become visible here with the timestamp of the actual update. Superseded and cancelled rows remain visible so staff and management can reconstruct what changed.

## Permissions

Database roles:

- `admin`
  - View all collection rows.
  - Create/update/cancel all collection progress, conversations, and follow-ups.
  - Assign owners.
  - View audit/history.

- `management`
  - Same as admin for collection records.
  - Does not manage user roles unless existing app policy allows it.

- `crm_staff`
  - View collection worklist and history.
  - Create progress updates, conversation entries, and follow-ups.
  - Edit/cancel their own active conversations.
  - Edit/complete/cancel follow-ups they created or that are assigned to them.
  - Cannot mutate receipts, demands, payment-plan rows, or imported data.
  - PII remains governed by existing customer views. V1 should show redacted customer data unless a separate PII decision expands CRM-staff access.

- `accounts`
  - View collection worklist and ledger context.
  - Continue using receipt workflows as the source for received money.
  - No collection write permission in v1 unless product policy changes.

- `legal`
  - Not a v1 Collection role.
  - Hide the route in the frontend and block collection operational table/view access in RLS.

RLS policy basis:

- Use `to authenticated`.
- Use `crm_private.has_app_role(array[...])`, not `auth.role()`.
- Enable RLS on all new tables in `public`.
- Revoke all from `public`, `anon`, and `authenticated`, then grant only required select/execute access.
- Do not expose `service_role`.

## Audit And History

Every new collection table should use:

- `crm_private.set_updated_at()` before update.
- `crm_private.log_app_change()` after insert/update/delete.
- History-preserving workflow fields:
  - Case versions: `active` and `superseded`.
  - Interactions: `active`, `superseded`, `cancelled`.
  - Follow-ups: `active`, `completed`, `cancelled`, `superseded`.

The UI should surface history for admin/management and show enough history to CRM staff to understand current work. The full `crm_change_log` remains admin/management-only.

## UX Details

Main page:

- Reuse `AppShell`.
- Header search and summary strip should match Ledger density.
- Default queue should be "Action Queue": pending collection with active, overdue, or hot work first.
- Sort default:
  - Overdue follow-up first.
  - Urgent/high priority next.
  - Larger pending amount next.
  - Oldest last contact next.

Selected unit panel:

- Show ledger summary before collection history so staff know the financial context.
- Show a "Ledger source" link, not financial edit controls.
- Show current progress state with priority and stage.
- Show a unified vertical timeline newest first.
- Timeline entries must show a timestamp, event type, status, actor when available, title, and details.
- Include collection progress updates, conversations, follow-up scheduling, follow-up edits, completion, and cancellation in the same timeline.
- Show active follow-ups first, then completed/cancelled history.

Forms:

- Conversation form:
  - Contacted at.
  - Channel.
  - Direction.
  - Contacted party.
  - Outcome.
  - Notes.
  - Promised amount/date.
  - Follow-up required.
  - Suggested follow-up time.

- Follow-up form:
  - Due date/time.
  - Type.
  - Assigned to.
  - Priority.
  - Reason note.

- Progress form:
  - Status.
  - Stage.
  - Priority.
  - Owner.
  - Promise amount/date.
  - Hot reason.
  - Progress note.

Empty states:

- No collection case yet: "No collection activity recorded for this unit."
- No conversations: "No conversations recorded yet."
- No follow-ups: "No active follow-ups."
- No ledger pending: "Ledger shows no pending amount; keep the case open only if follow-up is still required."

## Construction Milestone Integration Points

Do not implement construction milestone notifications in v1.

V1 should leave stable hooks:

- `source_kind = 'construction_milestone'` allowed on case versions and follow-ups.
- `source_ref_table` and `source_ref_id` nullable fields on case versions and follow-ups.
- `collection_worklist` exposes payment-plan summary fields already available from Ledger.
- A future milestone notifier can insert a collection follow-up or case version with:
  - `source_kind = 'construction_milestone'`
  - `source_ref_table = 'construction_milestone_notifications'`
  - `source_ref_id = <notification id>`

Future module, not v1:

- `construction_milestone_notifications`
- milestone-to-payment-plan mapping
- automatic collection tasks
- customer notification delivery logs

## Testing And Verification

Automated checks:

- Migration SQL tests confirm:
  - New tables exist.
  - RLS is enabled.
  - Grants are explicit and read-only where expected.
  - RPC execute grants are explicit.
  - Views use `security_invoker = true`.
  - `service_role` does not appear.
  - Imported tables are not mutated.
- Frontend model tests confirm:
  - Collection draft validation.
  - Payload construction.
  - Supersede/update/cancel payloads.
  - Follow-up completion validation.
- Filtering tests confirm:
  - Pending amount bands.
  - Hot/urgent detection.
  - Overdue/today/next-7/no-follow-up filters.
  - Search over unit, customer display, notes, priority, and ledger fields.

Manual checks:

- Admin opens `/collections` and sees all collection rows.
- CRM staff opens `/collections`, creates a conversation, schedules a follow-up, completes it, and updates progress.
- CRM staff cannot update another staff member's interaction unless allowed by ownership/assignment rule.
- Admin/management can edit all collection records.
- Accounts can view collection context and financial ledger status but cannot create collection notes in v1.
- Legal cannot access the collection workspace.
- Adding a receipt through Accounts updates ledger totals and collection pending amount after query invalidation.
- No imported tables are changed.
- No service-role key exists in frontend code.

## Future Work

- Construction milestone notification generator.
- Collection assignment/bulk owner management.
- Legal escalation from collection dispute.
- Collection dashboard/reporting.
- Communication-channel integrations.
- SLA rules and reminders.
- Export/download.
- More granular CRM team permissions.
