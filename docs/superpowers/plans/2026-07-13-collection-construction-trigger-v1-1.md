# Collection Construction Trigger Integration v1.1

## Outcome

Construction milestones can now create a derived Collection inbox signal when all three conditions are true:

1. the canonical construction milestone is marked collection-relevant;
2. the payment-plan row has an approved construction milestone mapping; and
3. the unit construction milestone is currently completed.

The signal does not create a collection case, demand, receipt, or ledger posting.

## Operational workflow

- Pending trigger: derived evidence is visible to CRM staff, admin, and management.
- Acknowledged: CRM confirms the evidence was reviewed.
- Dismissed: CRM records a required reason.
- Reset to pending: admin/management-only review action with a required reason.
- Every change creates a new immutable disposition version; duplicate identical submissions are idempotent.

## Collection Page behavior

- Construction trigger counts and badges appear in the worklist.
- Trigger-only units enter the worklist even when no collection case or financial pending row exists.
- Pending triggers sort first and remain visible in CRM staff's default My Work scope.
- Filters support pending, acknowledged, and dismissed construction triggers.
- The unit panel shows canonical milestone, raw payment-plan milestone, completion timestamp, amount, percentage, reviewer, and note.

## Access model

- `crm_staff`: view candidates; acknowledge and dismiss.
- `admin`, `management`: view candidates; acknowledge, dismiss, and reset to pending.
- `construction_head`: continues to update construction progress but cannot disposition Collection work.
- `accounts`, `legal`: no construction-trigger inbox access unless the workflow is expanded later.

## Activation boundary

Superstructure is the first controlled live activation. Only payment rows explicitly worded as Superstructure completion (including the known `Completon` typo) are approved automatically. Floor Slab remains disabled because a unit can have several distinct slab-linked installments that v1's broad canonical milestone cannot yet distinguish safely. Tile, painting, and possession mappings remain subject to management review.

## Verification

- Migration 019 applied to Supabase project `qsdkustmefgklvdhqwji`.
- Migration 020 activated 32 exact Superstructure completion mappings across 32 units and exposed untouched raw payment evidence for display normalization.
- Migration 021 added the three advisor-recommended foreign-key indexes for trigger history.
- Two new operational tables have RLS enabled and explicit read grants.
- Guarded RPC rejects unauthenticated callers.
- Rollback-only live test passed acknowledge, idempotent duplicate, dismiss, and management reset with three audit versions.
- Imported payment-plan count remained 3,452; rollback left zero QA disposition rows.
- Frontend: 73 tests passed and production build passed.
- Python/SQL contracts: 37 tests passed.
