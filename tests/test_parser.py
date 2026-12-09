import unittest
from datetime import date
from pathlib import Path

from openpyxl import Workbook

from keltech_importer.constants import LEDGER_FILES
from keltech_importer.parser import extract_summary_rows
from keltech_importer.parser import extract_unit_ledger
from keltech_importer.parser import parse_project


BASE_DIR = Path(__file__).resolve().parents[1]


class ParserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not all((BASE_DIR / config.filename).exists() for config in LEDGER_FILES):
            raise unittest.SkipTest("Private source workbooks are not available in this environment")
        cls.project = parse_project(BASE_DIR)

    def test_summary_and_ledger_coverage(self):
        self.assertEqual(len(self.project.summary_units), 360)
        self.assertEqual(len(self.project.ledger_units), 360)
        self.assertEqual(
            self.project.summary_tower_counts(),
            {"K1": 104, "K2": 104, "K3": 76, "K4": 38, "K5": 38},
        )
        self.assertEqual(
            self.project.ledger_tower_counts(),
            {"K1": 104, "K2": 104, "K3": 76, "K4": 38, "K5": 38},
        )

    def test_k2_dot_sheet_normalizes_to_canonical_unit_id(self):
        units = {ledger.unit_id: ledger for ledger in self.project.ledger_units}
        self.assertIn("K2-1203A", units)
        self.assertEqual(units["K2-1203A"].raw_sheet_name, "K2.-1203A")

    def test_every_summary_unit_maps_to_a_normalized_ledger(self):
        summary_units = {unit.unit_id for unit in self.project.summary_units}
        ledger_units = {ledger.unit_id for ledger in self.project.ledger_units}
        self.assertEqual(summary_units - ledger_units, set())

    def test_k1_1003_payment_plan_matches_workbook_values(self):
        rows = [
            row
            for row in self.project.payment_plan_milestones
            if row.unit_id == "K1-1003" and 41 <= row.source_row <= 46
        ]

        self.assertEqual([row.due_percent for row in rows], [10, 50, 15, 10, 10, 5])
        self.assertEqual(
            [row.due_amount for row in rows],
            [596500, 2982500, 894750, 596500, 596500, 560350],
        )


class ParserUnitExtractionTests(unittest.TestCase):
    def test_payment_plan_preserves_dated_installments_and_original_terms(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "K1-1704"
        ws.append(["Payment Plan", None, "SPECIAL PAYMENT PLAN"])
        ws.append([date(2025, 8, 1), None, 0.2, "On BSP", None, None, 2480000])
        ws["C2"].number_format = "0%"
        ws.append([None, None, None, date(2025, 12, 1), 0.1, "Of Sales Price"])
        ws["E3"].number_format = "0%"
        ws.append(["On Intimation of possession", None, None, None, "5% + Other Charges", None, 658321])
        ws.append(["Charge Wise Transaction Detail"])

        _, _, rows, _, _, _ = extract_unit_ledger(wb, "ledger.xlsm", "K1", ws.title)
        self.assertEqual([r.source_row for r in rows], [2, 3, 4])
        self.assertEqual([r.due_amount for r in rows], [2480000, None, 658321])
        self.assertEqual([r.due_percent for r in rows], [20, 10, 5])
        self.assertEqual([r.raw_values.get("dueDate") for r in rows], ["2025-08-01", "2025-12-01", None])
        self.assertEqual(rows[0].milestone_bucket, "schedule_date")
        self.assertEqual(rows[2].raw_values["planName"], "SPECIAL PAYMENT PLAN")
        self.assertEqual(rows[2].raw_values["basisRaw"], "5% + Other Charges")

    def test_payment_plan_does_not_import_subsequent_demand_section(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "K2-1103"
        ws.append(["Payment Plan"])
        ws.append(["At Booking", None, "10%", None, 10000])
        ws.append(["Demand as per Payment Plan"])
        ws.append(["Date"])
        ws.append(["Balance", None, 25000])

        _, _, rows, _, _, _ = extract_unit_ledger(wb, "ledger.xlsm", "K2", ws.title)
        self.assertEqual([r.milestone_raw for r in rows], ["At Booking"])

    def test_payment_plan_uses_labelled_total_for_itemised_amounts(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "K4-402"
        ws.append(["Payment Plan"])
        ws.append([None] * 6 + ["BSP", "Others", "Total"])
        ws.append(["Within 30 Days of Booking + Lease Rent", None, None, "85%", None, None, 3050692.50, 143225, 3193917.50])
        ws.append(["On the offer of Possession + Others", None, None, "5%", None, None, 179452.50, 88700, 268152.50])

        _, _, rows, _, _, _ = extract_unit_ledger(wb, "ledger.xlsm", "K4", ws.title)
        self.assertEqual([r.due_amount for r in rows], [3193917.50, 268152.50])
        self.assertEqual(rows[0].raw_values["baseAmount"], 3050692.50)

    def test_updated_summary_uses_flat_number_and_current_status_headers(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "Summary"
        headers = [
            "S. No.", "Floor ", "Block", "Flat No.", "Sold / Unsold Status",
            "Unit Status", "Unit Current Status", "Balance Due Amount",
            "BSP Due % (As per Payment Plan)", "Total Received % Agast. BSP Due",
        ]
        data = [1, "12", "K1", "K1-1203A", "Sold", "Active", "Legal", 151, 0.8, 0.5]
        for col, header in enumerate(headers, start=1):
            ws.cell(4, col, header)
            ws.cell(5, col, data[col - 1])

        summary, = extract_summary_rows(wb, "updated.xlsm", "K1")
        self.assertEqual(
            (summary.unit_id, summary.floor, summary.status_raw, summary.balance,
             summary.bsp_due_pct, summary.received_pct),
            ("K1-1203A", "12", "Legal", 151, 0.8, 0.5),
        )

    def test_payment_plan_due_fields_are_parsed_from_ledger_rows(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "K2-301"
        ws.cell(39, 1, "Payment Plan")
        ws.cell(40, 1, "At the time of Booking")
        ws.cell(40, 4, 0.1)
        ws.cell(40, 4).number_format = "0%"
        ws.cell(40, 5, "Of Sales Price")
        ws.cell(40, 9, 1037100)

        _, _, milestones, _, _, _ = extract_unit_ledger(
            wb,
            source_file="ledger.xlsm",
            tower="K2",
            sheet_name="K2-301",
        )

        self.assertEqual(len(milestones), 1)
        self.assertEqual(milestones[0].milestone_bucket, "booking")
        self.assertEqual(milestones[0].due_percent, 10)
        self.assertEqual(milestones[0].due_amount, 1037100)
        self.assertEqual(milestones[0].raw_values["c4"], 0.1)
        self.assertEqual(milestones[0].raw_values["c9"], 1037100)

    def test_date_style_payment_plan_rows_are_not_dropped(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "K2-1203A"
        ws.cell(39, 1, "Payment Plan")
        ws.cell(41, 1, "First Week Of October 2014")
        ws.cell(41, 4, 0.1)
        ws.cell(41, 4).number_format = "0%"
        ws.cell(41, 5, "of Salaes Price")
        ws.cell(41, 9, 386810)

        _, _, milestones, _, _, _ = extract_unit_ledger(
            wb,
            source_file="ledger.xlsm",
            tower="K2",
            sheet_name="K2-1203A",
        )

        self.assertEqual(len(milestones), 1)
        self.assertEqual(milestones[0].milestone_raw, "First Week Of October 2014")
        self.assertEqual(milestones[0].milestone_bucket, "schedule_date")
        self.assertEqual(milestones[0].due_percent, 10)
        self.assertEqual(milestones[0].due_amount, 386810)

    def test_payment_plan_bucket_handles_workbook_spelling_variants(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "K2-501"
        ws.cell(39, 1, "Payment Plan")
        ws.cell(40, 1, "At the completion of Super Structure")
        ws.cell(40, 5, 0.15)
        ws.cell(40, 5).number_format = "0%"
        ws.cell(40, 7, 900000)
        ws.cell(41, 1, "At the Start of Paiting work")
        ws.cell(41, 5, 0.1)
        ws.cell(41, 5).number_format = "0%"
        ws.cell(41, 7, 600000)

        _, _, milestones, _, _, _ = extract_unit_ledger(
            wb,
            source_file="ledger.xlsm",
            tower="K2",
            sheet_name="K2-501",
        )

        self.assertEqual([row.milestone_bucket for row in milestones], ["superstructure", "painting"])


if __name__ == "__main__":
    unittest.main()
