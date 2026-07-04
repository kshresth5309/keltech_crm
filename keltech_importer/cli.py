from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from .db import load_project
from .exporter import build_audit_summary, serializable, write_audit_outputs, write_dry_run_outputs
from .parser import parse_project
from .validation import validate_project


def parse_and_validate(base_dir: Path):
    project = parse_project(base_dir)
    issues = validate_project(project)
    return project, issues


def audit_command(args: argparse.Namespace) -> int:
    project, issues = parse_and_validate(args.base_dir)
    outputs = write_audit_outputs(project, issues, args.output_dir)
    print(
        json.dumps(
            serializable({
                **build_audit_summary(project, issues),
                "outputs": outputs,
            }),
            indent=2,
        )
    )
    return 0


def import_command(args: argparse.Namespace) -> int:
    project, issues = parse_and_validate(args.base_dir)
    if args.dry_run:
        outputs = write_dry_run_outputs(project, issues, args.output_dir)
        print(
            json.dumps(
                serializable({
                    "mode": "dry_run",
                    **build_audit_summary(project, issues),
                    "outputs": outputs,
                }),
                indent=2,
            )
        )
        return 0

    database_url = args.database_url or os.environ.get("SUPABASE_DATABASE_URL")
    if not database_url:
        raise SystemExit(
            "import requires either --dry-run, --database-url <SUPABASE_DATABASE_URL>, "
            "or SUPABASE_DATABASE_URL in the environment"
        )

    result = load_project(project, issues, database_url)
    print(json.dumps(serializable({"mode": "database", **result}), indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m keltech_importer")
    parser.add_argument(
        "--base-dir",
        type=Path,
        default=Path.cwd(),
        help="Folder containing the five Keltech ledger workbooks.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    audit = subparsers.add_parser("audit", help="Parse ledgers and write audit output files.")
    audit.add_argument(
        "--output-dir",
        type=Path,
        default=Path("data") / "importer_audit",
        help="Output folder for audit files.",
    )
    audit.set_defaults(func=audit_command)

    import_parser = subparsers.add_parser("import", help="Dry-run or load parsed data into Postgres.")
    import_parser.add_argument("--dry-run", action="store_true", help="Write JSON/CSV previews without a database.")
    import_parser.add_argument(
        "--database-url",
        help="Supabase/Postgres database URL for server-side import. "
        "If omitted, SUPABASE_DATABASE_URL is read from the environment.",
    )
    import_parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("data") / "importer_dry_run",
        help="Output folder for dry-run files.",
    )
    import_parser.set_defaults(func=import_command)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except RuntimeError as exc:
        parser.exit(status=2, message=f"{exc}\n")
