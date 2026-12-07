"""Prepare a private ledger snapshot for the release owner's refresh transaction."""

import argparse
import hashlib
import json
from dataclasses import asdict
from pathlib import Path

from .db import _json_default
from .parser import parse_project
from .validation import validate_project


def mapped(record, names):
    return {target: getattr(record, source) for target, source in names.items()}


def trace(record):
    return dict(unit_id=record.unit_id, source_file=record.source_file,
                source_sheet=record.source_sheet, source_row=getattr(record, "source_row", None))


def refresh_records(project, issues):
    summaries, ledgers = project.summary_by_unit(), project.ledger_by_unit()
    if (len(summaries) != len(project.summary_units)
            or len(ledgers) != len(project.ledger_units) or summaries.keys() != ledgers.keys()):
        raise ValueError("Summary and ledger unit IDs must be unique and match")

    records = {name: [] for name in (
        "units", "customers", "bookings", "loans", "co_applicants", "status_history",
        "charge_lines", "payment_plan_milestones", "demand_lines", "receipt_lines",
        "office_remarks", "import_issues", "import_source_files",
    )}
    contacts = {f"{name}_raw": name for name in ("name", "mobile", "email", "pan", "uid", "address", "city")}
    booking = {name: name for name in ("booking_date", "bba_date", "broker_raw")}
    loan = dict(funding_raw="funding_raw", funding_bucket="funding_bucket", loan_branch_raw="loan_branch",
                sanction_amount="loan_amount", sanction_date="loan_date")
    unit_fields = dict(
        tower="tower", floor_raw="floor", raw_flat_no="raw_flat_no", current_status_raw="status_raw",
        status_bucket="status_bucket", funding_raw="funding_raw", funding_bucket="funding_bucket",
        area_bba_sq_ft="area_bba", diff_area_sq_ft="diff_area", super_area_sq_ft="super_area",
        price_psf="price_psf", total_due_with_tax="total_due", amount_received_with_tax="received",
        balance_amount="balance", bsp_due_pct="bsp_due_pct", total_received_pct="received_pct",
        broker_raw="broker_raw",
    )
    for summary in summaries.values():
        ledger = ledgers[summary.unit_id]
        records["units"].append(trace(summary) | mapped(summary, unit_fields) | {"unit_type_raw": ledger.unit_type})
        for table, columns in (("customers", contacts), ("bookings", booking), ("loans", loan)):
            values = mapped(summary, columns)
            if any(value is not None and value != "Blank" for value in values.values()):
                records[table].append(trace(summary) | values)
        for source, row in (("summary", summary), ("ledger", ledger)):
            records["status_history"].append(
                trace(row) | dict(status_source=source, status_raw=row.status_raw, status_bucket=row.status_bucket)
            )
        if ledger.coapplicant_name:
            records["co_applicants"].append(trace(ledger) | {"name_raw": ledger.coapplicant_name})

    for table in ("charge_lines", "payment_plan_milestones", "demand_lines", "receipt_lines", "office_remarks"):
        records[table] = [asdict(row) for row in getattr(project, table)]
    for issue in issues:
        values = asdict(issue)
        if values["raw_value"] is not None:
            values["raw_value"] = str(values["raw_value"])
        records["import_issues"].append(values)
    records["import_source_files"] = [asdict(source) for source in project.source_files]
    return records


def build_snapshot(base_dir):
    project = parse_project(base_dir)
    records = refresh_records(project, validate_project(project))
    for source in records["import_source_files"]:
        with (base_dir / source["source_file"]).open("rb") as handle:
            source["file_sha256"] = hashlib.file_digest(handle, "sha256").hexdigest()
    return records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base_dir", type=Path)
    parser.add_argument("output", type=Path, help="Private JSON output in an ignored directory")
    args = parser.parse_args()
    records = build_snapshot(args.base_dir)
    args.output.write_text(json.dumps(records, default=_json_default, separators=(",", ":")), encoding="utf-8")
    print(json.dumps({table: len(rows) for table, rows in records.items()}))


if __name__ == "__main__":
    main()
