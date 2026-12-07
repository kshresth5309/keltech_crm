# December 2026 Ledger Refresh

## Workbook Preflight

The five updated workbooks in Downloads match all 360 original canonical unit
IDs across Summary and unit ledger tabs. Use December as the source of truth
for imported fields. The July workbooks served as the offline baseline. The
production inventory and ledger row counts below also matched that baseline.

| Record type | July workbooks | December workbooks |
| --- | ---: | ---: |
| Units | 360 | 360 |
| Charge lines | 1,437 | 1,355 |
| Payment plan rows | 3,554 | 3,549 |
| Demand rows | 2,150 | 2,159 |
| Receipt rows | 2,096 | 2,114 |

There are 167 changed unit summaries, including 23 changes to the current
status text. The parser reads `Unit Current Status` for the existing detailed
status field. The separate `Sold / Unsold Status` and `Unit Status` source
columns still need explicit mapping if the refresh is to expose them in the
CRM. Review 13 cleared booking dates, 12 cleared allottee names, and 56 units
with differences between the Summary and individual ledger demand or receipt
totals. The two Summary percentage columns contain 227 Excel error cells
combined. Review whether each percentage is applicable or needs a source fix.

## Production Read-Only Checks

- Production has one completed import batch. The two operational bookings are
  cancelled. The two operational receipt entries are cancelled or superseded.
  Preserve these records for history. Recheck for new active records during
  the refresh rehearsal and immediately before applying it.
- One customer correction exists for `K1-1404`. Check it against the updated
  workbook and retain its audit history. Review any conflict with the
  workbook before changing the effective customer fields.
- There are 32 distinct imported payment plan rows referenced by construction
  links, collection triggers, demand cases, or generated documents. December
  uniquely matches 31 by unit, milestone label, and terms, on the same source
  row. Retain their IDs.
- `K2-1201A` is a cancellation/surrender case. Its old approved construction
  link points to a superstructure milestone. December has a possession
  milestone at that row. Preserve the old link as history and retire it from
  current eligibility. The replacement possession row needs its own identity.
- The linked demand case on `K1-1003` is drafting. Preserve its existing
  linkage and generated-document history, and check the updated ledger
  amounts before any issuance.

## Release Handoff

1. Take a private backup and use an isolated database copy for the refresh
   rehearsal. Reconcile the December rows against the actual production import
   snapshot and operational records in the copy.
2. Match by canonical unit ID. Confirm that the parser distinguishes an Excel
   error from an intentional blank before applying cleared fields. Preserve
   CRM-only records, including booking and receipt history, document links,
   corrections, issued demands, and construction progress.
3. Reconcile individual receipts and demands, including workbook rows that
   duplicate entries already recorded in the CRM. Preserve stable source IDs
   referenced by construction and generated-document workflows, including
   payment plan row IDs. Preserve the previous import as historical evidence.
4. Build and rehearse a transactional refresh with a repeat-run check. Verify
   360 distinct units, no duplicate effective ledger rows, and operational
   records and their references still present. Reconcile totals by unit and
   check affected units in Units, Ledger, Collections and Dashboard before
   the designated release owner applies the reviewed refresh.

The existing database loader is an initial-load operation. It upserts units
and inserts related rows, which would duplicate imported transactions if
rerun against an existing database.

## Rehearsal And Apply

Prepare private snapshots with
`python -m keltech_importer.refresh <workbook-folder> data/rehearsal/december.json`
and the same command for `july.json` using the original workbooks. The
rehearsal also reads `linked.json`, the private production payment-plan
reference inventory with unit ID, source row, and milestone label.
Install PGlite 0.6.2 in `data/rehearsal` and run
`node scripts/rehearse-december-ledger-refresh.mjs` to verify the transaction.
Keep these files out of Git and outside public hosting.

The release owner loads the December snapshot as one JSONB row in a temp
table called `ledger_refresh_input` in the same transaction as
`scripts/refresh-december-ledgers.sql`. The script aborts on changed
inventory, import counts, or operational dependencies. It copies the old
imported records into the restricted `keltech_ledger_backup_20261207`
schema before replacing the active snapshot. Verify the new completed
batch, imported row counts, retained links, and restricted backup access
after commit.

For the direct connection, set `SUPABASE_DATABASE_URL` locally and use the
Keltech Supabase CA certificate. Run
`python scripts/apply_december_ledger_refresh.py data/rehearsal/december.json --ca-cert <certificate>`
for a rollback-only rehearsal against the target. Use the same command with
`--apply` as the release owner to commit after the rehearsal and release
checks pass. The script verifies TLS and does not print credentials or
workbook records.
