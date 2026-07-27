import unittest
from pathlib import Path

from keltech_importer.constants import LEDGER_FILES
from keltech_importer.parser import parse_project
from keltech_importer.validation import validate_project


BASE_DIR = Path(__file__).resolve().parents[1]


class ValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not all((BASE_DIR / config.filename).exists() for config in LEDGER_FILES):
            raise unittest.SkipTest("Private source workbooks are not available in this environment")
        cls.project = parse_project(BASE_DIR)
        cls.issues = validate_project(cls.project)

    def test_k2_dot_sheet_is_normalization_issue_not_missing_ledger(self):
        normalized = [
            issue
            for issue in self.issues
            if issue.issue_type == "sheet_name_normalized" and issue.unit_id == "K2-1203A"
        ]
        missing = [
            issue
            for issue in self.issues
            if issue.issue_type == "missing_ledger_tab" and issue.unit_id == "K2-1203A"
        ]
        self.assertEqual(len(normalized), 1)
        self.assertEqual(missing, [])

    def test_expected_quality_issue_classes_are_generated(self):
        issue_types = {issue.issue_type for issue in self.issues}
        for expected in {
            "summary_title_tower_mismatch",
            "ledger_internal_unit_mismatch",
            "status_requires_review",
            "missing_mobile",
            "invalid_pan_format",
            "negative_balance",
            "total_due_reconciliation_diff",
            "received_reconciliation_diff",
        }:
            self.assertIn(expected, issue_types)


if __name__ == "__main__":
    unittest.main()
