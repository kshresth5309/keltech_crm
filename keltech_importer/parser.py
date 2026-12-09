from __future__ import annotations

import warnings
import re
from collections import defaultdict
from dataclasses import replace
from datetime import date
from pathlib import Path
from typing import Any

from openpyxl import load_workbook

from .constants import LEDGER_FILES, SUMMARY_FIELD_LABELS, WorkbookConfig
from .models import (
    ChargeLine,
    DemandLine,
    LedgerUnit,
    OfficeRemark,
    PaymentPlanMilestone,
    ProjectData,
    ReceiptLine,
    SourceFile,
    SummaryUnit,
)
from .normalization import (
    as_date,
    as_number,
    clean,
    is_dateish,
    is_unit_sheet_name,
    normalize_funding,
    normalize_status,
    normalize_unit_id,
)


warnings.filterwarnings("ignore", category=UserWarning)

SUMMARY_HEADER_ALIASES = {
    "Current Status": "Unit Current Status",
    "Balance Amount": "Balance Due Amount",
    "BSP Due %": "BSP Due % (As per Payment Plan)",
    "Total Received %": "Total Received % Agast. BSP Due",
}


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


def extract_summary_rows(wb, source_file: str, tower: str) -> list[SummaryUnit]:
    ws = wb["Summary"]
    _, by_label = header_columns(ws)
    flat_col = first_col(by_label, "Flat No.")
    if flat_col is None:
        raise RuntimeError(f"{source_file}: Summary is missing the Flat No. column")
    for label, alias in SUMMARY_HEADER_ALIASES.items():
        if alias in by_label:
            by_label.setdefault(label, by_label[alias])
    rows: list[SummaryUnit] = []

    for row in range(5, ws.max_row + 1):
        flat = clean(ws.cell(row, flat_col).value)
        if flat is None:
            continue

        values: dict[str, Any] = {}
        for field_name, label in SUMMARY_FIELD_LABELS.items():
            raw = cell_by_label(ws, by_label, row, label)
            if field_name in {
                "loan_amount",
                "area_bba",
                "diff_area",
                "super_area",
                "price_psf",
                "total_due",
                "received",
                "balance",
                "bsp_due_pct",
                "received_pct",
            }:
                values[field_name] = as_number(raw)
            elif field_name in {"loan_date", "booking_date", "bba_date"}:
                values[field_name] = as_date(raw)
            else:
                values[field_name] = clean(raw)

        status_raw = values.get("status_raw")
        funding_raw = values.get("funding_raw")
        rows.append(
            SummaryUnit(
                unit_id=normalize_unit_id(flat),
                tower=tower,
                source_file=source_file,
                source_sheet="Summary",
                source_row=row,
                raw_flat_no=str(flat),
                floor=clean(ws.cell(row, 2).value),
                status_bucket=normalize_status(status_raw),
                funding_bucket=normalize_funding(funding_raw),
                **values,
            )
        )

    return rows


def section_type_from_header(ws, row: int) -> str | None:
    label = clean(ws.cell(row, 2).value)
    if isinstance(label, str):
        return label.strip()
    return None


def row_values(ws, row: int, start_col: int, end_col: int) -> dict[str, Any]:
    values: dict[str, Any] = {}
    for col in range(start_col, end_col + 1):
        value = clean(ws.cell(row, col).value)
        if value is not None:
            values[f"c{col}"] = value
    return values


def payment_plan_due_percent(ws, row: int, start_col: int, end_col: int) -> float | None:
    for col in range(start_col, end_col + 1):
        cell = ws.cell(row, col)
        value = clean(cell.value, zero_is_blank=False)
        if value is None:
            continue

        if isinstance(value, str):
            match = re.search(r"(-?\d+(?:\.\d+)?)\s*%", value)
            if match:
                return float(match.group(1))
            continue

        if isinstance(value, (int, float)) and not isinstance(value, bool):
            number_format = str(cell.number_format or "")
            if "%" not in number_format:
                continue
            number = float(value)
            return round(number * 100, 4) if abs(number) <= 1 else number

    return None


def payment_plan_due_amount(ws, row: int, start_col: int, end_col: int) -> float | None:
    for col in range(start_col, end_col + 1):
        cell = ws.cell(row, col)
        if "%" in str(cell.number_format or ""):
            continue
        amount = as_number(cell.value)
        if amount is not None and abs(amount) >= 1:
            return amount
    return None


def payment_plan_row_values(ws, row, end_col, plan_name, amount_columns):
    raw = row_values(ws, row, 1, end_col)
    if plan_name:
        raw["planName"] = plan_name
    for col in range(1, end_col + 1):
        value = ws.cell(row, col).value
        if isinstance(value, date):
            raw.setdefault("dueDate", as_date(value))
        if col > 1 and isinstance(value, str):
            text = value.strip()
            if re.search(r"\d\s*%\s*\+", text):
                raw["basisRaw"] = text
    for name, col in amount_columns.items():
        value = ws.cell(row, col).value
        amount = as_number(value)
        if amount is not None or value in (0, "0"):
            raw[name] = amount if amount is not None else 0
    return raw


def payment_plan_bucket(milestone: str) -> str | None:
    text = milestone.strip().lower()
    if "booking" in text:
        return "booking"
    if "agreement" in text or "signing" in text:
        return "agreement"
    if "superstructure" in text or "super structure" in text:
        return "superstructure"
    if "tile" in text:
        return "tile_work"
    if "painting" in text or "paiting" in text:
        return "painting"
    if "possession" in text:
        return "possession"
    if "roof slab" in text or "floor" in text:
        return "construction"
    if re.search(r"\b\d{4}\b", text):
        return "schedule_date"
    return None


def looks_like_payment_plan_row(ws, row: int, end_col: int, label: str | None) -> bool:
    if not label:
        return False
    lower = label.lower()
    if lower in {"payment plan", "installment", "particulars"}:
        return False

    if payment_plan_due_percent(ws, row, 2, end_col) is not None:
        return True
    if payment_plan_due_amount(ws, row, 2, end_col) is not None:
        return True

    return any(lower.startswith(prefix) for prefix in ("at", "within", "on", "upon", "start"))


def extract_unit_ledger(
    wb,
    source_file: str,
    tower: str,
    sheet_name: str,
) -> tuple[
    LedgerUnit,
    list[ChargeLine],
    list[PaymentPlanMilestone],
    list[DemandLine],
    list[ReceiptLine],
    list[OfficeRemark],
]:
    ws = wb[sheet_name]
    unit_id = normalize_unit_id(sheet_name)
    internal_raw = clean(ws.cell(9, 9).value)
    internal_unit_id = normalize_unit_id(internal_raw) if internal_raw else None
    status_raw = clean(ws.cell(19, 10).value) or clean(ws.cell(19, 9).value)
    funding_raw = clean(ws.cell(20, 10).value) or clean(ws.cell(20, 9).value)
    print_date = as_date(ws.cell(1, 2).value)

    ledger = LedgerUnit(
        unit_id=unit_id,
        tower=tower,
        source_file=source_file,
        raw_sheet_name=sheet_name,
        source_sheet=sheet_name,
        print_date=print_date,
        office_remarks_present=clean(ws.cell(2, 15).value) is not None,
        applicant_present=clean(ws.cell(8, 3).value) is not None,
        coapplicant_name=clean(ws.cell(16, 3).value),
        internal_unit_id_raw=internal_raw,
        internal_unit_id=internal_unit_id,
        booking_date=as_date(ws.cell(10, 9).value),
        agreement_date=as_date(ws.cell(12, 9).value),
        unit_type=clean(ws.cell(11, 9).value),
        broker_present=clean(ws.cell(13, 9).value) is not None,
        status_raw=status_raw,
        status_bucket=normalize_status(status_raw),
        funding_raw=funding_raw,
        funding_bucket=normalize_funding(funding_raw),
        branch_present=clean(ws.cell(21, 10).value) is not None,
        sanction_amount_present=as_number(ws.cell(22, 9).value) is not None,
        sanction_date_present=as_date(ws.cell(22, 10).value) is not None,
        area_bba=as_number(ws.cell(16, 10).value),
        new_area=as_number(ws.cell(17, 10).value),
        diff_area=as_number(ws.cell(18, 10).value),
        max_row=ws.max_row,
        max_col=ws.max_column,
    )

    charge_lines: list[ChargeLine] = []
    payment_plan_lines: list[PaymentPlanMilestone] = []
    demand_lines: list[DemandLine] = []
    receipt_lines: list[ReceiptLine] = []
    office_remarks: list[OfficeRemark] = []

    remark = clean(ws.cell(2, 15).value)
    if remark:
        office_remarks.append(
            OfficeRemark(
                unit_id=unit_id,
                tower=tower,
                source_file=source_file,
                source_sheet=sheet_name,
                source_row=2,
                remark_text=str(remark),
                remark_source="ledger",
                print_date=print_date,
            )
        )

    payment_plan_started = False
    payment_plan_name = None
    payment_plan_amount_columns = {}
    payment_plan_end_col = min(ws.max_column, 14)
    transaction_started = False
    current_section = None
    charge_types: list[str] = []
    transaction_sections: list[str] = []

    for row in range(1, ws.max_row + 1):
        first = clean(ws.cell(row, 1).value)

        if isinstance(first, str) and first == "Payment Plan":
            payment_plan_started = True
            payment_plan_name = clean(ws.cell(row, 3).value)
            payment_plan_amount_columns = {}
            continue
        if isinstance(first, str) and first.casefold() in {"demand as per payment plan", "date"}:
            payment_plan_started = False
        if isinstance(first, str) and first == "Charge Wise Transaction Detail":
            transaction_started = True
            payment_plan_started = False
            continue
        if isinstance(first, str) and "Balance As on Date" in first:
            ledger.balance_as_on_date = as_number(ws.cell(row, 3).value)

        if 24 <= row <= 36 and isinstance(first, str) and first.lower() != "charges":
            numeric_cells = [
                as_number(ws.cell(row, col).value) for col in range(2, min(ws.max_column, 14) + 1)
            ]
            if any(value is not None for value in numeric_cells):
                charge_types.append(first)
                charge_lines.append(
                    ChargeLine(
                        unit_id=unit_id,
                        tower=tower,
                        source_file=source_file,
                        source_sheet=sheet_name,
                        source_row=row,
                        sequence_no=len(charge_lines) + 1,
                        charge_type_raw=first,
                        raw_values=row_values(ws, row, 1, min(ws.max_column, 14)),
                    )
                )

        if payment_plan_started:
            if first is None or (isinstance(first, str) and first.casefold() in {"installment", "particulars"}):
                headers = {
                    str(ws.cell(row, col).value or "").strip().casefold(): col
                    for col in range(2, payment_plan_end_col + 1)
                }
                total_col = headers.get("total") or headers.get("total amount")
                if total_col and headers.get("bsp"):
                    payment_plan_amount_columns = {"totalAmount": total_col, "baseAmount": headers["bsp"]}
                    continue
            raw_values = payment_plan_row_values(
                ws, row, payment_plan_end_col, payment_plan_name, payment_plan_amount_columns
            )
            label = first if isinstance(first, str) else None
            if isinstance(first, date) or first is None:
                label = raw_values.get("dueDate")
            if looks_like_payment_plan_row(ws, row, payment_plan_end_col, label):
                due_amount = raw_values.get("totalAmount") if "totalAmount" in payment_plan_amount_columns else (
                    payment_plan_due_amount(ws, row, 2, payment_plan_end_col)
                )
                payment_plan_lines.append(
                    PaymentPlanMilestone(
                        unit_id=unit_id,
                        tower=tower,
                        source_file=source_file,
                        source_sheet=sheet_name,
                        source_row=row,
                        sequence_no=len(payment_plan_lines) + 1,
                        milestone_raw=label,
                        milestone_bucket=payment_plan_bucket(label),
                        due_percent=payment_plan_due_percent(ws, row, 2, payment_plan_end_col),
                        due_amount=due_amount,
                        raw_values=raw_values,
                    )
                )

        if transaction_started and isinstance(first, str) and first.lower() == "date":
            current_section = section_type_from_header(ws, row)
            if current_section and current_section not in transaction_sections:
                transaction_sections.append(current_section)
            continue

        if transaction_started:
            if current_section and is_dateish(ws.cell(row, 1).value):
                demand_values = [as_number(ws.cell(row, col).value) for col in range(2, 6)]
                if any(value is not None for value in demand_values):
                    amount = as_number(ws.cell(row, 5).value)
                    demand_lines.append(
                        DemandLine(
                            unit_id=unit_id,
                            tower=tower,
                            source_file=source_file,
                            source_sheet=sheet_name,
                            source_row=row,
                            sequence_no=len(demand_lines) + 1,
                            section_raw=current_section,
                            demand_date=as_date(ws.cell(row, 1).value),
                            demand_amount=amount,
                            raw_values=row_values(ws, row, 1, 5),
                        )
                    )
                    ledger.demand_total += amount or 0.0

            if is_dateish(ws.cell(row, 6).value):
                receipt_values = [as_number(ws.cell(row, col).value) for col in range(8, 11)]
                if any(value is not None for value in receipt_values):
                    debit_amount = as_number(ws.cell(row, 8).value)
                    credit_amount = as_number(ws.cell(row, 9).value)
                    receipt_lines.append(
                        ReceiptLine(
                            unit_id=unit_id,
                            tower=tower,
                            source_file=source_file,
                            source_sheet=sheet_name,
                            source_row=row,
                            sequence_no=len(receipt_lines) + 1,
                            receipt_date=as_date(ws.cell(row, 6).value),
                            debit_amount=debit_amount,
                            credit_amount=credit_amount,
                            raw_values=row_values(ws, row, 6, 10),
                        )
                    )
                    ledger.receipt_debit_total += debit_amount or 0.0
                    ledger.receipt_credit_total += credit_amount or 0.0

    ledger.charge_types = sorted(set(charge_types))
    ledger.charge_line_count = len(charge_lines)
    ledger.payment_plan_line_count = len(payment_plan_lines)
    ledger.demand_line_count = len(demand_lines)
    ledger.receipt_line_count = len(receipt_lines)
    ledger.transaction_sections = transaction_sections

    return ledger, charge_lines, payment_plan_lines, demand_lines, receipt_lines, office_remarks


def parse_workbook(base_dir: Path, config: WorkbookConfig) -> ProjectData:
    path = base_dir / config.filename
    if not path.exists():
        raise FileNotFoundError(f"Source workbook not found: {path}")

    wb = load_workbook(path, data_only=True, read_only=False, keep_vba=True)
    summary_rows = extract_summary_rows(wb, config.filename, config.tower)
    unit_sheets = [sheet for sheet in wb.sheetnames if is_unit_sheet_name(sheet)]

    project = ProjectData()
    project.source_files.append(
        SourceFile(
            tower=config.tower,
            source_file=config.filename,
            expected_units=config.expected_units,
            sheet_count=len(wb.sheetnames),
            summary_unit_count=len(summary_rows),
            ledger_unit_count=len({normalize_unit_id(sheet) for sheet in unit_sheets}),
            summary_title=clean(wb["Summary"].cell(2, 1).value) if "Summary" in wb.sheetnames else None,
        )
    )
    project.summary_units.extend(summary_rows)

    for summary in summary_rows:
        if summary.office_remarks:
            project.office_remarks.append(
                OfficeRemark(
                    unit_id=summary.unit_id,
                    tower=summary.tower,
                    source_file=summary.source_file,
                    source_sheet=summary.source_sheet,
                    source_row=summary.source_row,
                    remark_text=str(summary.office_remarks),
                    remark_source="summary",
                )
            )

    for sheet in unit_sheets:
        ledger, charges, milestones, demands, receipts, remarks = extract_unit_ledger(
            wb,
            config.filename,
            config.tower,
            sheet,
        )
        project.ledger_units.append(ledger)
        project.charge_lines.extend(charges)
        project.payment_plan_milestones.extend(milestones)
        project.demand_lines.extend(demands)
        project.receipt_lines.extend(receipts)
        project.office_remarks.extend(remarks)

    return project


def parse_project(base_dir: str | Path) -> ProjectData:
    base_path = Path(base_dir)
    combined = ProjectData()
    for config in LEDGER_FILES:
        if config.tower == "K1" and not (base_path / config.filename).is_file():
            config = replace(config, filename="1) K1_Customer Ledger_HCK_MF.xlsm")
        partial = parse_workbook(base_path, config)
        combined.source_files.extend(partial.source_files)
        combined.summary_units.extend(partial.summary_units)
        combined.ledger_units.extend(partial.ledger_units)
        combined.charge_lines.extend(partial.charge_lines)
        combined.payment_plan_milestones.extend(partial.payment_plan_milestones)
        combined.demand_lines.extend(partial.demand_lines)
        combined.receipt_lines.extend(partial.receipt_lines)
        combined.office_remarks.extend(partial.office_remarks)
    return combined
