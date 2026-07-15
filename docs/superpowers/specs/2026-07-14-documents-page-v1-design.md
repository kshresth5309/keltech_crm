# Documents Page v1 Design

**Status:** Implemented and migrated live on 2026-07-15; role-specific manual QA remains.

**Date:** 2026-07-14

**Scope:** Design only. No Documents implementation is included in this document.

## Goal

Create a per-unit document register that stores Google Drive links instead of uploaded files. CRM staff, Accounts, and Legal can attach, view, and maintain every document category. Admin and management can manage every record and approve deletion requests. Construction Head can read possession-related documents.

V1 should be quick to use: staff enter only a title, category, Drive URL, status, and optional note. The system records the unit, actors, timestamps, and version history automatically.

## Existing System Context

- `public.effective_units` is the current unit source for operational pages.
- Imported unit, booking, ledger, customer, and source-trace data is evidence and remains unchanged.
- Operational modules use separate audited/versioned tables, guarded RPC writes, RLS, and security-invoker read views.
- Current roles are `admin`, `management`, `accounts`, `crm_staff`, `legal`, and `construction_head`.
- The sidebar already contains a placeholder Documents link pointing to the Unit page. V1 replaces it with a dedicated `/documents` route.
- Unit Detail already combines several operational read models and is the correct place for unit-specific document visibility.

## Product Principles

1. **Links, not files.** The CRM stores URLs and metadata only. No file binary, base64 content, storage bucket, or upload endpoint is added.
2. **Every document belongs to one unit.** Project-wide policies and general company files are outside V1.
3. **Small data-entry burden.** Added by, updated by, and timestamps come from authentication and the server, not from form fields.
4. **Corrections preserve history.** Updates append a version and supersede the prior version. Users do not overwrite or delete history.
5. **Imported evidence stays immutable.** Document links are new operational records and are never written into imported raw fields.
6. **Drive permissions remain authoritative.** Seeing a link in the CRM does not bypass Google Drive access controls.
7. **Documents are not Legal cases.** V1 tracks document links only. Legal status, notices, hearings, advocates, and legal follow-ups belong to a later Legal Page.

## V1 Scope

### Included

- Dedicated `/documents` page.
- Documents section in Unit Detail.
- Add a Google Drive link for a unit.
- View/open, edit, categorize, and archive a document link.
- Current document status and optional notes.
- Added by/at and last updated by/at.
- Full append-only version history for CRM staff, admin, and management.
- Full add/view/update access across every category for CRM staff, Accounts, and Legal.
- Category-based read-only access for Construction Head.
- Admin/management deletion approval with no hard deletion of audit history.
- Search and filters by tower, unit, category, and status.
- RLS, guarded writes, audit triggers, and role tests.

### Deferred

- File uploads or Supabase Storage.
- Google Drive API integration, OAuth, link-health checks, thumbnails, previews, or automatic permission management.
- OCR, document text search, expiry reminders, approval/signature workflows, templates, or required-document checklists.
- Bulk import, bulk editing, cross-unit document copying, and project-wide documents.
- Legal cases, notices, legal progress, or legal task management.
- Construction document editing; Construction Head is read-only in v1.

## Categories And Statuses

Use stable lowercase codes with friendly labels:

| Code | Label |
| --- | --- |
| `bba` | BBA |
| `allotment` | Allotment |
| `kyc` | KYC |
| `demand_letter` | Demand Letter |
| `receipt` | Receipt |
| `registry` | Registry |
| `loan` | Loan |
| `possession` | Possession |
| `legal` | Legal / Court Document |
| `misc` | Miscellaneous |

V1 statuses stay deliberately small:

- `active`: the current link is usable; default on add.
- `needs_update`: the link or document needs attention.
- `archived`: retained for history but no longer current operational material.

The URL is required for every record. V1 tracks attached links, not missing-document requirements. A future checklist can represent documents that have not yet been received.

## Roles And Permissions

| Capability | admin | management | crm_staff | accounts | legal | construction_head |
| --- | --- | --- | --- | --- | --- | --- |
| Open Documents page | Yes | Yes | Yes | Yes | Yes | Yes |
| View all current categories | Yes | Yes | Yes | Yes | Yes | No |
| Add or update links | Yes | Yes | Yes | Yes | Yes | No |
| Request deletion | Yes | Yes | Yes | Yes | Yes | No |
| Approve/reject deletion | Yes | Yes | No | No | No | No |
| View full version history | Yes | Yes | Yes | Yes | Yes | No |
| View relevant current links | All | All | All | All | All | Possession |

CRM staff, Accounts, and Legal form one document-contributor group. Every contributor can use every category and view full document history. Categories organize records; they do not divide contributor permissions.

Construction Head remains read-only and sees current `possession` documents only. RLS remains the security boundary; frontend helpers only control presentation.

## Primary User Flows

### Attach a link

1. From Documents Page, click **Add document** and choose a unit; from Unit Detail, the unit is preselected.
2. Enter title, category, and Google Drive URL.
3. Leave status as `Active` unless the link already needs attention.
4. Optionally add a short note.
5. Save. The server records the authenticated actor and time and returns the current document row.

### View a document

- Click **Open in Drive** from the table or Unit Detail.
- Open the URL in a new browser tab using safe external-link behavior.
- The CRM never proxies or downloads the file.
- If Google denies access, the user requests Drive permission outside the CRM; the application does not make the link public.

### Update a link

1. Open a document and choose **Edit**.
2. Change any of title, category, URL, status, or notes.
3. Save. The server supersedes the active version and appends the new one.
4. Added-by metadata remains unchanged; last-updated metadata reflects the new version.

Submitting a form with no material changes should return `unchanged` and create no version.

### Request deletion

- A contributor chooses **Request deletion** and confirms.
- The link remains visible with a `Deletion pending` badge.
- Duplicate pending requests are rejected.
- Admin or management reviews the request and chooses **Approve** or **Reject**.
- Approval appends an `archived` document version; rejection leaves the document unchanged.
- No action physically deletes the stable record, versions, request, or audit history.

## Documents Page Design

### Header and filters

- Title: **Documents**.
- Primary action: **Add document** for admin, management, CRM staff, Accounts, and Legal. Every contributor can choose every category.
- Search across unit ID and document title.
- Filters: tower, unit, category, and status.
- Default view excludes archived records; an explicit status filter can show them.
- Show a compact result count rather than a large KPI dashboard.

### Current documents table

One row per current document version:

- unit
- tower
- title
- category
- status
- added by / added at
- updated by / updated at
- **Open in Drive**
- **Edit** for permitted roles
- deletion request state and **Request deletion** action

Notes do not need a wide table column. Show them in the selected-document drawer to keep the page readable.

### Document drawer

The drawer shows unit context, title, category, status, URL, notes, added metadata, updated metadata, deletion request state, and actions. All document contributors see chronological version history. Admin and management also see deletion approval/rejection actions.

### Empty and error states

- No unit documents: explain that links can be added without uploading files.
- Filtered empty state: offer to clear filters.
- Drive access failure is not inferred by the CRM; the page only reports query or save errors it can observe.

## Unit Detail Integration

Add an expandable **Documents** section that reads the same current-documents view:

- current visible count
- title, category, status, last updated, and Open in Drive action
- **Add document** for CRM staff, Accounts, Legal, admin, and management with the unit locked
- edit and request-deletion actions for contributors
- link to `/documents?unit=<unit_id>` for the full list and history

Document queries should be added to Unit Detail without making unrelated booking, ledger, construction, or customer queries depend on them. A document query error should remain local to the Documents section.

## Proposed Data Model

### `unit_documents`

Stable document identity and original add metadata:

- `id uuid primary key`
- `unit_id text not null` referencing the unit identity used by operational tables
- `created_by uuid not null`
- `created_at timestamptz not null default now()`

### `unit_document_versions`

Append-only document state:

- `id uuid primary key`
- `document_id uuid not null`
- `version_no integer not null`
- `title text not null`
- `category text not null`
- `document_url text not null`
- `document_status text not null`
- `notes text null`
- `version_status text not null` as `active|superseded`
- `created_by uuid not null`
- `created_at timestamptz not null default now()`
- `superseded_at timestamptz null`
- unique `(document_id, version_no)`
- one active version per document via a partial unique index

### `unit_document_deletion_requests`

Audited approval state:

- `id uuid primary key`
- `document_id uuid not null`
- `request_status text not null` as `pending|approved|rejected`
- `requested_by`, `requested_at`
- `reviewed_by`, `reviewed_at`, `review_note`
- at most one pending request per document

`added_by/added_at` are read from `unit_documents.created_by/created_at`. `updated_by/updated_at` are read from the active version's `created_by/created_at`. Duplicate stored fields are unnecessary.

Both tables feed the existing `crm_change_log` audit pattern. The version view is the human-readable history; `crm_change_log` is the lower-level audit trail.

## Read Models

All public views use `security_invoker = true`, explicit grants, and underlying RLS.

### `unit_document_workspace`

One row per active document version joined to `effective_units` and actor display names. This is the shared current read model for Documents Page and Unit Detail.

Expected fields include document/unit IDs, tower/floor, title, category, URL, status, notes, added metadata, updated metadata, and version number.

### `unit_document_history`

All versions with actor display name and recorded timestamp. Admin, management, CRM staff, Accounts, and Legal can read it in v1.

### `unit_document_deletion_queue`

Pending and reviewed deletion requests for admin/management review. The current workspace also exposes the latest request state so contributors can see whether deletion is pending, approved, or rejected.

No read view joins imported raw document-like fields or claims that an operational link came from Excel.

## Guarded Write Operation

Use one RPC: `save_unit_document(request jsonb)` with actions `create`, `update`, `request_delete`, and `review_delete`.

The function must:

- require an active `admin`, `management`, `crm_staff`, `accounts`, or `legal` profile
- use `auth.uid()` as actor and ignore/reject supplied actor IDs
- validate the unit against `effective_units`
- allow CRM staff, Accounts, and Legal to use every category
- validate title/category/status/notes lengths
- require an HTTPS Google Drive or Google Docs URL (`drive.google.com` or `docs.google.com`)
- normalize only harmless surrounding whitespace; preserve the actual URL text
- lock the document/current version for update or archive
- append a new version and supersede the previous active version atomically
- allow only admin/management to approve or reject deletion requests
- archive a link only after an approved request; never hard delete it
- return `created`, `updated`, `deletion_requested`, `deletion_approved`, `deletion_rejected`, or `unchanged`
- reject updates to a document outside the caller's permissions
- never insert, update, or delete imported evidence tables

If the RPC is `SECURITY DEFINER`, privileged logic belongs in `crm_private`, uses a fixed `search_path`, validates role and actor internally, revokes execute from `PUBLIC`/`anon`, and grants execute only to `authenticated`.

## RLS And Link Security

- Enable RLS on both new tables.
- Revoke direct browser writes; all writes go through the guarded RPC.
- Admin, management, and CRM staff can read current records and history for all categories.
- CRM staff, Accounts, and Legal can read and maintain all document categories and read full history.
- Construction Head can read only active versions in the mapped category.
- Construction Head cannot query superseded versions, deletion requests, or `crm_change_log` through this module.
- Inactive profiles and anonymous users receive no access.
- The dedicated route and actions also use TypeScript permission helpers, but UI hiding is not authorization.
- Never place Google OAuth tokens, signed credentials, or file content in the URL or notes.
- Prefer Drive links shared to named company accounts or a controlled Google Group. “Anyone with the link” sharing is an operational security risk and is not required by this feature.

## Edge Cases

- **Same URL entered twice:** warn in the form when detectable, but do not merge two legitimately different titled records automatically.
- **Identical update:** return `unchanged`; do not create audit noise.
- **Wrong unit:** edit the existing record only through a future transfer workflow. V1 does not move a document between units; archive it and create the correct record.
- **Category corrected:** append a version. Specialist access follows the current category immediately.
- **Drive permission denied or file removed:** mark `needs_update`; the CRM cannot verify or repair Drive permissions in v1.
- **Pending deletion:** the document remains usable and editable, but a second deletion request cannot be opened.
- **Approved deletion:** the server archives the document and preserves all prior versions and approval metadata.
- **Archived record:** it cannot be edited back to active in v1. A fresh link may be created if needed.
- **Concurrent update:** row locking and one-active-version uniqueness prevent two current versions.
- **Long or unsafe URL:** reject non-HTTPS, embedded credentials, unsupported hosts, and values over the documented limit.

## Acceptance Criteria

- CRM staff, Accounts, Legal, admin, and management can attach a valid Drive link in any category using the minimal form.
- The link appears on `/documents` and in that unit's Documents section.
- Updating title, category, URL, status, or notes creates a new active version and preserves the old version.
- Added by/at and updated by/at are server-derived and display correctly.
- Archiving preserves the record and history; no hard-delete UI exists.
- CRM staff, Accounts, and Legal see and can maintain every category and view version history.
- Construction Head sees only the mapped current category and cannot update documents.
- A deletion request does not archive the document until admin or management approves it.
- Rejected deletion leaves the document active; approved deletion archives it without hard deletion.
- Admin, management, and CRM staff can view full version history.
- Direct table writes are denied and guarded RPC role tests pass.
- Only approved Google Drive/Docs HTTPS URLs are accepted; no file data is stored in the CRM.
- Imported raw tables and fields are unchanged.
- No Legal case/progress workflow is added.

## Decisions To Confirm At Implementation Start

1. Confirm whether deletion approval requires a different admin/management user than the requester. Default: self-approval is allowed for admin/management in v1.
2. Confirm whether archived documents need a restore action in v1. Default: no restore; create a fresh link if needed.
3. Confirm the company Drive-sharing policy and accounts/groups that should receive access. This is operational guidance, not a Drive API integration.
