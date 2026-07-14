# Keltech CRM Continuation Roadmap Design

## Goal

Create a durable roadmap for the next Keltech CRM slices so Collection v1 becomes operationally complete, then move into Management Dashboard v1 without relying on chat memory.

## Approved Decisions

- Collection should stay focused on collection work: who to contact, why the unit is pending, what happened, what is next, and who owns the work.
- Collection-capable staff should not see censored names or collection-relevant contact fields.
- The Collection page should not become a full unit dossier. Add a clear **View Unit Details** action that opens the selected unit in the Unit page for full context.
- `admin` and `management` can view and edit all collection work.
- Accounts head users should be represented as `management` in v1.
- `crm_staff` can work the collection queue. Their default view should be "My Work", but filters should allow all queue work if their role permits it.
- `accounts` and `legal` users can be assigned collection work, but should not have a broad "View All" queue by default.
- `accounts` and `legal` assigned users can add notes/conversations and complete/cancel/edit follow-ups assigned to them. They cannot change primary collection owner/status/priority unless they are also `admin` or `management`.
- Assignees come from active `app_profiles` users, displayed by `display_name`, with email fallback, and stored by stable `user_id`.
- The Management Dashboard v1 is for `admin` and `management` only.

## Recommended Approach

Use a phased, persistent plan with a single `Current Slice` marker.

Why this approach:

- It keeps Collection hardening first, where the current operational risk is highest.
- It avoids a broad role-system rewrite while still fixing assigned-user visibility.
- It leaves a written continuation path so the next worker can open one file and continue from the first unchecked item.

Alternatives considered:

- Build Management Dashboard immediately. This would expose incomplete assignment and queue data, so it is not first.
- Add a new `accounts_head` role. This is unnecessary in v1 because accounts heads can be represented as `management`.
- Make Collection show all unit details inline. This would duplicate the Unit page and make the collection workspace too dense.

## Target User Experience

### Collection Worklist

The Collection page should open as a practical work queue:

- Admin/management default: team-wide queue.
- CRM staff default: assigned-to-me or owned-by-me work, with filters to switch to broader queue views where allowed.
- Accounts/legal default: assigned-to-me only.
- Filters: All, My Work, Unassigned, Hot, Overdue, Due Today, Next 7 Days, No Contact Yet, Promise Missed, Tower, Status, Funding, Priority, Owner, Assignee.

### Collection Unit Panel

The side panel should show collection-relevant details only:

- Unit ID, tower, customer name, city.
- Mobile/WhatsApp and email where present.
- Pending amount, received amount, payment-plan due, latest receipt, next follow-up, last contact.
- Current collection status, stage, priority, owner, promised amount/date, hot reason.
- Action buttons: Progress, Conversation, Follow-up, View Unit Details.
- Vertical timestamped timeline for every case update, conversation, follow-up update/completion/cancellation.

### Unit Page Handoff

The Unit page should accept a query parameter such as `/units?unit=K1-501` and select that unit after data loads. Collection can then navigate to this URL instead of duplicating all unit details.

## Data And Permission Design

### User Directory

Create a read view for active assignable users:

- Source: `public.app_profiles`.
- Roles included: `admin`, `management`, `crm_staff`, `accounts`, `legal`.
- Fields: `user_id`, `display_name`, `email`, `role`.
- Access: authenticated users with an active app role.
- Use in dropdowns for case owner and follow-up assignee.

### Collection Visibility

Collection visibility should be role-aware:

- `admin`, `management`: all collection rows and all history.
- `crm_staff`: collection queue rows, with default filter to my work.
- `accounts`, `legal`: only rows where they are the case owner or have an assigned follow-up.
- In all cases, raw imported tables stay unchanged.

### Collection Write Permissions

Main case progress:

- `admin`, `management`, `crm_staff` can update owner/status/stage/priority.
- `accounts`, `legal` cannot update main case progress unless they also have a management/admin role.

Conversations:

- `admin`, `management`, `crm_staff` can create conversation entries on collection cases.
- `accounts`, `legal` can create conversation/note entries only on cases visible to them through ownership or assigned follow-up.

Follow-ups:

- `admin`, `management` can create/edit/complete/cancel all follow-ups.
- `crm_staff` can create/edit/complete/cancel their own or assigned follow-ups.
- `accounts`, `legal` can edit/complete/cancel assigned follow-ups and add assigned-case notes.

### Collection Contact Fields

Collection page should expose only fields needed for collection work:

- customer name
- mobile/WhatsApp
- email
- city

It should not expose PAN, UID, full address, or other high-sensitivity fields in the Collection worklist/panel. Those remain in the Unit page according to the existing unit-detail permission model.

## Dashboard V1 Design

Audience:

- `admin`
- `management`

Primary sections:

- Total pending collection amount.
- Pending units count.
- Hot/urgent count.
- Overdue follow-ups.
- Promise due/missed counts.
- Receipts this month from Accounts ledger/receipt source.
- Tower-wise pending amount and unit count.
- Staff-wise workload: owned cases, assigned follow-ups, overdue follow-ups.
- Top hot/urgent clients with quick link to Collection and Unit detail.

Financial source rule:

- Received amounts continue to come from ledger/receipt data.
- Dashboard may summarize collection operational state, but it must not become the source of truth for received amounts.

## Advisor Cleanup Design

Security advisor warnings for intentional public `SECURITY DEFINER` RPCs are expected, but should be documented and periodically reviewed.

Performance cleanup should add covering indexes for collection foreign keys that are used in filters, joins, timeline history, or assignment checks. Avoid deleting "unused" indexes immediately because the app is young and usage stats are sparse.

## Continuation Rules

When continuing this roadmap:

- Open the master plan.
- Find `Current Slice`.
- Work the first unchecked step under that slice.
- Use TDD for behavioral code changes.
- Apply live Supabase migrations only after local tests pass.
- Update the master plan after each completed slice.
- Ask the user only for a genuine business decision, live migration risk, destructive operation, or blocker.
