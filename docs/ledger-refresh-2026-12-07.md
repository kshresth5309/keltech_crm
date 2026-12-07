# December 2026 Ledger Refresh

## Workbook Preflight

The five updated workbooks in Downloads match all 360 original canonical unit
IDs across Summary and unit ledger tabs. The local July workbooks served as the
baseline for this comparison. Production rows and staff edits still need
reconciliation.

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

## Release Handoff

1. Take a private backup and use an isolated database copy for the refresh
   rehearsal. Reconcile the December rows against the actual production import
   snapshot and operational records in the copy.
2. Match by canonical unit ID. Review customer, booking and financial fields
   cleared in Excel before treating the blanks as deletions. Preserve CRM-only
   records, including booking and receipt history, document links, corrections,
   issued demands, and construction progress.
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
