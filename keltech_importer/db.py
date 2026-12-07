from __future__ import annotations

import json
from dataclasses import asdict
from datetime import date, datetime, time, timezone
from typing import Any

from .models import ImportIssue, ProjectData


def _require_psycopg():
    try:
        import psycopg
    except ModuleNotFoundError as exc:
        raise RuntimeError(
            "Database import requires psycopg. Install psycopg[binary] in the importer "
            "environment, then rerun with --database-url <SUPABASE_DATABASE_URL>."
        ) from exc
    return psycopg


def _json_default(value: Any) -> str:
    if isinstance(value, (date, datetime, time)):
        return value.isoformat()
    return str(value)


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, default=_json_default)


def load_project(project: ProjectData, issues: list[ImportIssue], database_url: str) -> dict[str, Any]:
    psycopg = _require_psycopg()
    started_at = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")

    with psycopg.connect(database_url) as conn:
        with conn.cursor() as cur:
            cur.execute("lock table public.units in share row exclusive mode")
            cur.execute("select exists (select 1 from public.units)")
            if cur.fetchone()[0]:
                raise RuntimeError(
                    "The ledger importer is for an initial load only. "
                    "Use a reconciled refresh for a database that already has units."
                )
            cur.execute(
                """
                insert into public.import_batches (status, source_system, metadata)
                values ('running', 'keltech_excel_ledgers', %s::jsonb)
                returning id
                """,
                (_json({"started_at": started_at, "mode": "database_import"}),),
            )
            import_batch_id = cur.fetchone()[0]

            for source in project.source_files:
                cur.execute(
                    """
                    insert into public.import_source_files (
                        import_batch_id, tower, source_file, expected_units,
                        summary_unit_count, ledger_unit_count, sheet_count,
                        summary_title, metadata
                    )
                    values (%s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb)
                    """,
                    (
                        import_batch_id,
                        source.tower,
                        source.source_file,
                        source.expected_units,
                        source.summary_unit_count,
                        source.ledger_unit_count,
                        source.sheet_count,
                        source.summary_title,
                        _json(asdict(source)),
                    ),
                )

            ledger_by_unit = project.ledger_by_unit()
            for unit in project.summary_units:
                ledger_unit = ledger_by_unit.get(unit.unit_id)
                cur.execute(
                    """
                    insert into public.units (
                        import_batch_id, unit_id, tower, floor_raw, raw_flat_no, unit_type_raw,
                        current_status_raw, status_bucket, funding_raw, funding_bucket,
                        area_bba_sq_ft, diff_area_sq_ft, super_area_sq_ft, price_psf,
                        total_due_with_tax, amount_received_with_tax, balance_amount,
                        bsp_due_pct, total_received_pct, broker_raw,
                        source_file, source_sheet, source_row
                    )
                    values (
                        %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                    )
                    on conflict (unit_id) do update set
                        import_batch_id = excluded.import_batch_id,
                        current_status_raw = excluded.current_status_raw,
                        status_bucket = excluded.status_bucket,
                        funding_raw = excluded.funding_raw,
                        funding_bucket = excluded.funding_bucket,
                        unit_type_raw = excluded.unit_type_raw,
                        total_due_with_tax = excluded.total_due_with_tax,
                        amount_received_with_tax = excluded.amount_received_with_tax,
                        balance_amount = excluded.balance_amount,
                        source_file = excluded.source_file,
                        source_sheet = excluded.source_sheet,
                        source_row = excluded.source_row
                    """,
                    (
                        import_batch_id,
                        unit.unit_id,
                        unit.tower,
                        unit.floor,
                        unit.raw_flat_no,
                        ledger_unit.unit_type if ledger_unit else None,
                        unit.status_raw,
                        unit.status_bucket,
                        unit.funding_raw,
                        unit.funding_bucket,
                        unit.area_bba,
                        unit.diff_area,
                        unit.super_area,
                        unit.price_psf,
                        unit.total_due,
                        unit.received,
                        unit.balance,
                        unit.bsp_due_pct,
                        unit.received_pct,
                        unit.broker_raw,
                        unit.source_file,
                        unit.source_sheet,
                        unit.source_row,
                    ),
                )

                if any([unit.name, unit.mobile, unit.email, unit.pan, unit.uid, unit.address, unit.city]):
                    cur.execute(
                        """
                        insert into public.customers (
                            import_batch_id, unit_id, name_raw, mobile_raw, email_raw,
                            pan_raw, uid_raw, address_raw, city_raw,
                            source_file, source_sheet, source_row
                        )
                        values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            import_batch_id,
                            unit.unit_id,
                            unit.name,
                            unit.mobile,
                            unit.email,
                            unit.pan,
                            unit.uid,
                            unit.address,
                            unit.city,
                            unit.source_file,
                            unit.source_sheet,
                            unit.source_row,
                        ),
                    )

                if any([unit.booking_date, unit.bba_date, unit.broker_raw]):
                    cur.execute(
                        """
                        insert into public.bookings (
                            import_batch_id, unit_id, booking_date, bba_date,
                            broker_raw, source_file, source_sheet, source_row
                        )
                        values (%s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            import_batch_id,
                            unit.unit_id,
                            unit.booking_date,
                            unit.bba_date,
                            unit.broker_raw,
                            unit.source_file,
                            unit.source_sheet,
                            unit.source_row,
                        ),
                    )

                if any([unit.funding_raw, unit.loan_branch, unit.loan_amount, unit.loan_date]):
                    cur.execute(
                        """
                        insert into public.loans (
                            import_batch_id, unit_id, funding_raw, funding_bucket,
                            loan_branch_raw, sanction_amount, sanction_date,
                            source_file, source_sheet, source_row
                        )
                        values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            import_batch_id,
                            unit.unit_id,
                            unit.funding_raw,
                            unit.funding_bucket,
                            unit.loan_branch,
                            unit.loan_amount,
                            unit.loan_date,
                            unit.source_file,
                            unit.source_sheet,
                            unit.source_row,
                        ),
                    )

                cur.execute(
                    """
                    insert into public.status_history (
                        import_batch_id, unit_id, status_raw, status_bucket,
                        status_source, source_file, source_sheet, source_row
                    )
                    values (%s, %s, %s, %s, 'summary', %s, %s, %s)
                    """,
                    (
                        import_batch_id,
                        unit.unit_id,
                        unit.status_raw,
                        unit.status_bucket,
                        unit.source_file,
                        unit.source_sheet,
                        unit.source_row,
                    ),
                )

            for ledger in project.ledger_units:
                if ledger.coapplicant_name:
                    cur.execute(
                        """
                        insert into public.co_applicants (
                            import_batch_id, unit_id, name_raw,
                            source_file, source_sheet
                        )
                        values (%s, %s, %s, %s, %s)
                        """,
                        (
                            import_batch_id,
                            ledger.unit_id,
                            ledger.coapplicant_name,
                            ledger.source_file,
                            ledger.raw_sheet_name,
                        ),
                    )
                cur.execute(
                    """
                    insert into public.status_history (
                        import_batch_id, unit_id, status_raw, status_bucket,
                        status_source, source_file, source_sheet
                    )
                    values (%s, %s, %s, %s, 'ledger', %s, %s)
                    """,
                    (
                        import_batch_id,
                        ledger.unit_id,
                        ledger.status_raw,
                        ledger.status_bucket,
                        ledger.source_file,
                        ledger.raw_sheet_name,
                    ),
                )

            for line in project.charge_lines:
                cur.execute(
                    """
                    insert into public.charge_lines (
                        import_batch_id, unit_id, sequence_no, charge_type_raw,
                        raw_values, source_file, source_sheet, source_row
                    )
                    values (%s, %s, %s, %s, %s::jsonb, %s, %s, %s)
                    """,
                    (
                        import_batch_id,
                        line.unit_id,
                        line.sequence_no,
                        line.charge_type_raw,
                        _json(line.raw_values),
                        line.source_file,
                        line.source_sheet,
                        line.source_row,
                    ),
                )

            for line in project.payment_plan_milestones:
                cur.execute(
                    """
                    insert into public.payment_plan_milestones (
                        import_batch_id, unit_id, sequence_no, milestone_raw,
                        milestone_bucket, due_percent, due_amount, raw_values,
                        source_file, source_sheet, source_row
                    )
                    values (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s)
                    """,
                    (
                        import_batch_id,
                        line.unit_id,
                        line.sequence_no,
                        line.milestone_raw,
                        line.milestone_bucket,
                        line.due_percent,
                        line.due_amount,
                        _json(line.raw_values),
                        line.source_file,
                        line.source_sheet,
                        line.source_row,
                    ),
                )

            for line in project.demand_lines:
                cur.execute(
                    """
                    insert into public.demand_lines (
                        import_batch_id, unit_id, sequence_no, section_raw,
                        demand_date, demand_amount, raw_values,
                        source_file, source_sheet, source_row
                    )
                    values (%s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s)
                    """,
                    (
                        import_batch_id,
                        line.unit_id,
                        line.sequence_no,
                        line.section_raw,
                        line.demand_date,
                        line.demand_amount,
                        _json(line.raw_values),
                        line.source_file,
                        line.source_sheet,
                        line.source_row,
                    ),
                )

            for line in project.receipt_lines:
                cur.execute(
                    """
                    insert into public.receipt_lines (
                        import_batch_id, unit_id, sequence_no, receipt_date,
                        debit_amount, credit_amount, raw_values,
                        source_file, source_sheet, source_row
                    )
                    values (%s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s)
                    """,
                    (
                        import_batch_id,
                        line.unit_id,
                        line.sequence_no,
                        line.receipt_date,
                        line.debit_amount,
                        line.credit_amount,
                        _json(line.raw_values),
                        line.source_file,
                        line.source_sheet,
                        line.source_row,
                    ),
                )

            for remark in project.office_remarks:
                cur.execute(
                    """
                    insert into public.office_remarks (
                        import_batch_id, unit_id, remark_text, remark_source,
                        print_date, source_file, source_sheet, source_row
                    )
                    values (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        import_batch_id,
                        remark.unit_id,
                        remark.remark_text,
                        remark.remark_source,
                        remark.print_date,
                        remark.source_file,
                        remark.source_sheet,
                        remark.source_row,
                    ),
                )

            for item in issues:
                cur.execute(
                    """
                    insert into public.import_issues (
                        import_batch_id, issue_type, severity, unit_id,
                        source_file, source_sheet, source_row, details,
                        recommended_action, raw_value
                    )
                    values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        import_batch_id,
                        item.issue_type,
                        item.severity,
                        item.unit_id,
                        item.source_file,
                        item.source_sheet,
                        item.source_row,
                        item.details,
                        item.recommended_action,
                        None if item.raw_value is None else str(item.raw_value),
                    ),
                )

            cur.execute(
                "update public.import_batches set status = 'completed', completed_at = now() where id = %s",
                (import_batch_id,),
            )

        conn.commit()

    return {
        "import_batch_id": str(import_batch_id),
        "summary_units": len(project.summary_units),
        "ledger_units": len(project.ledger_units),
        "issues": len(issues),
    }
