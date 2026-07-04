# CRM-Oriented Data Audit Report

Generated: 2026-07-01T16:53:14

## Executive Summary

The five tower customer ledger workbooks are strong enough to serve as the primary one-time migration source for a private internal CRM. They are materially better than the earlier combined summary workbook because each file contains both a tower-level `Summary` sheet and unit-level ledger tabs with customer metadata, charge schedules, payment plans, demand rows, receipt rows, balance-as-on-date, and office remarks.

The audit found 360 summary units and 360 unique flat numbers. The workbooks contain 359 detected unit ledger tabs. The expected CRM migration should use `Summary!Flat No.` and the ledger tab name as the canonical unit identifier.

## Source Coverage

| Tower | Summary Units | Ledger Tabs | Missing Tabs | Internal Unit Mismatches |
| --- | ---: | ---: | ---: | ---: |
| K1 | 104 | 104 | 0 | 7 |
| K2 | 104 | 103 | 1 | 2 |
| K3 | 76 | 76 | 0 | 0 |
| K4 | 38 | 38 | 0 | 9 |
| K5 | 38 | 38 | 0 | 0 |

Known coverage issues:

- `K2-1203A` appears in the K2 summary but does not have a matching unit ledger tab.
- Some ledger tabs contain copied-template internal unit labels that do not match the tab name. The importer should trust the tab name and preserve the mismatch as an `ImportIssue`.
- The K5 summary title still says `Inventory for K4 - Block`, which looks like a copied label and should not drive tower detection.

## Status And Inventory

| Normalized Status | Units |
| --- | ---: |
| Active | 182 |
| Unsold | 99 |
| Special/Manual Review | 33 |
| Cancellation/Surrender | 25 |
| Legal/RERA/DRT | 18 |
| Other/Manual Review | 3 |

The CRM should preserve the raw status text, but also assign every unit to a workflow bucket: `Active`, `Unsold`, `Legal/RERA/DRT`, `Cancellation/Surrender`, `Special/Manual Review`, or `Other/Manual Review`.

## Data Completeness

| Field | Filled Units | Completion |
| --- | ---: | ---: |
| name | 261 | 72.5% |
| mobile | 230 | 63.9% |
| email | 197 | 54.7% |
| pan | 228 | 63.3% |
| uid | 113 | 31.4% |
| address | 254 | 70.6% |
| city | 247 | 68.6% |
| status | 360 | 100.0% |
| funding | 257 | 71.4% |
| loan_branch | 92 | 25.6% |
| loan_amount | 89 | 24.7% |
| loan_date | 77 | 21.4% |
| area_bba | 358 | 99.4% |
| diff_area | 131 | 36.4% |
| super_area | 359 | 99.7% |
| booking_date | 257 | 71.4% |
| bba_date | 233 | 64.7% |
| broker | 155 | 43.1% |
| price_psf | 252 | 70.0% |
| total_due | 251 | 69.7% |
| received | 250 | 69.4% |
| balance | 244 | 67.8% |
| remarks | 357 | 99.2% |

The summary sheets are excellent for unit inventory and area fields, acceptable for finance fields, and incomplete for UID/contact information. Contact cleanup should be a first-class CRM onboarding workflow, not an afterthought.

## Financial Snapshot

- Total amount due with tax: Rs. 1,342,576,668
- Amount received with tax: Rs. 1,062,418,324
- Balance amount: Rs. 280,158,345
- Home-loan sanction amount captured: Rs. 428,119,757
- Unit-ledger demand rows detected: 2134
- Unit-ledger receipt rows detected: 2079
- Unit-ledger demand total: Rs. 1,326,434,425
- Unit-ledger receipt credit total: Rs. 1,064,829,894
- Unit-ledger balance sum: Rs. 279,742,307

## Highest Balance Ledgers

| Unit | Status | Balance | Demand Rows | Receipt Rows |
| --- | --- | ---: | ---: | ---: |
| K2-2401 | Active | Rs. 8,160,880 | 2 | 0 |
| K1-2201 | Final Notice send for Cancellation | Rs. 7,475,081 | 4 | 2 |
| K5-1602 | Active | Rs. 6,516,023 | 6 | 5 |
| K1-1801 | Active | Rs. 6,459,859 | 2 | 8 |
| K1-2502 | Active | Rs. 5,660,880 | 2 | 3 |
| K1-1203A | Active | Rs. 5,379,738 | 3 | 4 |
| K5-102 | Active | Rs. 5,328,250 | 8 | 8 |
| K2-2103 | Under Cancellation | Rs. 5,257,822 | 3 | 4 |
| K1-1202A | Active | Rs. 5,230,125 | 3 | 3 |
| K2-1001 | Final Notice send for cancellation 11/06/26 | Rs. 5,201,639 | 3 | 3 |

These are not necessarily errors. They are priority candidates for collections review because the ledger data includes enough detail to show due, received, and remaining balance.

## Importable Data

Direct import:

- Unit identifiers, tower, floor, area fields, current status, booking date, BBA/agreement date.
- Customer name, address, city, mobile, email, PAN, UID where populated.
- Loan branch, sanction amount, sanction date where populated.
- Charge rows, payment-plan milestones, demand rows, receipt rows, balance-as-on-date, and office remarks from ledger tabs.

Import with normalization:

- Status values, funding/lender values, city/state spellings, broker names, charge labels, payment milestone labels, and multiple phone numbers in one cell.

Manual review:

- Legal/RERA/DRT, cancellation/surrender, buyback, for-sale, Gulla Ji booking, OTS, and other special statuses.
- Internal unit label mismatches inside ledger tabs.
- Missing contact data on active/non-unsold units.
- Negative balances and summary-vs-ledger reconciliation differences.

Archive only:

- Workbook formatting, macros, navigation/search sheets, copied title labels, and layout-only cells.

## Import Map Summary

The structured import map defines these CRM entities:

`Unit`, `Customer`, `CoApplicant`, `Booking`, `Loan`, `ChargeLine`, `PaymentPlanMilestone`, `DemandLine`, `ReceiptLine`, `StatusHistory`, `OfficeRemark`, and `ImportIssue`.

Every imported row should store `source_file`, `source_sheet`, and where possible `source_row`. This is important because ledger tabs are human-maintained and some copied-template errors are present.

## Quality Issues

| Issue Type | Count |
| --- | ---: |
| missing_uid | 148 |
| status_requires_review | 79 |
| missing_email | 64 |
| received_reconciliation_diff | 37 |
| missing_pan | 33 |
| missing_mobile | 31 |
| total_due_reconciliation_diff | 24 |
| ledger_internal_unit_mismatch | 18 |
| ledger_internal_unit_blank | 16 |
| missing_city | 14 |
| negative_balance | 14 |
| ledger_has_no_demand_rows | 11 |
| missing_address | 7 |
| active_ledger_has_no_receipt_rows | 3 |
| invalid_pan_format | 2 |
| balance_reconciliation_diff | 1 |
| invalid_email_format | 1 |
| missing_ledger_tab | 1 |
| summary_title_tower_mismatch | 1 |

The generated `crm_import_issues.csv` contains unit-level issue rows without publishing raw customer PII.

## Older Final Summary Cross-Check

The older final summary workbook had 360 units, while the five ledger summaries had 360 units. Unit set differences: 0 missing from old summary, 0 missing from ledger summaries. Status mismatches found: 21.

The five ledger workbooks should be treated as the source of truth for migration. The old combined summary is useful only as a reconciliation source.

## Recommended Migration Workflow

1. Load all workbook data into staging tables without overwriting source values.
2. Create canonical `Unit` rows from summary sheets and ledger tab names.
3. Import customer, co-applicant, booking, loan, charge, payment-plan, demand, receipt, status, and remark records.
4. Run validation rules and create `ImportIssue` rows.
5. Review high and medium issues in the CRM before marking migrated units as trusted.
6. Lock the Excel workbooks as migration evidence and make the CRM database the source of truth.

## Generated Artifacts

- `data/crm_audit_summary.json`
- `data/crm_import_map.json`
- `data/crm_entity_field_map.csv`
- `data/crm_import_issues.csv`
- `docs/crm-data-audit-report.md`
