# Keltech CRM Future Product Notes

These are user observations and product intents captured after the CRM App v1 foundation
started working locally. This is not an implementation plan yet.

## Unit Page Corrections And Visibility

- All imported data should be visible somewhere in the app because all data is important.
- Receipts, demands, and payment plans are not visible enough yet and need dedicated, complete views.
- Status should not hide the original Excel wording.
  - Normalized status can be shown as `Status`.
  - Actual/raw status should be shown as `Sub-status`.
- The main unit table should show super area, not carpet area or BBA area.
- Add more row-count options on the unit table.
- Source trace formatting is currently wrong and needs cleanup.
- Expand unit edit behavior and available information. CRM staff should be able to edit operational fields, while preserving history.

## Future Pages And Modules

1. Collection Page
   - Collection management system for CRM staff.
   - CRM staff can update conversations, schedule contact, track collection progress, and manage follow-ups.

2. Dashboard Page
   - Overall pending collection.
   - Hot clients that need collection chasing.
   - Construction milestone progress.

3. Ledger Page
   - Receipts can be checked and updated by Accounts.
   - Ledger data should also be viewable by CRM staff.

4. Legal Page
   - Documents can be uploaded per unit.
   - Legal team can update progress.
   - CRM staff can view legal progress.
   - First version can conserve server storage by attaching Google Drive links instead of uploading files directly.
   - Document links should still be tracked per unit with category, title, URL, notes, status, owner/uploader, and audit history.

5. Construction Milestone Progress Tracker
   - Checklist-driven tracker built from payment-plan milestone concepts.
   - Construction head can mark milestones complete.
   - When a milestone completion means collection can begin, CRM staff should be notified on the Collection Page.
   - Milestone updates must flow reliably to the relevant unit, collection, dashboard, and ledger views.
   - Milestone checklist selection needs drill-down dropdowns, for example:
     - internal painting done
     - tower K1
     - floor 14
     - particular unit
   - This should also help track project construction progress.
   - User has more ideas for milestone checklists to expand later.

## Payment Plan Normalization Intent

- Preserve every imported payment-plan row exactly as source evidence:
  - original milestone text
  - raw Excel row values
  - source workbook, sheet, and row
- Do not force all payment plans into one rigid template. Different towers/workbooks may use different milestone wording, percentages, amount layouts, date rows, and construction-stage phrasing.
- Normalize payment plans in layers:
  - `raw_milestone`: original Excel text shown to users.
  - `milestone_bucket`: broad searchable category such as booking, agreement, construction, superstructure, tile work, painting, possession, date schedule, manual review.
  - `due_percent` and `due_amount`: parsed numeric values when confidently available.
  - `confidence`: exact, inferred, manual_review, or unparsed.
  - `template_group`: optional project/tower payment-plan template once patterns are confirmed.
- Treat unclear rows as `manual_review`, not as failed data. The CRM should still show those rows with source values.
- Later, build a payment-plan mapping screen where admin/management can approve mappings such as:
  - raw text variant -> canonical milestone bucket
  - tower/project template -> ordered milestone checklist
  - source row exception -> reviewed normalized value
- Construction milestone tracking should use the approved canonical/template layer, while Ledger should always show the raw imported payment-plan values beside any normalized values.

## Role And Permission Intent

- Admin and management can edit or update everything.
- Accounts team can update ledger and receipts.
- Legal team can update legal progress and documents.
- CRM staff should be able to edit operational CRM information broadly.
- Even when CRM staff can edit broadly, all previous versions must remain available to review.

## Version History And Audit Intent

- Do not lose imported raw data.
- Every operational edit should preserve prior versions.
- Version history should be visible enough that admin/management can check what changed, who changed it, and when.
- This versioning requirement applies especially to CRM staff edits, ledger/account updates, legal updates, construction milestone changes, and collection conversations.

## Future Planning Reminder

Before implementation, break this into clean chats and plans:

1. Unit data visibility and table/detail corrections.
2. Ledger/receipts/demands/payment-plan full views.
3. Collection management system.
4. Construction milestone tracker and notification flow.
5. Legal documents and progress.
6. Role permissions, audit history, and version review.
7. Management dashboard and reporting.

## Future Booking / Unit Conversion Workflow

- Add a dedicated workflow for converting an unsold unit into a sold/booked unit.
- This should not remain a simple free-text status edit.
- CRM staff should be able to start the workflow from a unit action such as `Convert / Book Unit` or `Update Status`.
- The workflow should collect the required operational data:
  - customer details
  - booking date
  - broker/source
  - funding or payment-plan information
  - initial status/sub-status
- Imported raw data should remain preserved.
- The app should create or update operational CRM records rather than overwriting import evidence.
- Every conversion and later status change should be available in version history/audit trail.
- Admin and management should be able to review and correct all conversion details.
