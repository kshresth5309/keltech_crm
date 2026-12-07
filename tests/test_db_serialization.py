import json
import unittest
from datetime import date, datetime
from unittest.mock import patch

from keltech_importer.db import _json, load_project
from keltech_importer.models import LedgerUnit, PaymentPlanMilestone, ProjectData, SummaryUnit


class DatabaseSerializationTests(unittest.TestCase):
    def test_initial_import_refuses_populated_database_before_inserts(self):
        psycopg = FakePsycopg(has_units=True)
        with patch("keltech_importer.db._require_psycopg", return_value=psycopg):
            with self.assertRaisesRegex(RuntimeError, "initial load"):
                load_project(ProjectData(), [], "postgres://example")

        executions = psycopg.connection.cursor_instance.executions
        self.assertFalse(any("insert into" in sql.lower() for sql, _ in executions))

    def test_json_helper_serializes_excel_date_values_for_jsonb(self):
        payload = {
            "c1": datetime(2026, 7, 2, 10, 30, 0),
            "c2": date(2026, 7, 2),
            "c3": "kept as text",
        }

        encoded = _json(payload)

        self.assertEqual(
            json.loads(encoded),
            {
                "c1": "2026-07-02T10:30:00",
                "c2": "2026-07-02",
                "c3": "kept as text",
            },
        )

    def test_payment_plan_insert_writes_structured_due_fields(self):
        project = ProjectData()
        milestone = PaymentPlanMilestone(
            unit_id="K2-301",
            tower="K2",
            source_file="ledger.xlsm",
            source_sheet="K2-301",
            source_row=40,
            sequence_no=1,
            milestone_raw="At the time of Booking",
            milestone_bucket="booking",
            due_percent=10,
            due_amount=1037100,
            raw_values={"c1": "At the time of Booking", "c4": 0.1, "c9": 1037100},
        )
        project.payment_plan_milestones.append(milestone)
        psycopg = FakePsycopg()

        with patch("keltech_importer.db._require_psycopg", return_value=psycopg):
            load_project(project, [], "postgres://example")

        payment_plan_insert = next(
            sql
            for sql, _params in psycopg.connection.cursor_instance.executions
            if "insert into public.payment_plan_milestones" in sql
        )
        normalized = " ".join(payment_plan_insert.lower().split())
        self.assertIn("milestone_bucket", normalized)
        self.assertIn("due_percent", normalized)
        self.assertIn("due_amount", normalized)

    def test_unit_insert_uses_ledger_unit_type(self):
        project = ProjectData(
            summary_units=[
                SummaryUnit(
                    unit_id="K3-001", tower="K3", source_file="ledger.xlsm",
                    source_sheet="Summary", source_row=5, raw_flat_no="001",
                )
            ],
            ledger_units=[
                LedgerUnit(
                    unit_id="K3-001", tower="K3", source_file="ledger.xlsm",
                    raw_sheet_name="K3-001", source_sheet="K3-001", unit_type="3BHK - Type 2",
                )
            ],
        )
        psycopg = FakePsycopg()

        with patch("keltech_importer.db._require_psycopg", return_value=psycopg):
            load_project(project, [], "postgres://example")

        unit_insert = next(
            (sql, params)
            for sql, params in psycopg.connection.cursor_instance.executions
            if "insert into public.units" in sql
        )
        self.assertIn("unit_type_raw", " ".join(unit_insert[0].lower().split()))
        self.assertIn("3BHK - Type 2", unit_insert[1])


class FakePsycopg:
    def __init__(self, has_units=False):
        self.connection = FakeConnection(has_units)

    def connect(self, _database_url):
        return self.connection


class FakeConnection:
    def __init__(self, has_units):
        self.cursor_instance = FakeCursor(has_units)

    def __enter__(self):
        return self

    def __exit__(self, _exc_type, _exc, _tb):
        return False

    def cursor(self):
        return self.cursor_instance

    def commit(self):
        pass


class FakeCursor:
    def __init__(self, has_units):
        self.executions = []
        self.has_units = has_units

    def __enter__(self):
        return self

    def __exit__(self, _exc_type, _exc, _tb):
        return False

    def execute(self, sql, params=None):
        self.executions.append((sql, params))

    def fetchone(self):
        if "select exists" in self.executions[-1][0].lower():
            return (self.has_units,)
        return ["00000000-0000-0000-0000-000000000000"]


if __name__ == "__main__":
    unittest.main()
