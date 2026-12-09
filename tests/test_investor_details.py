import unittest
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory

from openpyxl import Workbook

from keltech_importer.investor_details import read_investor_workbook


class InvestorWorkbookTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "investors.xlsx"
        self.book = Workbook()
        self.book.active.title = "Summary"
        self.book.active.cell(5, 4, "ignored")
        for name in ("Tower-A", "Tower-B"):
            sheet = self.book.create_sheet(name)
            for col, value in {4: "Flat No.", 20: "Status", 21: "Investor Name", 22: "Net Payable (INR)"}.items():
                sheet.cell(4, col, value)

    def row(self, sheet, row, unit, status, name, amount):
        for col, value in zip((4, 20, 21, 22), (unit, status, name, amount)):
            self.book[sheet].cell(row, col, value)

    def test_preserves_blank_vs_zero_and_tracks_source(self):
        self.row("Tower-A", 5, " k2.-1203a ", " 0 | RC ", " Example Investor ", 1204.25)
        self.row("Tower-A", 6, "K2-1204A", 0, " ", 0)
        self.row("Tower-B", 5, "K4-1502", "OC", None, None)
        self.row("Tower-B", 7, None, None, None, 9999)
        self.book.save(self.path)
        first, zero, blank = read_investor_workbook(self.path)
        self.assertEqual(first.unit_id, "K2-1203A")
        self.assertEqual(first.investor_status_raw, "0 | RC")
        self.assertEqual(first.investor_name, "Example Investor")
        self.assertEqual(first.net_payable_inr, Decimal("1204.25"))
        self.assertEqual((first.source_file, first.source_sheet, first.source_row), ("investors.xlsx", "Tower-A", 5))
        self.assertEqual(len(first.source_sha256), 64)
        self.assertIsNone(zero.investor_status_raw)
        self.assertIsNone(zero.investor_name)
        self.assertEqual(zero.net_payable_inr, Decimal(0))
        self.assertIsNone(blank.net_payable_inr)

    def test_rejects_duplicate_flat_even_across_sheets(self):
        self.row("Tower-A", 5, "K1-0501", None, None, 1)
        self.row("Tower-B", 5, "K1-0501", None, None, None)
        self.book.save(self.path)
        with self.assertRaisesRegex(ValueError, "Duplicate flat"):
            read_investor_workbook(self.path)

    def test_rejects_uncached_payable_formula(self):
        self.row("Tower-A", 5, "K1-0501", None, None, "=1+1")
        self.book.save(self.path)
        with self.assertRaisesRegex(ValueError, "Uncached formula"):
            read_investor_workbook(self.path)

    def test_rejects_non_numeric_payable(self):
        self.row("Tower-A", 5, "K1-0501", None, None, "N/A")
        self.book.save(self.path)
        with self.assertRaisesRegex(ValueError, "Invalid payable"):
            read_investor_workbook(self.path)
