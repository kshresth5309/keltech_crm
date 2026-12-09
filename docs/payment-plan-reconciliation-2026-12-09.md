# December Payment Plan Reconciliation

The December source files for K1 through K5 match the file hashes recorded in
production batch `e51e5fe1-1232-42ec-a563-629765d41657`. The live database matched
the original parser output for all 3,549 rows across 326 units on unit ID, source
row, sequence, milestone text, bucket, percentage, and amount. The corrections
below address how that parser interpreted the workbooks.

## Proposed Changes

| Unit | Source row | Proposed change |
| --- | ---: | --- |
| K1-1704 | 42 | Add 1 Aug 2025 instalment, 20%, INR 24,80,000 |
| K1-1704 | 43 | Add 1 Dec 2025 instalment, 10%, INR 12,40,000 |
| K2-1401 | 49 | Add 1 Nov 2019 instalment, 5% of sales price, amount blank in Excel |
| K2-1903 | 49 | Add 1 Nov 2019 instalment, 5% of sales price, amount blank in Excel |
| K2-1103 | 98, 100 | Remove rows from the subsequent transaction section |
| K4-402 | 40 | Use labelled total of INR 31,93,917.50, previously INR 30,50,692.50 |
| K4-402 | 41 | Use labelled total of INR 2,68,152.50, previously INR 1,79,452.50 |

The net result is 3,551 rows. The CSV contains 872 changed rows across 95 units,
including 864 retained rows with source metadata changes. Eleven retained rows
have sequence changes to keep the original Excel order. The metadata preserves
plan names, explicit Excel dates, and compound terms. The reconciliation
rejects any change outside payment plans.

K1-504 keeps the seven instalments, amounts and percentages in its Special
Payment Plan. The added display metadata identifies the plan name and retains
the possession terms, "5% + Other Charges". Both Units and Ledger show the
original source sheet and row.

## Follow-Up

- These active units have blank exported plans and need approved schedules:
  K3-1201A, K3-1801, K3-402, K5-002, K5-601, and K5-1801.
- K4-602 has an unpriced parent milestone followed by dated instalments.
  Confirm its treatment with Accounts before deriving amounts or automating it.
- K1-504's superstructure link is already approved. The tile, painting and
  possession links remain pending. Confirm the actual trigger for each
  before approval. Start of painting and painting complete are distinct events.

## Release Handoff

Generate the proposed snapshot from the five December workbooks with
`python -m keltech_importer.refresh`, then compare it to the private baseline
with `scripts/reconcile_payment_plans.py`. Review the CSV and keep its JSON
payload under ignored local data. Load the reviewed JSON as one row into
`pg_temp.payment_plan_review(payload jsonb)` and run
`scripts/reconcile-december-payment-plans.sql` inside a transaction.

The transaction checks touched rows against the existing December import,
preserves the UUIDs of retained rows, rejects amount or term changes on linked
rows, and keeps a restricted backup for recovery. Rehearse with
`scripts/rehearse-payment-plan-reconciliation.mjs` using the PGlite module path,
baseline snapshot and review payload. The local PostgreSQL rehearsal compared
all 3,551 resulting rows to the proposed snapshot, checked that existing IDs
survive, and verified that a new link to a corrected row blocks the update.
Before production, rehearse the reviewed transaction with rollback and verify
the result through both CRM views.
