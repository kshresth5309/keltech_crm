# Keltech CRM Document Generator And Demand Workflow Plan

**Status:** Ready for implementation planning. Approved templates and placeholder lists are pending from the user.

**Date:** 2026-07-15

**Primary goal:** Add a reliable document-generation system that begins with Demand Letters, connects construction completion to collection action, tracks every generated and issued version, and escalates unpaid demands through reminders without losing financial or source evidence.

## New Chat Starting Prompt

Use the following prompt in a fresh Codex task after the approved templates and placeholder lists have been added to the project:

> Continue the Keltech CRM Project and implement the Document Generator and Demand Workflow from `docs/superpowers/plans/2026-07-15-document-generator-workflow-v1.md`. First inspect the approved templates and placeholder lists I added, validate their mapping against the existing Supabase read models, and report any unresolved placeholders. Then implement the Demand Letter slice end to end using the existing construction trigger, collection, ledger, receipt, notification, unit-document, role, RLS, RPC, version-history, and audit patterns. Preserve imported evidence, do not expose a service-role key, do not build a public API, and do not implement BBA/allotment generation until the Demand Letter slice is verified. Use the Supabase skill and current official Supabase guidance before database changes. Do not apply live migrations until local tests pass and I explicitly approve the live apply.

## Product Outcome

The first usable outcome is a CRM staff member opening an eligible collection milestone, clicking **Generate Demand**, reviewing a fully editable prefilled draft, generating the approved letter, recording that it was issued, and then seeing the correct next action until the demand is paid or closed.

The longer document family will include:

1. Demand Letter.
2. Reminder Letter 1.
3. Reminder Letter 2.
4. Final Reminder.
5. Cancellation Letter or cancellation-review document.
6. BBA.
7. Allotment Letter.
8. Other approved operational templates added later.

Demand and reminder documents are the first implementation sequence. Booking-triggered documents such as BBA and Allotment Letter follow after this workflow is proven.

## Existing System Contracts To Reuse

The implementation must inspect the live migration order and current source before changing anything. The following capabilities already exist and should be extended rather than duplicated:

- `effective_units` is the current operational unit read source.
- Imported customer, booking, payment-plan, demand, receipt, and source-trace rows are immutable evidence.
- Imported and operational payment-plan rows are exposed through `effective_payment_plan_rows` and ledger read models.
- Approved construction-to-payment-plan mappings can create durable collection eligibility notifications.
- `collection_construction_trigger_workspace` exposes unit, milestone, payment-plan row, due amount/percent, construction completion, customer context, ledger totals, and trigger disposition.
- Construction notifications preserve evidence snapshots even if a mapping or progress state later changes.
- Operational receipts are versioned and audited; Accounts owns receipt maintenance.
- Booking conversion and operational payment plans already exist for newly sold units.
- The Notifications page and notification inbox already exist.
- `unit_documents`, `unit_document_versions`, and `unit_document_workspace` store audited per-unit Google Drive links.
- `crm_change_log` is the lower-level operational audit trail.
- Existing role helpers and database functions cover `admin`, `management`, `accounts`, `crm_staff`, `legal`, and `construction_head`.

## Core Product Principles

1. **Generation is not issuance.** Previewing or downloading a draft must never start reminder timers.
2. **Issuance is explicit.** A demand becomes legally/operationally sent only when a permitted user records issue/sent details.
3. **Templates are versioned.** A generated document always points to the exact approved template version used.
4. **Data is snapshotted.** Generated-document history must retain the field values and calculations used at that time, even if CRM data changes later.
5. **Drafts are editable.** Prefilled values may be corrected before generation, but every override is recorded and does not rewrite imported evidence.
6. **Financial satisfaction is explicit.** A random later receipt must not automatically close the wrong demand. Receipt allocation or a reviewed matching rule is required.
7. **No hidden normalization.** Raw milestone/status wording remains available beside operational labels.
8. **No hard deletion.** Templates, generated documents, issued versions, reminder history, and receipt allocations remain auditable.
9. **Links, not generated file storage.** Generated files are downloaded and uploaded to the approved Google Drive location; the CRM stores the Drive link and metadata.
10. **RLS is the security boundary.** Frontend role helpers improve UX but never replace database authorization.

## End-To-End Demand Workflow

### 1. Construction creates eligibility

1. Construction Head records a milestone completion through the existing Construction page.
2. The existing approved construction/payment-plan mapping identifies affected unit payment-plan rows.
3. The database materializes or restores a durable construction-to-collection notification.
4. CRM staff sees the item in Collections and Notifications as **Demand eligible**.
5. No demand or financial ledger row is created automatically at this stage.

### 2. CRM staff starts generation

1. The eligible payment milestone shows **Generate Demand**.
2. The action opens `/document-generator/demand` with stable identifiers, not only display text:
   - `trigger_key`
   - `unit_id`
   - `payment_plan_source_kind`
   - `payment_plan_row_id`
   - `construction_progress_version_id`
3. The server/read model verifies that the trigger is still valid and the user is permitted.
4. The generator preselects the current approved Demand Letter template version.
5. CRM data, payment-plan evidence, customer data, and project constants populate the mapped placeholders.

### 3. Prefilled editable draft

The generator page contains:

- unit and customer context
- selected milestone and raw payment-plan wording
- construction completion date
- demand calculation summary
- mapped template fields grouped by section
- validation warnings for missing or suspicious values
- a document preview or structured preview
- actions for **Save draft**, **Generate DOCX**, and later **Submit/Issue**

Every field is editable where the placeholder definition allows it. The UI must distinguish:

- source value
- current effective CRM value
- final document value
- whether the final value was overridden
- override reason when a material financial, identity, due-date, or address field changes

Saving a draft preserves a new version only when something materially changed.

### 4. Amount calculation

The template/workflow configuration must support these calculation modes without hard-coding one project-wide assumption:

- `milestone_only`: amount attached to the selected payment-plan row.
- `milestone_plus_previous_unpaid`: current milestone plus approved earlier unpaid demands.
- `manual_review`: CRM staff enters the amount and a mandatory reason.

The approved business rule will be chosen during template intake. Regardless of mode, store a calculation snapshot containing:

- base milestone amount and percent
- prior unpaid amount included, if any
- taxes, interest, late fee, adjustments, and other components, if the approved template uses them
- gross demand amount
- amount already received/allocated before issue
- net amount demanded
- calculation mode
- override values and reasons
- calculation timestamp

Do not infer taxes, interest, cancellation charges, or legal wording unless the approved template and placeholder rules explicitly define them.

### 5. Approval and issuance

Use a configurable template/workflow approval policy:

- `direct_issue`: CRM staff may issue after validation.
- `approval_required`: CRM staff submits; admin or management approves/rejects.
- `restricted_issue`: only admin/management may issue.

The first template version records its required policy. This keeps approval easy to change without rewriting the workflow.

Issuance requires:

- an approved/current generated version
- generated Drive link or an explicit temporary exception policy
- issue date/time
- delivery method such as email, courier, hand delivery, or other
- recipient details used
- optional dispatch/reference information
- issuing actor derived from authentication

Only issuance changes the workflow to `issued` and starts the reminder clock. Issuance must also:

- lock the issued document data snapshot
- assign the final document number
- record the issued version
- add or link a `demand_letter` entry in the existing Unit Documents register
- mark the originating trigger as acted upon without erasing trigger history
- create the next follow-up/action date

### 6. Payment and receipt matching

Accounts records or verifies receipts through the existing operational receipt workflow. The demand workflow must use explicit allocations:

- one receipt may be allocated across multiple demands
- one demand may be satisfied by multiple receipts
- partial payment keeps the demand open
- allocations are versioned/reversible with a reason
- total active allocation to a receipt cannot exceed its usable confirmed amount
- total active allocation to a demand cannot exceed the amount due unless admin/management records an approved over-allocation adjustment

The generator may suggest receipt matches using unit, date, amount, and reference, but Accounts or another explicitly permitted role confirms the allocation. A receipt merely occurring after issue is not enough to close a demand.

Demand balance is:

`issued net demand amount - active confirmed receipt allocations - approved credit adjustments`

When the balance reaches the configured tolerance, the demand becomes `satisfied`, reminder actions disappear, and the closure event is audited.

### 7. Reminder escalation

The initial proposed cadence is 15 days. Store cadence as workflow configuration so approved business rules can change it later.

The action inbox evaluates issued, unsatisfied demands:

1. Fifteen days after Demand Letter issue: show **Generate Reminder 1**.
2. Fifteen days after Reminder 1 issue, if still unpaid: show **Generate Reminder 2**.
3. Fifteen days after Reminder 2 issue, if still unpaid: show **Generate Final Reminder** and/or **Start Cancellation Review**, according to approved policy.
4. A cancellation letter must never be produced automatically. It requires an explicit user action and the configured approval level.

Each reminder opens the same generator framework with:

- unit/customer data prefilled
- original demand and prior reminder references
- current outstanding balance
- receipts/allocations since the prior letter
- current date and new due date
- editable final values
- the exact template version selected

Reminder timers use the latest issued letter in the sequence, not draft creation date or file download date.

### 8. Withdrawal, correction, and cancellation edge

- If construction eligibility is withdrawn before demand issuance, disable issuance and preserve the draft as withdrawn/superseded evidence.
- If eligibility is withdrawn after issue, do not delete or silently void the issued letter. Create a review alert for admin/management.
- Correcting an issued letter creates a new version and a formal supersede/reissue event; it never edits the issued snapshot in place.
- Voiding an issued letter requires a reason and elevated permission.
- Cancellation is a separate reviewed outcome, not the automatic result of two reminders.

## Booking-Triggered Documents

After the Demand workflow is verified, reuse the generator foundation for BBA and Allotment Letter:

1. A new operational booking is created.
2. A booking document requirement appears in Notifications and the unit workflow.
3. CRM staff opens **Generate Allotment Letter** or **Generate BBA**.
4. The form is prefilled from the operational booking, applicants, unit, charges, payment plan, and project constants.
5. The same draft, approval, issue, version, Drive-link, and audit rules apply.

Booking creation must not silently generate or issue a legal document. It creates an actionable requirement only.

## Template Intake Package

Place approved template material under a clear project folder, proposed as:

```text
docs/document-generator/templates/
  demand-letter/
  reminder-1/
  reminder-2/
  final-reminder/
  cancellation/
  bba/
  allotment-letter/
```

For every document type, provide:

- final approved `.docx` template
- placeholder mapping in `.xlsx`, `.csv`, or `.md`
- template name and business owner
- effective date/version label
- whether it replaces an older template
- approval policy
- numbering pattern
- calculation rule
- reminder interval, where relevant
- mandatory versus optional placeholders
- allowed manual overrides
- sample expected output with masked data, if available

Do not place live customer PII in sample templates or mapping documents.

## Placeholder Contract

Use unambiguous placeholders such as `{{customer.primary_name}}`, not generic labels such as `{{name}}`.

Each placeholder mapping should define:

| Field | Meaning |
| --- | --- |
| `placeholder` | Exact token in the template. |
| `label` | Friendly form label. |
| `document_types` | Templates that use it. |
| `source_contract` | View/table/RPC field expected to supply it. |
| `source_field` | Exact source column or project constant key. |
| `data_type` | Text, date, currency, percent, address, list, or boolean. |
| `format_rule` | Date/currency/casing/line-break behavior. |
| `required` | Whether generation is blocked when absent. |
| `editable` | Whether CRM staff can change the final value. |
| `override_reason_required` | Whether an edited value needs a reason. |
| `fallback` | Approved fallback or blank behavior. |
| `sensitive` | Whether the value contains PII/identity data. |
| `example_masked` | Non-live example for testing. |

Recommended namespaces:

- `project.*`
- `company.*`
- `unit.*`
- `customer.*`
- `co_applicant.*`
- `booking.*`
- `loan.*`
- `payment_plan.*`
- `construction.*`
- `demand.*`
- `receipt.*`
- `document.*`
- `dates.*`
- `signatory.*`

The implementation begins with a placeholder audit. Any token present in the DOCX but absent from the mapping, or mapped to a source contract that does not exist, is a blocking template issue. Optional blank behavior must be intentional so punctuation and empty lines do not break the letter.

## Proposed Document Lifecycle

Generated document states:

- `draft`
- `pending_approval`
- `approved`
- `rejected`
- `issued`
- `superseded`
- `voided`
- `withdrawn`

Demand workflow states:

- `eligible`
- `drafting`
- `pending_approval`
- `ready_to_issue`
- `issued`
- `partially_paid`
- `satisfied`
- `overdue`
- `final_escalation`
- `cancelled`
- `voided`

States are derived from durable events and current active versions where practical. Do not let the browser directly set arbitrary lifecycle states.

## Proposed Database Model

Final names should follow current migration conventions after implementation inspects the schema.

### Template foundation

`document_templates`

- stable template identity and document type
- human name, active flag, and owner

`document_template_versions`

- append-only version number
- template file identity/path or approved Drive reference
- checksum
- effective date
- placeholder schema JSON
- numbering configuration
- calculation configuration
- approval policy
- reminder configuration
- active/superseded state
- creator and timestamps

### Generated-document foundation

`generated_documents`

- stable document identity
- unit ID
- document type
- optional demand workflow ID
- optional source trigger, booking, payment-plan row, and previous-document links
- created actor/time

`generated_document_versions`

- append-only version number and state
- exact template version
- merged source snapshot
- final editable value snapshot
- override map and reasons
- rendered filename and checksum
- document number
- Drive URL after upload
- approval, issue, delivery, supersede, void, and rejection metadata
- active/superseded version markers

### Demand workflow

`operational_demand_cases`

- stable unit/milestone/trigger identity
- source payment-plan kind and row ID
- construction evidence links
- demand sequence
- calculation mode and current workflow status
- current balance and next action date as derived or cached fields

`operational_demand_events`

- append-only events such as eligible, draft_created, submitted, approved, issued, reminder_issued, receipt_allocated, satisfied, voided, and cancellation_reviewed
- actor, event time, reason, and evidence JSON

`demand_receipt_allocations`

- demand ID, operational/imported receipt identity, allocated amount
- active/superseded version behavior
- matching source and confirmation actor
- correction/reversal reason

### Project constants

`document_generation_constants` or an equivalent versioned configuration contract:

- company/project address and identifiers
- bank/payment instructions
- authorized signatory details
- standard response windows
- approved contact details

These values must be versioned because changing a project address or bank instruction must not alter old generated-document history.

## Numbering Rules

Number assignment occurs at issue time, not draft creation, unless an approved template requires reservation at approval.

Numbering configuration should support tokens such as:

- document type prefix
- tower/unit
- financial year or calendar year
- sequence number
- revision/reissue marker

Use a database-controlled sequence/allocation operation to prevent duplicates under concurrent issuance. Never calculate the next number in the browser.

The exact pattern will come from the approved template package.

## Read Models

Create narrowly scoped `security_invoker = true` views or equivalent read contracts:

- `document_generator_candidates`: eligible construction or booking actions.
- `document_generator_context`: approved source fields and constants for one generation action.
- `generated_document_workspace`: current document state, number, template, Drive link, actor, and next action.
- `generated_document_history`: all document versions/events permitted to the role.
- `demand_action_inbox`: Generate Demand, approval, issue, reminder, payment-review, or cancellation-review actions.
- `demand_receipt_allocation_workspace`: demand balance and candidate/confirmed receipt allocations for Accounts.

Sensitive customer fields must be exposed only through the existing privileged/redacted patterns. Views must not accidentally bypass PII RLS.

## Guarded Operations

Prefer focused authenticated RPCs following existing project conventions. Candidate operations include:

- `create_demand_draft(request jsonb)`
- `save_generated_document_draft(request jsonb)`
- `submit_generated_document(request jsonb)`
- `review_generated_document(request jsonb)`
- `issue_generated_document(request jsonb)`
- `supersede_or_void_generated_document(request jsonb)`
- `save_demand_receipt_allocation(request jsonb)`
- `refresh_document_action_notifications()` as an internal scheduled/idempotent operation

Every privileged operation must:

- derive actor from `auth.uid()`
- verify an active app profile and allowed role
- validate referenced rows and current versions
- lock current rows during version changes
- reject client-supplied actor/audit fields
- append history atomically
- set a fixed `search_path` if `SECURITY DEFINER` is necessary
- revoke execute from `PUBLIC` and `anon`
- grant only the required authenticated execution
- never mutate imported evidence tables

## Roles And Permissions

Proposed default matrix, subject to approved operating policy:

| Capability | admin | management | crm_staff | accounts | legal | construction_head |
| --- | --- | --- | --- | --- | --- | --- |
| View demand candidates/current documents | Yes | Yes | Yes | Yes | Relevant | Construction context only |
| Create/edit demand draft | Yes | Yes | Yes | No | No | No |
| Approve when required | Yes | Yes | No | No | No | No |
| Issue direct-issue template | Yes | Yes | Yes | No | No | No |
| Void/reissue issued document | Yes | Yes | Request only | No | No | No |
| View/confirm receipt allocations | Yes | Yes | View | Yes | No | No |
| Generate final reminder | Yes | Yes | Yes if policy allows | No | No | No |
| Approve cancellation letter | Yes | Yes | No | No | Legal review if configured | No |
| Maintain templates/configuration | Yes | Yes | No | No | No | No |
| View full version history | Yes | Yes | Yes | Financially relevant | Relevant | No |

Template access must also respect PII. Legal access to cancellation documents can be enabled without granting broad raw customer-table access.

## Frontend Scope

### Route and navigation

- Add `/document-generator` for the workspace/inbox.
- Add `/document-generator/demand` for a selected generation action.
- Permit deep links from Collections, Notifications, Unit Detail, and later Booking workflows.

### Generator workspace

- Search/filter by unit, tower, document type, action, owner, status, and age.
- Show actions such as Generate Demand, Continue Draft, Awaiting Approval, Issue, Generate Reminder, Review Payment, and Cancellation Review.
- Keep the page operational and dense; no marketing layout.

### Demand editor

- Source context band.
- Editable mapped-field form.
- Calculation breakdown.
- Missing-field and override warnings.
- Preview panel.
- Template/version indicator.
- Save, generate, submit, approve, issue, and Drive-link actions according to state/role.
- Version and event history.

### Existing-module integration

- Collections: replace/augment the eligible trigger action with **Generate Demand** and show current demand status.
- Notifications: link directly to the exact action rather than a generic page.
- Unit Detail: add generated-document history, demand sequence, current balance, and Drive links.
- Ledger: show issued demands and allocations; Accounts can open allocation workflow.
- Documents: issued/generated Drive links appear through the existing per-unit register.
- Dashboard: later add overdue demand/reminder counts after the core workflow is verified.

## File Generation Approach

V1 should preserve the approved Word template layout and generate `.docx` output. The implementation task must inspect the templates before selecting the renderer.

Preferred local-first direction:

1. Parse and validate placeholders from the approved DOCX.
2. Merge the final snapshot into a copy of the template.
3. Generate/download the DOCX in the authenticated app or a private authenticated execution path.
4. User uploads the final file to the approved Google Drive folder.
5. CRM records the Drive link and document metadata.

Do not bundle customer data into logs, analytics, filenames beyond approved identifiers, or publicly reachable assets. Do not expose service-role credentials. A custom public API is outside scope.

PDF conversion is deferred unless the approved operational process requires PDF at first release. DOCX and PDF output should never be claimed correct without render/visual verification against the approved template.

## Reminder Scheduling And Notifications

Time-based actions need an idempotent database calculation and notification materialization strategy. The implementation may use an approved Supabase scheduled database job, but it must verify current Supabase Cron guidance before doing so.

Requirements:

- calculate from issued timestamps and current outstanding balance
- run safely more than once
- create at most one active notification per action stage
- withdraw a notification when payment satisfies the demand, a document is voided, or eligibility becomes invalid
- restore the correct action if a payment allocation is reversed
- preserve notification/action history
- avoid sending external email/SMS in V1
- also compute current action on page load so the UI is correct even if a scheduled run is delayed

## Implementation Phases

### Phase 0: Template and rule audit

- Inventory every supplied DOCX and mapping file.
- Extract all placeholders and compare them to the mapping.
- Identify repeating rows, optional clauses, signatures, tables, headers/footers, page numbers, and amount-in-words needs.
- Map each placeholder to a current read contract or versioned project constant.
- Confirm demand calculation, numbering, approval, issue, reminder, and cancellation rules.
- Produce a masked template audit report.
- Stop before schema/UI implementation if a required placeholder has no reliable source or approved manual-entry rule.

### Phase 1: Tests and domain model

- Add pure TypeScript tests for lifecycle transitions, calculations, placeholder validation, no-change detection, numbering inputs, reminder eligibility, and receipt allocation totals.
- Add migration contract tests for tables, constraints, indexes, RLS, grants, views, RPC guards, source immutability, and audit triggers.
- Define stable application types for template, generation context, draft values, demand case, events, and allocations.

### Phase 2: Template and generated-document schema

- Create template/version/configuration tables.
- Create generated-document stable/version tables.
- Add one-active-version constraints and indexes.
- Add RLS and direct-write denial.
- Register audit triggers.
- Seed only approved templates/configuration.

### Phase 3: Demand workflow and receipt allocations

- Create demand case/event/allocation tables.
- Back the first candidate from existing construction notification evidence.
- Implement guarded draft/save/review/issue/void/allocation operations.
- Build current/history/action read models.
- Ensure no imported demand/receipt/payment-plan row is changed.

### Phase 4: Demand generator UI

- Add routes, role helpers, APIs, queries, and mutations.
- Add Generate Demand deep links from Collections and Notifications.
- Build prefilled editable form, calculation summary, validation, preview, generation, Drive-link capture, approval, and issue controls.
- Add version/event history.

### Phase 5: Reminder and final escalation

- Add Reminder 1, Reminder 2, Final Reminder, and cancellation-review template types after Demand Letter issuance is verified.
- Add idempotent next-action calculation and notification materialization.
- Add reversal/withdrawal behavior.
- Require elevated approval for cancellation output.

### Phase 6: Cross-module integration and QA

- Unit Detail generated-document and demand history.
- Ledger issued-demand and receipt-allocation visibility.
- Documents register linkage.
- Notification deep links and counts.
- Role-by-role browser QA.
- Supabase security/performance advisors.
- Live migration only after tests pass and the user approves.

### Phase 7: Booking documents

- Add Allotment Letter, then BBA.
- Create booking-triggered action requirements.
- Reuse template, draft, approval, issue, Drive-link, version, and audit foundations.
- Keep document-specific placeholders and approval policies independent.

## Test Plan

### Template tests

- Every DOCX token exists in the placeholder map.
- Every required mapped source exists or has an approved manual-entry rule.
- Optional blank values do not leave broken punctuation, blank table rows, or malformed clauses.
- Currency, Indian date, percent, area, address, and amount-in-words formatting match approved examples.
- Template checksum/version is retained in generated history.

### Workflow tests

- Eligible construction trigger opens the correct unit/payment-plan row.
- Generate Demand is unavailable for withdrawn or already-issued trigger context.
- Draft creation does not start reminder timers.
- Identical draft save creates no new version.
- Material edit creates a version and records overrides.
- Approval-required templates cannot be issued before approval.
- Number allocation is unique under concurrent issue attempts.
- Issuance freezes the snapshot and starts the due/reminder clock.
- Reissue preserves the original issued version.
- Void and cancellation require permitted roles and reasons.

### Financial tests

- Milestone-only and cumulative-unpaid calculations reconcile.
- Partial receipt allocation reduces outstanding balance but does not close the demand.
- Multiple receipts can satisfy one demand.
- One receipt can be split without exceeding usable amount.
- Allocation reversal restores balance and reminder eligibility.
- A later unrelated receipt does not close the demand.
- Satisfied demand has no reminder action.

### Reminder tests

- Reminder 1 appears at the configured interval after Demand issue.
- Reminder 2 uses Reminder 1 issue date.
- Final escalation uses Reminder 2 issue date.
- Draft or approval dates never drive reminder eligibility.
- Duplicate scheduler runs do not duplicate actions.
- Voided/satisfied/withdrawn cases suppress or withdraw current actions.

### Security tests

- Inactive and anonymous users see nothing.
- CRM staff can perform only configured generation/issue actions.
- Accounts can confirm receipt allocations but cannot alter letter content.
- Construction Head cannot read customer document snapshots.
- Template administration and cancellation approval are restricted.
- Public/anon cannot execute guarded functions.
- Views are security-invoker and do not bypass PII RLS.
- No service-role key enters the client bundle.
- No direct mutation of imported units, customers, bookings, payment plans, demands, receipts, or source rows occurs.

### Visual tests

- Generate representative letters for K1-K5 and operational bookings using masked fixtures.
- Render every generated DOCX/PDF and inspect every page.
- Verify headers, footers, tables, page breaks, currency, signatures, optional clauses, long names, multi-line addresses, and co-applicants.
- Compare against approved sample output before release.

### App verification

- Run Python migration tests.
- Run CRM Vitest suite.
- Run TypeScript typecheck.
- Run production build.
- Run browser QA at desktop, tablet, and mobile widths.
- Run role-specific live checks with non-destructive records.
- Run Supabase advisors after schema changes.

## Edge Cases That Must Not Be Missed

- One payment-plan row has no parsed due amount.
- Due amount is zero, negative, duplicated, or manually overridden.
- Same construction milestone maps to multiple payment-plan rows.
- Multiple construction completions occur before CRM acts.
- Construction completion is reopened before or after issue.
- Unit is cancelled, in legal review, unsold, or has a status change mid-workflow.
- Primary customer changes after draft or after issue.
- Co-applicant list is empty or contains several applicants.
- Customer address or identity field is missing.
- Template changes while a draft is open.
- Two users edit or issue the same draft concurrently.
- Drive upload/link is missing after local generation.
- Issued file is replaced in Drive without a CRM version event.
- Receipt is back-dated, corrected, cancelled, duplicated, or split.
- Demand is partly paid before issue.
- Overpayment or credit adjustment exists.
- Reminder due date falls on a weekend/holiday; use only an approved rule, not an assumption.
- Final reminder and cancellation are not interchangeable.
- Document number is reserved but issuance fails.
- Rejected approval returns to an editable draft with comments.

## Explicitly Deferred

- External email, WhatsApp, SMS, or courier integrations.
- Automatic Google Drive upload or Drive OAuth.
- Digital signatures/e-signature provider integration.
- OCR and document text search.
- Public/customer portal delivery.
- Automatic legal cancellation without management review.
- Replacing the imported financial ledger with generated demand records.
- Generating every document type in the first slice.

## Decisions To Confirm From The Approved Template Package

The next task should resolve these from the supplied documents and ask only where the template/business rule is genuinely ambiguous:

1. Demand amount mode: milestone only, previous unpaid included, or template-specific.
2. Taxes, interest, late fees, adjustments, and amount-in-words rules.
3. Demand due-date rule and weekend/holiday handling.
4. Exact reminder interval after each issued letter; current proposed default is 15 calendar days.
5. Whether partial payment resets, pauses, or does not change the reminder clock.
6. Whether CRM staff can issue directly or management/admin approval is required per document type.
7. Exact numbering pattern and when a number is reserved.
8. Required delivery metadata and whether a Drive link is mandatory before issue.
9. Final Reminder versus Cancellation Review branching after two reminders.
10. Legal involvement and approval required for a cancellation letter.
11. Approved signatory and project/company constants.
12. Whether PDF is mandatory at first release or DOCX is sufficient.

## Definition Of Done For Demand Letter V1

Demand Letter V1 is complete only when:

- an approved construction-linked payment-plan milestone produces one actionable demand candidate
- CRM staff can open the exact candidate and receive a correctly mapped, editable draft
- all required fields and calculations are validated
- an approved DOCX is generated from the exact template version
- the generated file can be linked from Drive and appears in Unit Documents
- issuance is explicit, numbered, audited, and starts the reminder clock
- outstanding balance is driven by confirmed receipt allocations
- paid demands close correctly and unpaid demands produce the correct next action
- all drafts, issued versions, overrides, approvals, events, and links remain reviewable
- role/RLS tests pass and imported evidence remains unchanged
- generated output passes visual comparison against approved samples
- local tests, typecheck, build, browser QA, and database advisors pass
- live migrations are applied only after explicit user approval

## Recommended Chat Boundaries After Template Intake

Keep implementation in clean tasks if desired:

1. **Document Generator 01 - Template Audit And Placeholder Contract**
2. **Document Generator 02 - Supabase Schema, RLS, And Workflow Engine**
3. **Document Generator 03 - Demand Generator UI And DOCX Output**
4. **Document Generator 04 - Receipt Allocation And Reminder Escalation**
5. **Document Generator 05 - Cross-Module QA And Live Migration**
6. **Document Generator 06 - Allotment Letter And BBA Expansion**

Do not split the first task before the template audit is complete; its findings control the schema and generation engine.
