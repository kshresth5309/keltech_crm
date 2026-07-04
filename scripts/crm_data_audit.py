"""Audit Keltech customer ledger workbooks for CRM migration planning.

The script reads the five tower ledger workbooks in this workspace, extracts
CRM-oriented aggregate metrics, identifies import issues, and writes:

- data/crm_audit_summary.json
- data/crm_import_issues.csv
- data/crm_entity_field_map.csv
- data/crm_import_map.json
- docs/crm-data-audit-report.md

It does not modify the source workbooks.
"""

from __future__ import annotations

import csv
import json
import re
import warnings
from collections import Counter, defaultdict
from datetime import datetime, date
from pathlib import Path
from typing import Any

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
from openpyxl.utils.datetime import from_excel


warnings.filterwarnings("ignore")


LEDGER_FILES = [
    {
        "tower": "K1",
        "filename": "1) K1_Customer Ledger_HCK_MF (1).xlsm",
        "expected_units": 104,
    },
    {
        "tower": "K2",
        "filename": "2) K2_Customer Ledger_HCK_MF.xlsm",
        "expected_units": 104,
    },
    {
        "tower": "K3",
        "filename": "3) K3_Customer Ledger_HCK_MF.xlsm",
        "expected_units": 76,
    },
    {
        "tower": "K4",
        "filename": "4) K4_Customer Ledger_HCK_MF.xlsm",
        "expected_units": 38,
    },
    {
        "tower": "K5",
        "filename": "5) K5_Customer Ledger_HCK_MF.xlsm",
        "expected_units": 38,
    },
]

OLD_SUMMARY_PATH = Path.home() / "Downloads" / "0) Final Summary K1 to K5.xlsx"

CONTACT_FIELDS = ["name", "mobile", "email", "pan", "uid", "address", "city"]
SUMMARY_COMPLETENESS_FIELDS = [
    "name",
    "mobile",
    "email",
    "pan",
    "uid",
    "address",
    "city",
    "status",
    "funding",
    "loan_branch",
    "loan_amount",
    "loan_date",
    "area_bba",
    "diff_area",
    "super_area",
    "booking_date",
    "bba_date",
    "broker",
    "price_psf",
    "total_due",
    "received",
    "balance",
    "remarks",
]


def clean(value: Any, *, zero_is_blank: bool = True) -> Any:
    """Normalize obvious spreadsheet blanks without changing real values."""
    if value is None:
        return None
    if isinstance(value, str):
        text = value.strip()
        if text == "" or (zero_is_blank and text == "0"):
            return None
        if text.startswith("#"):
            return None
        return text
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        if zero_is_blank and abs(float(value)) < 1e-9:
            return None
        return float(value)
    return value


def as_number(value: Any) -> float | None:
    value = clean(value)
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value)
    return None


def as_date(value: Any) -> str | None:
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        try:
            return from_excel(value).date().isoformat()
        except Exception:
            return None
    return None


def is_dateish(value: Any) -> bool:
    return as_date(value) is not None


def normalize_status(status: Any) -> str:
    if not status:
        return "Blank"
    text = str(status).strip().lower()
    if "unsold" in text:
        return "Unsold"
    if text.startswith("active"):
        return "Active"
    if "cancell" in text or "surren" in text:
        return "Cancellation/Surrender"
    if "legal" in text or "rera" in text or "drt" in text:
        return "Legal/RERA/DRT"
    if any(token in text for token in ["buy", "bayback", "gulla", "sale", "ots"]):
        return "Special/Manual Review"
    return "Other/Manual Review"


def normalize_funding(funding: Any) -> str:
    if not funding:
        return "Blank"
    text = str(funding).strip().lower()
    if "self" in text or "sealf" in text:
        return "Self Funding"
    bank_tokens = [
        "loan",
        "bank",
        "hdfc",
        "canara",
        "icici",
        "axis",
        "canfin",
        "indian",
        "sbi",
        "lichfl",
        "punjab",
        "maharashtra",
        "vijaya",
        "allahabad",
        "union",
        "piramal",
        "aadhar",
        "boi",
        "idbi",
        "federal",
        "canfin",
    ]
    if any(token in text for token in bank_tokens):
        return "Home Loan / Bank"
    return "Other/Manual Review"


def header_columns(ws, header_row: int = 4) -> tuple[dict[int, str], dict[str, list[int]]]:
    headers: dict[int, str] = {}
    by_label: dict[str, list[int]] = defaultdict(list)
    for col in range(1, ws.max_column + 1):
        raw = ws.cell(header_row, col).value
        if raw is None:
            continue
        label = str(raw).strip().replace("\n", " ")
        headers[col] = label
        by_label[label].append(col)
    return headers, by_label


def first_col(by_label: dict[str, list[int]], label: str) -> int | None:
    cols = by_label.get(label)
    return cols[0] if cols else None


def cell_by_label(ws, by_label: dict[str, list[int]], row: int, label: str) -> Any:
    col = first_col(by_label, label)
    if col is None:
        return None
    return ws.cell(row, col).value


def add_issue(
    issues: list[dict[str, Any]],
    issue_type: str,
    severity: str,
    source_file: str,
    source_sheet: str | None = None,
    unit_id: str | None = None,
    details: str | None = None,
    recommended_action: str | None = None,
) -> None:
    issues.append(
        {
            "issue_type": issue_type,
            "severity": severity,
            "source_file": source_file,
            "source_sheet": source_sheet or "",
            "unit_id": unit_id or "",
            "details": details or "",
            "recommended_action": recommended_action or "",
        }
    )


def extract_summary_rows(wb, source_file: str, tower: str) -> tuple[list[dict[str, Any]], dict[int, str]]:
    ws = wb["Summary"]
    headers, by_label = header_columns(ws)
    rows: list[dict[str, Any]] = []

    for row in range(5, ws.max_row + 1):
        flat = clean(ws.cell(row, 3).value)
        if flat is None:
            continue

        record = {
            "source_file": source_file,
            "source_sheet": "Summary",
            "source_row": row,
            "tower": tower,
            "flat": str(flat),
            "floor": clean(ws.cell(row, 2).value),
            "name": clean(cell_by_label(ws, by_label, row, "Name of allottee")),
            "mobile": clean(cell_by_label(ws, by_label, row, "Mobile No")),
            "email": clean(cell_by_label(ws, by_label, row, "Email ID")),
            "pan": clean(cell_by_label(ws, by_label, row, "PAN No")),
            "uid": clean(cell_by_label(ws, by_label, row, "UID")),
            "address": clean(cell_by_label(ws, by_label, row, "Address")),
            "city": clean(cell_by_label(ws, by_label, row, "City")),
            "status": clean(cell_by_label(ws, by_label, row, "Current Status")),
            "funding": clean(cell_by_label(ws, by_label, row, "Funding from Self / Home Loan")),
            "loan_branch": clean(cell_by_label(ws, by_label, row, "Home Loan Sanction Branch")),
            "loan_amount": as_number(cell_by_label(ws, by_label, row, "Home Loan Sanction Amount")),
            "loan_date": as_date(cell_by_label(ws, by_label, row, "Home Loan Sanction Date")),
            "area_bba": as_number(cell_by_label(ws, by_label, row, "Flat Area as per BBA (Sq. Ft.)")),
            "diff_area": as_number(cell_by_label(ws, by_label, row, "Diff Area")),
            "super_area": as_number(cell_by_label(ws, by_label, row, "Super Area")),
            "booking_date": as_date(cell_by_label(ws, by_label, row, "Date Of Booking")),
            "bba_date": as_date(cell_by_label(ws, by_label, row, "Date of BBA")),
            "broker": clean(cell_by_label(ws, by_label, row, "Broker Name")),
            "price_psf": as_number(cell_by_label(ws, by_label, row, "Price Per Sq. Ft.")),
            "total_due": as_number(cell_by_label(ws, by_label, row, "Total Amount Due with Tax")),
            "received": as_number(cell_by_label(ws, by_label, row, "Amount Received With Tax")),
            "balance": as_number(cell_by_label(ws, by_label, row, "Balance Amount")),
            "bsp_due_pct": as_number(cell_by_label(ws, by_label, row, "BSP Due %")),
            "received_pct": as_number(cell_by_label(ws, by_label, row, "Total Received %")),
            "remarks": clean(cell_by_label(ws, by_label, row, "Office Remarks")),
        }
        record["status_normalized"] = normalize_status(record["status"])
        record["funding_normalized"] = normalize_funding(record["funding"])
        rows.append(record)

    return rows, headers


def section_type_from_header(ws, row: int) -> str | None:
    label = clean(ws.cell(row, 2).value)
    if isinstance(label, str):
        return label.strip()
    return None


def extract_unit_ledger(wb, source_file: str, tower: str, sheet_name: str) -> dict[str, Any]:
    ws = wb[sheet_name]
    record: dict[str, Any] = {
        "source_file": source_file,
        "source_sheet": sheet_name,
        "tower": tower,
        "sheet_unit_id": sheet_name,
        "print_date": as_date(ws.cell(1, 2).value),
        "office_remarks_present": clean(ws.cell(2, 15).value) is not None,
        "applicant_present": clean(ws.cell(8, 3).value) is not None,
        "internal_unit_id": clean(ws.cell(9, 9).value),
        "booking_date": as_date(ws.cell(10, 9).value),
        "agreement_date": as_date(ws.cell(12, 9).value),
        "unit_type": clean(ws.cell(11, 9).value),
        "broker_present": clean(ws.cell(13, 9).value) is not None,
        "status": clean(ws.cell(19, 10).value) or clean(ws.cell(19, 9).value),
        "funding": clean(ws.cell(20, 10).value) or clean(ws.cell(20, 9).value),
        "branch_present": clean(ws.cell(21, 10).value) is not None,
        "sanction_amount_present": as_number(ws.cell(22, 9).value) is not None,
        "sanction_date_present": as_date(ws.cell(22, 10).value) is not None,
        "coapplicant_present": clean(ws.cell(16, 3).value) is not None,
        "area_bba": as_number(ws.cell(16, 10).value),
        "new_area": as_number(ws.cell(17, 10).value),
        "diff_area": as_number(ws.cell(18, 10).value),
        "charge_line_count": 0,
        "charge_types": [],
        "payment_plan_line_count": 0,
        "demand_line_count": 0,
        "receipt_line_count": 0,
        "demand_total": 0.0,
        "receipt_debit_total": 0.0,
        "receipt_credit_total": 0.0,
        "balance_as_on_date": None,
        "transaction_sections": [],
        "max_row": ws.max_row,
        "max_col": ws.max_column,
    }
    record["status_normalized"] = normalize_status(record["status"])
    record["funding_normalized"] = normalize_funding(record["funding"])

    payment_plan_started = False
    transaction_started = False
    current_section = None
    charge_types: list[str] = []
    transaction_sections: list[str] = []

    for row in range(1, ws.max_row + 1):
        first = clean(ws.cell(row, 1).value)

        if isinstance(first, str) and first == "Payment Plan":
            payment_plan_started = True
            continue
        if isinstance(first, str) and first == "Charge Wise Transaction Detail":
            transaction_started = True
            payment_plan_started = False
            continue
        if isinstance(first, str) and "Balance As on Date" in first:
            record["balance_as_on_date"] = as_number(ws.cell(row, 3).value)

        if 24 <= row <= 36 and isinstance(first, str) and first.lower() not in {"charges"}:
            numeric_cells = [as_number(ws.cell(row, col).value) for col in range(2, min(ws.max_column, 14) + 1)]
            if any(value is not None for value in numeric_cells):
                record["charge_line_count"] += 1
                charge_types.append(first)

        if payment_plan_started and isinstance(first, str):
            if re.match(r"^(At|Within|On|Upon|Start)", first.strip(), re.IGNORECASE):
                record["payment_plan_line_count"] += 1

        if transaction_started and isinstance(first, str) and first.lower() == "date":
            current_section = section_type_from_header(ws, row)
            if current_section and current_section not in transaction_sections:
                transaction_sections.append(current_section)
            continue

        if transaction_started:
            if current_section and is_dateish(ws.cell(row, 1).value):
                demand_values = [as_number(ws.cell(row, col).value) for col in range(2, 6)]
                if any(value is not None for value in demand_values):
                    record["demand_line_count"] += 1
                    record["demand_total"] += as_number(ws.cell(row, 5).value) or 0.0

            if is_dateish(ws.cell(row, 6).value):
                receipt_values = [as_number(ws.cell(row, col).value) for col in range(8, 11)]
                if any(value is not None for value in receipt_values):
                    record["receipt_line_count"] += 1
                    record["receipt_debit_total"] += as_number(ws.cell(row, 8).value) or 0.0
                    record["receipt_credit_total"] += as_number(ws.cell(row, 9).value) or 0.0

    record["charge_types"] = sorted(set(charge_types))
    record["transaction_sections"] = transaction_sections
    return record


def validate_summary_record(record: dict[str, Any], issues: list[dict[str, Any]]) -> None:
    source_file = record["source_file"]
    flat = record["flat"]
    status_norm = record["status_normalized"]

    if status_norm in {
        "Special/Manual Review",
        "Cancellation/Surrender",
        "Legal/RERA/DRT",
        "Other/Manual Review",
    }:
        add_issue(
            issues,
            "status_requires_review",
            "medium",
            source_file,
            "Summary",
            flat,
            f"Status '{record.get('status')}' normalized to '{status_norm}'.",
            "Confirm final workflow bucket before migration.",
        )

    for field in CONTACT_FIELDS:
        if record.get(field) is None and status_norm != "Unsold":
            severity = "high" if status_norm == "Active" and field in {"mobile", "email"} else "medium"
            add_issue(
                issues,
                f"missing_{field}",
                severity,
                source_file,
                "Summary",
                flat,
                f"Missing {field} for non-unsold unit.",
                "Review source files or mark field intentionally unavailable.",
            )

    email = record.get("email")
    if email and "@" not in str(email):
        add_issue(
            issues,
            "invalid_email_format",
            "medium",
            source_file,
            "Summary",
            flat,
            "Email field does not contain '@'.",
            "Correct before enabling email communication.",
        )

    pan = record.get("pan")
    if pan and not re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]$", str(pan).strip().upper()):
        add_issue(
            issues,
            "invalid_pan_format",
            "medium",
            source_file,
            "Summary",
            flat,
            "PAN value does not match standard 10-character format.",
            "Verify PAN manually before using for compliance reports.",
        )

    mobile = record.get("mobile")
    if mobile:
        digits = re.sub(r"\D", "", str(mobile))
        if len(digits) < 10:
            add_issue(
                issues,
                "invalid_mobile_format",
                "medium",
                source_file,
                "Summary",
                flat,
                "Mobile field has fewer than 10 digits after cleanup.",
                "Verify contact number manually.",
            )

    if record.get("balance") is not None and record["balance"] < -1:
        add_issue(
            issues,
            "negative_balance",
            "medium",
            source_file,
            "Summary",
            flat,
            f"Balance is negative by {round(record['balance'], 2)}.",
            "Review as possible overpayment, adjustment, or refund case.",
        )


def validate_ledger_record(
    ledger: dict[str, Any],
    summary_by_flat: dict[str, dict[str, Any]],
    issues: list[dict[str, Any]],
) -> None:
    source_file = ledger["source_file"]
    sheet = ledger["source_sheet"]
    summary = summary_by_flat.get(sheet)

    internal_unit = ledger.get("internal_unit_id")
    if internal_unit and str(internal_unit).strip().upper() != sheet.upper():
        add_issue(
            issues,
            "ledger_internal_unit_mismatch",
            "high",
            source_file,
            sheet,
            sheet,
            f"Ledger tab is '{sheet}' but internal Unit No shows '{internal_unit}'.",
            "Use tab name as source of truth and review copied-template cell.",
        )
    if not internal_unit and summary and summary.get("status_normalized") != "Unsold":
        add_issue(
            issues,
            "ledger_internal_unit_blank",
            "low",
            source_file,
            sheet,
            sheet,
            "Ledger internal Unit No cell is blank.",
            "Use tab name as source of truth.",
        )

    if summary:
        ledger_status = str(ledger.get("status") or "").strip()
        summary_status = str(summary.get("status") or "").strip()
        if ledger_status != summary_status:
            add_issue(
                issues,
                "status_mismatch_summary_vs_ledger",
                "high",
                source_file,
                sheet,
                sheet,
                f"Summary status '{summary_status}' differs from ledger status '{ledger_status}'.",
                "Review and choose final current status.",
            )

        compare_pairs = [
            ("total_due", "demand_total", "total_due_reconciliation_diff"),
            ("received", "receipt_credit_total", "received_reconciliation_diff"),
            ("balance", "balance_as_on_date", "balance_reconciliation_diff"),
        ]
        for summary_field, ledger_field, issue_type in compare_pairs:
            summary_value = summary.get(summary_field)
            ledger_value = ledger.get(ledger_field)
            if summary_value is None or ledger_value is None:
                continue
            diff = float(summary_value) - float(ledger_value)
            if abs(diff) > 2:
                add_issue(
                    issues,
                    issue_type,
                    "medium",
                    source_file,
                    sheet,
                    sheet,
                    (
                        f"Summary {summary_field}={round(summary_value, 2)} differs from "
                        f"ledger {ledger_field}={round(ledger_value, 2)} by {round(diff, 2)}."
                    ),
                    "Reconcile demand/receipt rows before final migration.",
                )

    if ledger["status_normalized"] != "Unsold" and ledger["demand_line_count"] == 0:
        add_issue(
            issues,
            "ledger_has_no_demand_rows",
            "medium",
            source_file,
            sheet,
            sheet,
            "Non-unsold ledger has no detected demand rows.",
            "Review ledger tab structure or missing payment data.",
        )
    if ledger["status_normalized"] == "Active" and ledger["receipt_line_count"] == 0:
        add_issue(
            issues,
            "active_ledger_has_no_receipt_rows",
            "medium",
            source_file,
            sheet,
            sheet,
            "Active ledger has no detected receipt rows.",
            "Review whether no payment has been received or receipt data is missing.",
        )


def summarize_records(
    file_overviews: list[dict[str, Any]],
    headers_by_tower: dict[str, dict[str, str]],
    summary_rows: list[dict[str, Any]],
    ledgers: list[dict[str, Any]],
    issues: list[dict[str, Any]],
    coverage: dict[str, Any],
    old_summary_cross_check: dict[str, Any] | None,
) -> dict[str, Any]:
    tower_counts = Counter(record["tower"] for record in summary_rows)
    status_exact = Counter(record.get("status") or "Blank" for record in summary_rows)
    status_norm = Counter(record["status_normalized"] for record in summary_rows)
    funding_exact = Counter(record.get("funding") or "Blank" for record in summary_rows)
    funding_norm = Counter(record["funding_normalized"] for record in summary_rows)
    issue_counts = Counter(issue["issue_type"] for issue in issues)
    issue_severity_counts = Counter(issue["severity"] for issue in issues)

    completeness = {}
    for field in SUMMARY_COMPLETENESS_FIELDS:
        filled = sum(1 for record in summary_rows if record.get(field) is not None)
        completeness[field] = {
            "filled": filled,
            "pct": round(filled / len(summary_rows) * 100, 1) if summary_rows else 0,
        }

    financial_sums = {}
    financial_counts = {}
    for field in [
        "loan_amount",
        "area_bba",
        "diff_area",
        "super_area",
        "price_psf",
        "total_due",
        "received",
        "balance",
    ]:
        values = [record[field] for record in summary_rows if record.get(field) is not None]
        financial_sums[field] = round(sum(values), 2)
        financial_counts[field] = len(values)

    ledger_aggregate = {
        "unit_sheets": len(ledgers),
        "unit_sheets_with_balance": sum(1 for ledger in ledgers if ledger["balance_as_on_date"] is not None),
        "unit_sheets_with_payment_plan": sum(1 for ledger in ledgers if ledger["payment_plan_line_count"] > 0),
        "unit_sheets_with_demand_rows": sum(1 for ledger in ledgers if ledger["demand_line_count"] > 0),
        "unit_sheets_with_receipt_rows": sum(1 for ledger in ledgers if ledger["receipt_line_count"] > 0),
        "total_payment_plan_lines": sum(ledger["payment_plan_line_count"] for ledger in ledgers),
        "total_demand_lines": sum(ledger["demand_line_count"] for ledger in ledgers),
        "total_receipt_lines": sum(ledger["receipt_line_count"] for ledger in ledgers),
        "total_demand_amount_from_unit_sheets": round(sum(ledger["demand_total"] for ledger in ledgers), 2),
        "total_receipt_credit_from_unit_sheets": round(
            sum(ledger["receipt_credit_total"] for ledger in ledgers), 2
        ),
        "unit_sheets_with_coapplicant": sum(1 for ledger in ledgers if ledger["coapplicant_present"]),
        "unit_sheets_with_loan_sanction": sum(
            1
            for ledger in ledgers
            if ledger["sanction_amount_present"] or ledger["sanction_date_present"]
        ),
        "balance_sum_from_unit_sheets": round(
            sum(ledger["balance_as_on_date"] for ledger in ledgers if ledger["balance_as_on_date"] is not None),
            2,
        ),
    }

    top_balance_ledgers = sorted(
        [ledger for ledger in ledgers if ledger["balance_as_on_date"] is not None],
        key=lambda ledger: ledger["balance_as_on_date"],
        reverse=True,
    )[:15]
    busiest_ledgers = sorted(
        ledgers,
        key=lambda ledger: ledger["demand_line_count"] + ledger["receipt_line_count"],
        reverse=True,
    )[:15]

    return {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "source_files": file_overviews,
        "headers_by_tower": headers_by_tower,
        "summary_aggregate": {
            "row_count": len(summary_rows),
            "unique_flats": len(set(record["flat"] for record in summary_rows)),
            "tower_counts": dict(tower_counts),
            "status_exact": status_exact.most_common(),
            "status_normalized": status_norm.most_common(),
            "funding_exact": funding_exact.most_common(),
            "funding_normalized": funding_norm.most_common(),
            "completeness": completeness,
            "financial_sums": financial_sums,
            "financial_counts": financial_counts,
        },
        "ledger_aggregate": ledger_aggregate,
        "coverage": coverage,
        "issue_counts": issue_counts.most_common(),
        "issue_severity_counts": dict(issue_severity_counts),
        "top_balance_unit_sheets": [
            {
                "tower": ledger["tower"],
                "sheet": ledger["source_sheet"],
                "status": ledger.get("status"),
                "balance": ledger["balance_as_on_date"],
                "demand_lines": ledger["demand_line_count"],
                "receipt_lines": ledger["receipt_line_count"],
                "payment_plan_lines": ledger["payment_plan_line_count"],
            }
            for ledger in top_balance_ledgers
        ],
        "busiest_ledger_sheets": [
            {
                "tower": ledger["tower"],
                "sheet": ledger["source_sheet"],
                "status": ledger.get("status"),
                "demand_lines": ledger["demand_line_count"],
                "receipt_lines": ledger["receipt_line_count"],
                "payment_plan_lines": ledger["payment_plan_line_count"],
                "balance": ledger["balance_as_on_date"],
            }
            for ledger in busiest_ledgers
        ],
        "old_summary_cross_check": old_summary_cross_check,
    }


def build_import_map() -> dict[str, Any]:
    def field(
        entity: str,
        name: str,
        data_type: str,
        source: str,
        classification: str,
        transform: str,
        required: bool = False,
        notes: str = "",
    ) -> dict[str, Any]:
        return {
            "entity": entity,
            "field": name,
            "data_type": data_type,
            "source": source,
            "classification": classification,
            "transform": transform,
            "required": required,
            "notes": notes,
        }

    entities: dict[str, list[dict[str, Any]]] = {
        "Unit": [
            field("Unit", "unit_id", "text", "Summary!Flat No. and ledger tab name", "direct_import", "trim, uppercase", True),
            field("Unit", "tower", "text", "Workbook/tower prefix", "direct_import", "derive from file or unit_id", True),
            field("Unit", "floor", "text", "Summary!Floor", "direct_import", "preserve G.F. as text", True),
            field("Unit", "unit_type", "text", "Ledger project section row 11", "normalize", "standardize labels such as 3BHK / 3BHK - Type 2"),
            field("Unit", "area_bba_sqft", "decimal", "Summary!Flat Area as per BBA", "direct_import", "numeric"),
            field("Unit", "super_area_sqft", "decimal", "Summary!Super Area / Ledger New Area", "direct_import", "numeric"),
            field("Unit", "diff_area_sqft", "decimal", "Summary!Diff Area / Ledger Diff Area", "direct_import", "numeric"),
            field("Unit", "current_status", "text", "Summary!Current Status and ledger Unit Status", "normalize", "map to CRM status bucket", True),
            field("Unit", "source_ledger_tab", "text", "Workbook sheet name", "direct_import", "store for audit trace", True),
        ],
        "Customer": [
            field("Customer", "customer_name", "text", "Summary!Name of allottee / ledger C8", "direct_import", "trim", True),
            field("Customer", "father_or_husband_name", "text", "Ledger C9", "direct_import", "trim"),
            field("Customer", "mobile", "text", "Summary!Mobile No / ledger C13", "normalize", "split multiple numbers into contact methods"),
            field("Customer", "email", "text", "Summary!Email ID / ledger C12", "normalize", "lowercase, validate format"),
            field("Customer", "pan", "text", "Summary!PAN No / ledger C14", "normalize", "uppercase, validate PAN format"),
            field("Customer", "uid", "text", "Summary!UID / ledger E14", "manual_review", "store only with restricted access"),
            field("Customer", "address", "text", "Summary!Address / ledger C10", "direct_import", "trim"),
            field("Customer", "city", "text", "Summary!City / ledger C11", "normalize", "standardize city/state spelling"),
        ],
        "CoApplicant": [
            field("CoApplicant", "customer_name", "text", "Ledger C16", "direct_import", "trim"),
            field("CoApplicant", "father_or_husband_name", "text", "Ledger C17", "direct_import", "trim"),
            field("CoApplicant", "address", "text", "Ledger C18", "direct_import", "trim"),
            field("CoApplicant", "city", "text", "Ledger C19", "normalize", "standardize city/state spelling"),
            field("CoApplicant", "email", "text", "Ledger C20", "normalize", "lowercase, validate format"),
            field("CoApplicant", "mobile", "text", "Ledger C21", "normalize", "split multiple numbers into contact methods"),
        ],
        "Booking": [
            field("Booking", "booking_date", "date", "Summary!Date Of Booking / ledger I10", "direct_import", "parse Excel serial/date"),
            field("Booking", "agreement_date", "date", "Summary!Date of BBA / ledger I12", "direct_import", "parse Excel serial/date"),
            field("Booking", "broker_name", "text", "Summary!Broker Name / ledger I13", "normalize", "standardize Direct/N/a/broker names"),
            field("Booking", "price_per_sqft", "decimal", "Summary!Price Per Sq. Ft. / charge BASIC rate", "direct_import", "numeric"),
        ],
        "Loan": [
            field("Loan", "funding_type", "text", "Summary!Funding from Self / Home Loan / ledger row 20", "normalize", "Self Funding vs Home Loan / Bank", True),
            field("Loan", "bank_or_lender", "text", "Funding field and ledger row 20", "normalize", "standardize lender names"),
            field("Loan", "sanction_branch", "text", "Summary!Home Loan Sanction Branch / ledger row 21", "direct_import", "trim"),
            field("Loan", "sanction_amount", "decimal", "Summary!Home Loan Sanction Amount / ledger row 22", "direct_import", "numeric"),
            field("Loan", "sanction_date", "date", "Summary!Home Loan Sanction Date / ledger row 22", "direct_import", "parse Excel serial/date"),
        ],
        "ChargeLine": [
            field("ChargeLine", "charge_type", "text", "Ledger Unit Charges Detail column A", "normalize", "map BASIC, PLC, IFMS, CLUB, lease rent, etc.", True),
            field("ChargeLine", "rate", "decimal", "Ledger Unit Charges Detail Rate column", "direct_import", "numeric"),
            field("ChargeLine", "cost", "decimal", "Ledger Unit Charges Detail Cost column", "direct_import", "numeric"),
            field("ChargeLine", "discount", "decimal", "Ledger Unit Charges Detail Discount column", "direct_import", "numeric"),
            field("ChargeLine", "net_amount", "decimal", "Ledger Unit Charges Detail Net column", "direct_import", "numeric"),
            field("ChargeLine", "diff_area_amount", "decimal", "Ledger Unit Charges Detail Diff Area column", "direct_import", "numeric"),
        ],
        "PaymentPlanMilestone": [
            field("PaymentPlanMilestone", "sequence_no", "integer", "Ledger Payment Plan row order", "derived", "increment per unit"),
            field("PaymentPlanMilestone", "milestone_name", "text", "Ledger Payment Plan milestone text", "normalize", "standardize construction milestone spelling", True),
            field("PaymentPlanMilestone", "percentage", "decimal", "Ledger Payment Plan percentage cell", "direct_import", "numeric where available"),
            field("PaymentPlanMilestone", "basis", "text", "Ledger Payment Plan basis text", "direct_import", "trim"),
            field("PaymentPlanMilestone", "amount", "decimal", "Ledger Payment Plan amount cell", "direct_import", "numeric"),
        ],
        "DemandLine": [
            field("DemandLine", "demand_date", "date", "Ledger transaction section column A", "direct_import", "parse Excel serial/date", True),
            field("DemandLine", "charge_section", "text", "Current transaction section header", "normalize", "BASIC, PLC, Lease Rent, Car Parking, Interest, Other"),
            field("DemandLine", "basic_or_charge_amount", "decimal", "Ledger transaction column B", "direct_import", "numeric"),
            field("DemandLine", "service_tax", "decimal", "Ledger transaction column C", "direct_import", "numeric"),
            field("DemandLine", "gst", "decimal", "Ledger transaction column D", "direct_import", "numeric"),
            field("DemandLine", "total", "decimal", "Ledger transaction column E", "direct_import", "numeric", True),
        ],
        "ReceiptLine": [
            field("ReceiptLine", "receipt_date", "date", "Ledger transaction section column F", "direct_import", "parse Excel serial/date", True),
            field("ReceiptLine", "mode_or_reference", "text", "Ledger transaction column G", "direct_import", "trim"),
            field("ReceiptLine", "debit", "decimal", "Ledger transaction column H", "direct_import", "numeric"),
            field("ReceiptLine", "credit", "decimal", "Ledger transaction column I", "direct_import", "numeric"),
            field("ReceiptLine", "running_total_received", "decimal", "Ledger transaction column J", "direct_import", "numeric"),
        ],
        "StatusHistory": [
            field("StatusHistory", "status_raw", "text", "Summary status / ledger row 19", "direct_import", "trim", True),
            field("StatusHistory", "status_bucket", "text", "Derived from status_raw", "normalize", "Active, Unsold, Legal/RERA/DRT, Cancellation/Surrender, Special/Manual Review"),
            field("StatusHistory", "source", "text", "Summary or ledger", "direct_import", "store source trace"),
        ],
        "OfficeRemark": [
            field("OfficeRemark", "remark_text", "text", "Summary!Office Remarks / ledger O2", "direct_import", "store with restricted role visibility"),
            field("OfficeRemark", "remark_source", "text", "Summary row or ledger tab", "direct_import", "store source trace"),
            field("OfficeRemark", "print_date", "date", "Ledger B1", "direct_import", "parse as source snapshot date"),
        ],
        "ImportIssue": [
            field("ImportIssue", "issue_type", "text", "Audit-generated issue", "derived", "categorize validation result", True),
            field("ImportIssue", "severity", "text", "Audit-generated issue", "derived", "high/medium/low", True),
            field("ImportIssue", "unit_id", "text", "Related unit", "derived", "link to Unit where applicable"),
            field("ImportIssue", "recommended_action", "text", "Audit-generated issue", "derived", "manual review instruction"),
        ],
    }

    return {
        "version": "1.0",
        "source_of_truth": "Five tower customer ledger .xlsm workbooks",
        "migration_policy": {
            "excel_role": "one_time_migration_source",
            "crm_role": "post_migration_source_of_truth",
            "pii_policy": "restrict PAN/UID/address/contact fields by role and audit all access",
            "unit_identifier_policy": "use ledger tab name / Summary Flat No. as canonical unit_id",
        },
        "global_transform_rules": [
            "Treat numeric/string zero values in descriptive fields as blanks.",
            "Parse Excel serial numbers and native date cells into ISO dates.",
            "Standardize statuses into workflow buckets while preserving raw status text.",
            "Standardize funding/lender names while preserving raw funding text.",
            "Create ImportIssue rows for missing contact data, status review, financial reconciliation differences, and ledger/template mismatches.",
            "Use source_file, source_sheet, and source_row on every imported record for audit traceability.",
        ],
        "entities": [{"name": name, "fields": fields} for name, fields in entities.items()],
    }


def flatten_import_map(import_map: dict[str, Any]) -> list[dict[str, Any]]:
    rows = []
    for entity in import_map["entities"]:
        for field_info in entity["fields"]:
            rows.append(field_info)
    return rows


def extract_old_summary_cross_check(current_summary_rows: list[dict[str, Any]]) -> dict[str, Any] | None:
    if not OLD_SUMMARY_PATH.exists():
        return None
    wb = load_workbook(OLD_SUMMARY_PATH, data_only=True, read_only=False)
    if "Search" not in wb.sheetnames:
        return {"path": str(OLD_SUMMARY_PATH), "error": "Search sheet not found"}
    ws = wb["Search"]
    old_by_flat: dict[str, str] = {}
    for row in range(15, ws.max_row + 1):
        flat = clean(ws.cell(row, 3).value)
        if flat:
            old_by_flat[str(flat).strip()] = str(clean(ws.cell(row, 12).value) or "")

    current_by_flat = {record["flat"]: str(record.get("status") or "") for record in current_summary_rows}
    old_set = set(old_by_flat)
    current_set = set(current_by_flat)
    mismatches = [
        {
            "unit_id": flat,
            "old_status": old_by_flat[flat],
            "ledger_status": current_by_flat[flat],
        }
        for flat in sorted(old_set & current_set)
        if old_by_flat[flat].strip() != current_by_flat[flat].strip()
    ]
    return {
        "path": str(OLD_SUMMARY_PATH),
        "old_summary_units": len(old_set),
        "ledger_summary_units": len(current_set),
        "missing_from_old_summary": sorted(current_set - old_set),
        "missing_from_ledger_summaries": sorted(old_set - current_set),
        "status_mismatch_count": len(mismatches),
        "sample_status_mismatches": mismatches[:20],
    }


def write_csv(path: Path, rows: list[dict[str, Any]], fieldnames: list[str]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            writer.writerow({name: row.get(name, "") for name in fieldnames})


def money(amount: float | int | None) -> str:
    if amount is None:
        return "n/a"
    return f"Rs. {amount:,.0f}"


def pct(value: float | int | None) -> str:
    if value is None:
        return "n/a"
    return f"{value:.1f}%"


def write_report(path: Path, audit: dict[str, Any]) -> None:
    summary = audit["summary_aggregate"]
    ledger = audit["ledger_aggregate"]
    coverage = audit["coverage"]
    completeness = summary["completeness"]
    financial = summary["financial_sums"]
    old_cross = audit.get("old_summary_cross_check")

    tower_rows = "\n".join(
        f"| {tower} | {count} | {coverage['by_tower'][tower]['unit_sheet_count']} | "
        f"{coverage['by_tower'][tower]['missing_ledger_tab_count']} | "
        f"{coverage['by_tower'][tower]['internal_unit_mismatch_count']} |"
        for tower, count in summary["tower_counts"].items()
    )
    status_rows = "\n".join(
        f"| {status} | {count} |" for status, count in summary["status_normalized"]
    )
    field_rows = "\n".join(
        f"| {field} | {stats['filled']} | {pct(stats['pct'])} |"
        for field, stats in completeness.items()
    )
    issue_rows = "\n".join(
        f"| {issue_type} | {count} |" for issue_type, count in audit["issue_counts"][:20]
    )
    top_balance_rows = "\n".join(
        f"| {item['sheet']} | {item['status']} | {money(item['balance'])} | "
        f"{item['demand_lines']} | {item['receipt_lines']} |"
        for item in audit["top_balance_unit_sheets"][:10]
    )

    cross_check_section = "The older final summary workbook was not available at the expected Downloads path."
    if old_cross:
        if "error" in old_cross:
            cross_check_section = f"Older final summary cross-check skipped: {old_cross['error']}."
        else:
            cross_check_section = (
                f"The older final summary workbook had {old_cross['old_summary_units']} units, "
                f"while the five ledger summaries had {old_cross['ledger_summary_units']} units. "
                f"Unit set differences: {len(old_cross['missing_from_old_summary'])} missing from old summary, "
                f"{len(old_cross['missing_from_ledger_summaries'])} missing from ledger summaries. "
                f"Status mismatches found: {old_cross['status_mismatch_count']}."
            )

    path.write_text(
        f"""# CRM-Oriented Data Audit Report

Generated: {audit['generated_at']}

## Executive Summary

The five tower customer ledger workbooks are strong enough to serve as the primary one-time migration source for a private internal CRM. They are materially better than the earlier combined summary workbook because each file contains both a tower-level `Summary` sheet and unit-level ledger tabs with customer metadata, charge schedules, payment plans, demand rows, receipt rows, balance-as-on-date, and office remarks.

The audit found {summary['row_count']} summary units and {summary['unique_flats']} unique flat numbers. The workbooks contain {ledger['unit_sheets']} detected unit ledger tabs. The expected CRM migration should use `Summary!Flat No.` and the ledger tab name as the canonical unit identifier.

## Source Coverage

| Tower | Summary Units | Ledger Tabs | Missing Tabs | Internal Unit Mismatches |
| --- | ---: | ---: | ---: | ---: |
{tower_rows}

Known coverage issues:

- `K2-1203A` appears in the K2 summary but does not have a matching unit ledger tab.
- Some ledger tabs contain copied-template internal unit labels that do not match the tab name. The importer should trust the tab name and preserve the mismatch as an `ImportIssue`.
- The K5 summary title still says `Inventory for K4 - Block`, which looks like a copied label and should not drive tower detection.

## Status And Inventory

| Normalized Status | Units |
| --- | ---: |
{status_rows}

The CRM should preserve the raw status text, but also assign every unit to a workflow bucket: `Active`, `Unsold`, `Legal/RERA/DRT`, `Cancellation/Surrender`, `Special/Manual Review`, or `Other/Manual Review`.

## Data Completeness

| Field | Filled Units | Completion |
| --- | ---: | ---: |
{field_rows}

The summary sheets are excellent for unit inventory and area fields, acceptable for finance fields, and incomplete for UID/contact information. Contact cleanup should be a first-class CRM onboarding workflow, not an afterthought.

## Financial Snapshot

- Total amount due with tax: {money(financial['total_due'])}
- Amount received with tax: {money(financial['received'])}
- Balance amount: {money(financial['balance'])}
- Home-loan sanction amount captured: {money(financial['loan_amount'])}
- Unit-ledger demand rows detected: {ledger['total_demand_lines']}
- Unit-ledger receipt rows detected: {ledger['total_receipt_lines']}
- Unit-ledger demand total: {money(ledger['total_demand_amount_from_unit_sheets'])}
- Unit-ledger receipt credit total: {money(ledger['total_receipt_credit_from_unit_sheets'])}
- Unit-ledger balance sum: {money(ledger['balance_sum_from_unit_sheets'])}

## Highest Balance Ledgers

| Unit | Status | Balance | Demand Rows | Receipt Rows |
| --- | --- | ---: | ---: | ---: |
{top_balance_rows}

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
{issue_rows}

The generated `crm_import_issues.csv` contains unit-level issue rows without publishing raw customer PII.

## Older Final Summary Cross-Check

{cross_check_section}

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
""",
        encoding="utf-8",
    )


def main() -> None:
    base_dir = Path.cwd()
    data_dir = base_dir / "data"
    docs_dir = base_dir / "docs"
    data_dir.mkdir(exist_ok=True)
    docs_dir.mkdir(exist_ok=True)

    file_overviews: list[dict[str, Any]] = []
    headers_by_tower: dict[str, dict[str, str]] = {}
    summary_rows: list[dict[str, Any]] = []
    ledgers: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []
    coverage = {"by_tower": {}, "missing_ledger_tabs": [], "extra_ledger_tabs": []}

    for config in LEDGER_FILES:
        tower = config["tower"]
        filename = config["filename"]
        workbook_path = base_dir / filename
        if not workbook_path.exists():
            add_issue(
                issues,
                "source_workbook_missing",
                "high",
                filename,
                details=f"{filename} was not found in workspace.",
                recommended_action="Place workbook in the CRM project folder and rerun audit.",
            )
            continue

        wb = load_workbook(workbook_path, data_only=True, read_only=False, keep_vba=True)
        unit_sheets = [sheet for sheet in wb.sheetnames if re.match(r"^K\d+-", sheet, re.IGNORECASE)]
        rows, headers = extract_summary_rows(wb, filename, tower)
        summary_rows.extend(rows)
        headers_by_tower[tower] = {get_column_letter(col): label for col, label in headers.items()}
        summary_flats = {record["flat"] for record in rows}
        missing_tabs = sorted(summary_flats - set(unit_sheets))
        extra_tabs = sorted(set(unit_sheets) - summary_flats)

        file_overviews.append(
            {
                "tower": tower,
                "filename": filename,
                "sheet_count": len(wb.sheetnames),
                "unit_sheet_count": len(unit_sheets),
                "summary_unit_count": len(rows),
                "expected_units": config["expected_units"],
                "summary_max_row": wb["Summary"].max_row if "Summary" in wb.sheetnames else None,
                "summary_max_col": wb["Summary"].max_column if "Summary" in wb.sheetnames else None,
                "summary_title": clean(wb["Summary"].cell(2, 1).value) if "Summary" in wb.sheetnames else None,
            }
        )

        if len(rows) != config["expected_units"]:
            add_issue(
                issues,
                "summary_unit_count_mismatch",
                "high",
                filename,
                "Summary",
                details=f"Expected {config['expected_units']} units, found {len(rows)}.",
                recommended_action="Review summary row extraction and tower workbook completeness.",
            )

        if (clean(wb["Summary"].cell(2, 1).value) or "").find(tower) == -1:
            add_issue(
                issues,
                "summary_title_tower_mismatch",
                "low",
                filename,
                "Summary",
                details=f"Summary title cell A2 is '{clean(wb['Summary'].cell(2, 1).value)}'.",
                recommended_action="Ignore title for import; use workbook/tower config.",
            )

        for missing in missing_tabs:
            coverage["missing_ledger_tabs"].append({"tower": tower, "unit_id": missing, "source_file": filename})
            add_issue(
                issues,
                "missing_ledger_tab",
                "high",
                filename,
                "Summary",
                missing,
                f"{missing} appears in Summary but no matching ledger tab exists.",
                "Create/recover ledger tab or mark unit as summary-only.",
            )
        for extra in extra_tabs:
            coverage["extra_ledger_tabs"].append({"tower": tower, "unit_id": extra, "source_file": filename})
            add_issue(
                issues,
                "extra_ledger_tab",
                "medium",
                filename,
                extra,
                extra,
                f"{extra} exists as ledger tab but not in Summary.",
                "Review whether this is a stale or missing summary row.",
            )

        summary_by_flat = {record["flat"]: record for record in rows}
        tower_ledgers = []
        for sheet in unit_sheets:
            ledger = extract_unit_ledger(wb, filename, tower, sheet)
            ledgers.append(ledger)
            tower_ledgers.append(ledger)
            validate_ledger_record(ledger, summary_by_flat, issues)

        for record in rows:
            validate_summary_record(record, issues)

        coverage["by_tower"][tower] = {
            "summary_unit_count": len(rows),
            "unit_sheet_count": len(unit_sheets),
            "missing_ledger_tab_count": len(missing_tabs),
            "extra_ledger_tab_count": len(extra_tabs),
            "internal_unit_mismatch_count": sum(
                1
                for ledger in tower_ledgers
                if ledger.get("internal_unit_id")
                and str(ledger["internal_unit_id"]).strip().upper() != ledger["source_sheet"].upper()
            ),
            "blank_internal_unit_count": sum(1 for ledger in tower_ledgers if not ledger.get("internal_unit_id")),
        }

    old_cross_check = extract_old_summary_cross_check(summary_rows)
    audit = summarize_records(
        file_overviews,
        headers_by_tower,
        summary_rows,
        ledgers,
        issues,
        coverage,
        old_cross_check,
    )
    import_map = build_import_map()

    (data_dir / "crm_audit_summary.json").write_text(
        json.dumps(audit, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    (data_dir / "crm_import_map.json").write_text(
        json.dumps(import_map, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    write_csv(
        data_dir / "crm_import_issues.csv",
        issues,
        [
            "issue_type",
            "severity",
            "source_file",
            "source_sheet",
            "unit_id",
            "details",
            "recommended_action",
        ],
    )
    write_csv(
        data_dir / "crm_entity_field_map.csv",
        flatten_import_map(import_map),
        [
            "entity",
            "field",
            "data_type",
            "source",
            "classification",
            "transform",
            "required",
            "notes",
        ],
    )
    write_report(docs_dir / "crm-data-audit-report.md", audit)

    print(
        json.dumps(
            {
                "summary_units": audit["summary_aggregate"]["row_count"],
                "unique_flats": audit["summary_aggregate"]["unique_flats"],
                "ledger_tabs": audit["ledger_aggregate"]["unit_sheets"],
                "issues": len(issues),
                "outputs": [
                    str(data_dir / "crm_audit_summary.json"),
                    str(data_dir / "crm_import_map.json"),
                    str(data_dir / "crm_entity_field_map.csv"),
                    str(data_dir / "crm_import_issues.csv"),
                    str(docs_dir / "crm-data-audit-report.md"),
                ],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
