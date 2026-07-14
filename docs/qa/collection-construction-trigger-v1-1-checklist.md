# Collection Construction Trigger v1.1 QA Checklist

## Configuration

- [ ] As admin/management, approve one payment-plan mapping for a test unit.
- [ ] Mark the mapped canonical milestone collection-relevant.
- [ ] Confirm inactive/unapproved mappings do not create a Collection trigger.

## Construction to Collection

- [ ] Complete the mapped milestone for the test unit as construction head.
- [ ] Confirm the unit appears in Collection even when it has no collection case or ledger pending amount.
- [ ] Confirm the Construction filter shows the unit under Trigger pending.
- [ ] Confirm the raw payment-plan milestone, completion time, due amount, and due percentage are correct.

## CRM disposition

- [ ] Acknowledge as CRM staff and confirm the badge/filter updates.
- [ ] Dismiss without a note and confirm validation blocks the action.
- [ ] Dismiss with a note and confirm the current status and reviewer update.
- [ ] Confirm CRM staff cannot reset to pending.
- [ ] Reset to pending as admin/management with a note.
- [ ] Confirm no collection case, demand, receipt, or ledger posting was created automatically.

## Role checks

- [ ] `crm_staff`: can view, acknowledge, dismiss.
- [ ] `admin`: can view and perform every disposition action.
- [ ] `management`: can view and perform every disposition action.
- [ ] `construction_head`: cannot access trigger disposition RPC/view.
- [ ] `accounts` and `legal`: do not receive the construction-trigger inbox.

## Reopen behavior

- [ ] Reopen the completed construction milestone and confirm the active trigger disappears.
- [ ] Complete it again and confirm a new trigger identity is derived for the new progress version.
- [ ] Confirm earlier disposition history remains available for audit.
