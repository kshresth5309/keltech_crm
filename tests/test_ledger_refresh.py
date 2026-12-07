import unittest

from keltech_importer.models import LedgerUnit, ProjectData, SummaryUnit
from keltech_importer.refresh import refresh_records


class RefreshRecordsTests(unittest.TestCase):
    def test_refresh_carries_all_unit_fields_and_source_trace(self):
        summary = SummaryUnit(
            "K1-001", "K1", "updated.xlsm", "Summary", 5, "K1-001",
            status_raw="Unsold", super_area=1250, price_psf=4000,
        )
        ledger = LedgerUnit("K1-001", "K1", "updated.xlsm", "K1-001", "K1-001")
        records = refresh_records(ProjectData(summary_units=[summary], ledger_units=[ledger]), [])
        row, = records["units"]
        self.assertEqual((row["unit_id"], row["source_row"]), ("K1-001", 5))
        self.assertEqual((row["super_area_sq_ft"], row["price_psf"]), (1250, 4000))
        self.assertIsNone(row["balance_amount"])

    def test_refresh_rejects_duplicate_summary_unit(self):
        summary = SummaryUnit("K1-001", "K1", "updated.xlsm", "Summary", 5, "K1-001")
        ledger = LedgerUnit("K1-001", "K1", "updated.xlsm", "K1-001", "K1-001")
        with self.assertRaisesRegex(ValueError, "unique"):
            refresh_records(ProjectData(summary_units=[summary, summary], ledger_units=[ledger]), [])
