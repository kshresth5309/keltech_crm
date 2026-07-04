from __future__ import annotations

import re
from collections import Counter

from .constants import CONTACT_FIELDS
from .models import ImportIssue, LedgerUnit, ProjectData, SummaryUnit


def issue(
    issues: list[ImportIssue],
    issue_type: str,
    severity: str,
    source_file: str,
    source_sheet: str | None = None,
    unit_id: str | None = None,
    source_row: int | None = None,
    details: str | None = None,
    recommended_action: str | None = None,
    raw_value=None,
) -> None:
    issues.append(
        ImportIssue(
            issue_type=issue_type,
            severity=severity,
            source_file=source_file,
            source_sheet=source_sheet,
            unit_id=unit_id,
            source_row=source_row,
            details=details,
            recommended_action=recommended_action,
            raw_value=raw_value,
        )
    )


def validate_summary_record(record: SummaryUnit, issues: list[ImportIssue]) -> None:
    if record.status_bucket in {
        "Special/Manual Review",
        "Cancellation/Surrender",
        "Legal/RERA/DRT",
        "Other/Manual Review",
    }:
        issue(
            issues,
            "status_requires_review",
            "medium",
            record.source_file,
            record.source_sheet,
            record.unit_id,
            record.source_row,
            f"Status '{record.status_raw}' normalized to '{record.status_bucket}'.",
            "Confirm final workflow bucket before migration.",
            record.status_raw,
        )

    for field in CONTACT_FIELDS:
        if getattr(record, field) is None and record.status_bucket != "Unsold":
            severity = "high" if record.status_bucket == "Active" and field in {"mobile", "email"} else "medium"
            issue(
                issues,
                f"missing_{field}",
                severity,
                record.source_file,
                record.source_sheet,
                record.unit_id,
                record.source_row,
                f"Missing {field} for non-unsold unit.",
                "Review source files or mark field intentionally unavailable.",
            )

    if record.email and "@" not in str(record.email):
        issue(
            issues,
            "invalid_email_format",
            "medium",
            record.source_file,
            record.source_sheet,
            record.unit_id,
            record.source_row,
            "Email field does not contain '@'.",
            "Correct before enabling email communication.",
            record.email,
        )

    if record.pan and not re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]$", str(record.pan).strip().upper()):
        issue(
            issues,
            "invalid_pan_format",
            "medium",
            record.source_file,
            record.source_sheet,
            record.unit_id,
            record.source_row,
            "PAN value does not match standard 10-character format.",
            "Verify PAN manually before using for compliance reports.",
            record.pan,
        )

    if record.mobile:
        digits = re.sub(r"\D", "", str(record.mobile))
        if len(digits) < 10:
            issue(
                issues,
                "invalid_mobile_format",
                "medium",
                record.source_file,
                record.source_sheet,
                record.unit_id,
                record.source_row,
                "Mobile field has fewer than 10 digits after cleanup.",
                "Verify contact number manually.",
                record.mobile,
            )

    if record.balance is not None and record.balance < -1:
        issue(
            issues,
            "negative_balance",
            "medium",
            record.source_file,
            record.source_sheet,
            record.unit_id,
            record.source_row,
            f"Balance is negative by {round(record.balance, 2)}.",
            "Review as possible overpayment, adjustment, or refund case.",
            record.balance,
        )


def validate_ledger_record(
    ledger: LedgerUnit,
    summary: SummaryUnit | None,
    issues: list[ImportIssue],
) -> None:
    if ledger.raw_sheet_name != ledger.unit_id:
        issue(
            issues,
            "sheet_name_normalized",
            "low",
            ledger.source_file,
            ledger.raw_sheet_name,
            ledger.unit_id,
            None,
            f"Ledger tab '{ledger.raw_sheet_name}' normalized to '{ledger.unit_id}'.",
            "Keep raw sheet name for traceability and import under canonical unit id.",
            ledger.raw_sheet_name,
        )

    if ledger.internal_unit_id and ledger.internal_unit_id != ledger.unit_id:
        issue(
            issues,
            "ledger_internal_unit_mismatch",
            "high",
            ledger.source_file,
            ledger.raw_sheet_name,
            ledger.unit_id,
            None,
            f"Ledger tab is '{ledger.raw_sheet_name}' but internal Unit No shows '{ledger.internal_unit_id_raw}'.",
            "Use tab name as source of truth and review copied-template cell.",
            ledger.internal_unit_id_raw,
        )
    if not ledger.internal_unit_id and summary and summary.status_bucket != "Unsold":
        issue(
            issues,
            "ledger_internal_unit_blank",
            "low",
            ledger.source_file,
            ledger.raw_sheet_name,
            ledger.unit_id,
            None,
            "Ledger internal Unit No cell is blank.",
            "Use tab name as source of truth.",
        )

    if summary:
        ledger_status = str(ledger.status_raw or "").strip()
        summary_status = str(summary.status_raw or "").strip()
        if ledger_status != summary_status:
            issue(
                issues,
                "status_mismatch_summary_vs_ledger",
                "high",
                ledger.source_file,
                ledger.raw_sheet_name,
                ledger.unit_id,
                None,
                f"Summary status '{summary_status}' differs from ledger status '{ledger_status}'.",
                "Review and choose final current status.",
            )

        compare_pairs = (
            ("total_due", summary.total_due, "demand_total", ledger.demand_total, "total_due_reconciliation_diff"),
            (
                "received",
                summary.received,
                "receipt_credit_total",
                ledger.receipt_credit_total,
                "received_reconciliation_diff",
            ),
            (
                "balance",
                summary.balance,
                "balance_as_on_date",
                ledger.balance_as_on_date,
                "balance_reconciliation_diff",
            ),
        )
        for summary_field, summary_value, ledger_field, ledger_value, issue_type in compare_pairs:
            if summary_value is None or ledger_value is None:
                continue
            diff = float(summary_value) - float(ledger_value)
            if abs(diff) > 2:
                issue(
                    issues,
                    issue_type,
                    "medium",
                    ledger.source_file,
                    ledger.raw_sheet_name,
                    ledger.unit_id,
                    None,
                    (
                        f"Summary {summary_field}={round(summary_value, 2)} differs from "
                        f"ledger {ledger_field}={round(ledger_value, 2)} by {round(diff, 2)}."
                    ),
                    "Reconcile demand/receipt rows before final migration.",
                )

    if ledger.status_bucket != "Unsold" and ledger.demand_line_count == 0:
        issue(
            issues,
            "ledger_has_no_demand_rows",
            "medium",
            ledger.source_file,
            ledger.raw_sheet_name,
            ledger.unit_id,
            None,
            "Non-unsold ledger has no detected demand rows.",
            "Review whether transactions are missing or stored in a nonstandard layout.",
        )
    if ledger.status_bucket == "Active" and ledger.receipt_line_count == 0:
        issue(
            issues,
            "active_ledger_has_no_receipt_rows",
            "medium",
            ledger.source_file,
            ledger.raw_sheet_name,
            ledger.unit_id,
            None,
            "Active ledger has no detected receipt rows.",
            "Review receipts before collections or customer communication.",
        )


def validate_project(project: ProjectData) -> list[ImportIssue]:
    issues: list[ImportIssue] = []

    for source in project.source_files:
        if source.summary_unit_count != source.expected_units:
            issue(
                issues,
                "summary_unit_count_mismatch",
                "high",
                source.source_file,
                "Summary",
                details=f"Expected {source.expected_units} units, found {source.summary_unit_count}.",
                recommended_action="Review summary row extraction and tower workbook completeness.",
            )
        if source.ledger_unit_count != source.expected_units:
            issue(
                issues,
                "ledger_unit_count_mismatch",
                "high",
                source.source_file,
                details=f"Expected {source.expected_units} normalized ledger tabs, found {source.ledger_unit_count}.",
                recommended_action="Review ledger sheet names and workbook completeness.",
            )
        if source.summary_title and source.tower not in source.summary_title:
            issue(
                issues,
                "summary_title_tower_mismatch",
                "low",
                source.source_file,
                "Summary",
                details=f"Summary title cell A2 is '{source.summary_title}'.",
                recommended_action="Ignore title for import; use workbook/tower config.",
                raw_value=source.summary_title,
            )

    summary_by_unit = project.summary_by_unit()
    ledger_by_unit = project.ledger_by_unit()

    summary_counts = Counter(unit.unit_id for unit in project.summary_units)
    ledger_counts = Counter(unit.unit_id for unit in project.ledger_units)

    for unit_id, count in summary_counts.items():
        if count > 1:
            unit = summary_by_unit[unit_id]
            issue(
                issues,
                "duplicate_summary_unit",
                "high",
                unit.source_file,
                unit.source_sheet,
                unit_id,
                unit.source_row,
                f"Summary unit appears {count} times after normalization.",
                "Resolve duplicate unit identifiers before import.",
            )

    for unit_id, count in ledger_counts.items():
        if count > 1:
            ledger = ledger_by_unit[unit_id]
            issue(
                issues,
                "duplicate_ledger_unit",
                "high",
                ledger.source_file,
                ledger.raw_sheet_name,
                unit_id,
                details=f"Ledger unit appears {count} times after normalization.",
                recommended_action="Resolve duplicate tab names before import.",
            )

    for unit_id in sorted(set(summary_by_unit) - set(ledger_by_unit)):
        unit = summary_by_unit[unit_id]
        issue(
            issues,
            "missing_ledger_tab",
            "high",
            unit.source_file,
            unit.source_sheet,
            unit_id,
            unit.source_row,
            f"{unit_id} appears in Summary but no matching normalized ledger tab exists.",
            "Create/recover ledger tab or mark unit as summary-only.",
        )

    for unit_id in sorted(set(ledger_by_unit) - set(summary_by_unit)):
        ledger = ledger_by_unit[unit_id]
        issue(
            issues,
            "extra_ledger_tab",
            "medium",
            ledger.source_file,
            ledger.raw_sheet_name,
            unit_id,
            details=f"{ledger.raw_sheet_name} exists as ledger tab but not in Summary.",
            recommended_action="Review whether this is a stale or missing summary row.",
        )

    for record in project.summary_units:
        validate_summary_record(record, issues)
    for ledger in project.ledger_units:
        validate_ledger_record(ledger, summary_by_unit.get(ledger.unit_id), issues)

    return issues
