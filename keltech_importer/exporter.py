from __future__ import annotations

import csv
import json
from collections import Counter
from dataclasses import asdict, is_dataclass
from pathlib import Path
from typing import Any, Iterable

from .models import ImportIssue, ProjectData


PII_FIELDS = {"name", "mobile", "email", "pan", "uid", "address", "office_remarks"}
PII_ISSUE_TOKENS = ("mobile", "email", "pan", "uid", "address")


def serializable(value: Any) -> Any:
    if is_dataclass(value):
        return asdict(value)
    if isinstance(value, dict):
        return {key: serializable(item) for key, item in value.items()}
    if isinstance(value, list):
        return [serializable(item) for item in value]
    return value


def mask_value(value: Any) -> Any:
    if value is None or value == "":
        return value
    text = str(value)
    if len(text) <= 4:
        return "***"
    return f"{text[:1]}***{text[-2:]}"


def mask_summary_unit(unit_dict: dict[str, Any]) -> dict[str, Any]:
    masked = dict(unit_dict)
    for field in PII_FIELDS:
        if field in masked:
            masked[field] = mask_value(masked[field])
    return masked


def mask_issue(issue_dict: dict[str, Any]) -> dict[str, Any]:
    masked = dict(issue_dict)
    issue_type = str(masked.get("issue_type") or "")
    if any(token in issue_type for token in PII_ISSUE_TOKENS):
        masked["raw_value"] = mask_value(masked.get("raw_value"))
    return masked


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(serializable(payload), indent=2, ensure_ascii=False), encoding="utf-8")


def write_csv(path: Path, rows: Iterable[dict[str, Any]], fieldnames: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            writer.writerow({field: row.get(field, "") for field in fieldnames})


def build_audit_summary(project: ProjectData, issues: list[ImportIssue]) -> dict[str, Any]:
    return {
        "summary_units": len(project.summary_units),
        "ledger_units": len(project.ledger_units),
        "summary_tower_counts": project.summary_tower_counts(),
        "ledger_tower_counts": project.ledger_tower_counts(),
        "charge_lines": len(project.charge_lines),
        "payment_plan_milestones": len(project.payment_plan_milestones),
        "demand_lines": len(project.demand_lines),
        "receipt_lines": len(project.receipt_lines),
        "office_remarks": len(project.office_remarks),
        "issues": len(issues),
        "issue_counts": Counter(issue.issue_type for issue in issues).most_common(),
        "issue_severity_counts": dict(Counter(issue.severity for issue in issues)),
        "source_files": project.source_files,
    }


def write_audit_outputs(project: ProjectData, issues: list[ImportIssue], output_dir: Path) -> dict[str, str]:
    output_dir.mkdir(parents=True, exist_ok=True)
    summary_path = output_dir / "audit_summary.json"
    issue_path = output_dir / "import_issues.csv"
    units_path = output_dir / "units_preview.csv"

    write_json(summary_path, build_audit_summary(project, issues))
    write_csv(
        issue_path,
        [mask_issue(issue.to_dict()) for issue in issues],
        [
            "issue_type",
            "severity",
            "source_file",
            "source_sheet",
            "unit_id",
            "source_row",
            "details",
            "recommended_action",
            "raw_value",
        ],
    )
    write_csv(
        units_path,
        [
            {
                "unit_id": unit.unit_id,
                "tower": unit.tower,
                "status_raw": unit.status_raw,
                "status_bucket": unit.status_bucket,
                "funding_raw": unit.funding_raw,
                "funding_bucket": unit.funding_bucket,
                "total_due": unit.total_due,
                "received": unit.received,
                "balance": unit.balance,
                "source_file": unit.source_file,
                "source_sheet": unit.source_sheet,
                "source_row": unit.source_row,
            }
            for unit in project.summary_units
        ],
        [
            "unit_id",
            "tower",
            "status_raw",
            "status_bucket",
            "funding_raw",
            "funding_bucket",
            "total_due",
            "received",
            "balance",
            "source_file",
            "source_sheet",
            "source_row",
        ],
    )
    return {
        "audit_summary": str(summary_path),
        "import_issues": str(issue_path),
        "units_preview": str(units_path),
    }


def write_dry_run_outputs(project: ProjectData, issues: list[ImportIssue], output_dir: Path) -> dict[str, str]:
    output_dir.mkdir(parents=True, exist_ok=True)
    preview_path = output_dir / "import_preview.json"
    issues_path = output_dir / "import_issues.csv"
    units_path = output_dir / "units.csv"
    ledgers_path = output_dir / "ledger_units.csv"
    demands_path = output_dir / "demand_lines_sample.csv"
    receipts_path = output_dir / "receipt_lines_sample.csv"

    write_json(
        preview_path,
        {
            "summary": build_audit_summary(project, issues),
            "records": {
                "source_files": project.source_files,
                "summary_units": [mask_summary_unit(asdict(unit)) for unit in project.summary_units],
                "ledger_units": project.ledger_units,
                "charge_line_count": len(project.charge_lines),
                "payment_plan_milestone_count": len(project.payment_plan_milestones),
                "demand_line_count": len(project.demand_lines),
                "receipt_line_count": len(project.receipt_lines),
                "office_remark_count": len(project.office_remarks),
            },
        },
    )
    write_csv(
        issues_path,
        [mask_issue(issue.to_dict()) for issue in issues],
        [
            "issue_type",
            "severity",
            "source_file",
            "source_sheet",
            "unit_id",
            "source_row",
            "details",
            "recommended_action",
            "raw_value",
        ],
    )
    write_csv(
        units_path,
        [mask_summary_unit(asdict(unit)) for unit in project.summary_units],
        list(asdict(project.summary_units[0]).keys()) if project.summary_units else [],
    )
    write_csv(
        ledgers_path,
        [asdict(unit) for unit in project.ledger_units],
        list(asdict(project.ledger_units[0]).keys()) if project.ledger_units else [],
    )
    write_csv(
        demands_path,
        [asdict(line) for line in project.demand_lines[:200]],
        list(asdict(project.demand_lines[0]).keys()) if project.demand_lines else [],
    )
    write_csv(
        receipts_path,
        [asdict(line) for line in project.receipt_lines[:200]],
        list(asdict(project.receipt_lines[0]).keys()) if project.receipt_lines else [],
    )
    return {
        "import_preview": str(preview_path),
        "import_issues": str(issues_path),
        "units": str(units_path),
        "ledger_units": str(ledgers_path),
        "demand_lines_sample": str(demands_path),
        "receipt_lines_sample": str(receipts_path),
    }
