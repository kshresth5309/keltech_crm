import hashlib
import unittest
import zipfile
from pathlib import Path

from docx import Document


BASE_DIR = Path(__file__).resolve().parents[1]
TEMPLATE_DIR = BASE_DIR / "docs" / "document-generator" / "templates"


def document_text(path: Path) -> str:
    document = Document(path)
    parts = [paragraph.text for paragraph in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            parts.extend(cell.text for cell in row.cells)
    for section in document.sections:
        parts.extend(paragraph.text for paragraph in section.header.paragraphs)
        parts.extend(paragraph.text for paragraph in section.footer.paragraphs)
    return "\n".join(parts)


class DocumentTemplateCandidateTests(unittest.TestCase):
    def test_templates_contain_no_example_customer_or_visible_editable_instruction(self):
        forbidden = ["ATUL KUMAR", "9555209965", "K-3/504", "27,94,194", "6179", "editable"]
        for path in TEMPLATE_DIR.glob("*.docx"):
            text = document_text(path).lower()
            for value in forbidden:
                self.assertNotIn(value.lower(), text, f"{value} leaked into {path.name}")

    def test_demand_and_reminder_retain_source_wording(self):
        demand = document_text(TEMPLATE_DIR / "demand-letter-template-v1.docx")
        reminder = document_text(TEMPLATE_DIR / "reminder-1-template-v1.docx")
        for phrase in [
            "This letter & mail is in reference to your booking of flat in our project",
            "We wish to inform you that {{due_pct}} payment of your flat has been due as per payment plan opted by you.",
            "Please note that cheque/ Bank draft to be issued in favor of",
            "We also arrange cheque pick up service from your assigned location",
            "Less : 7% GST Input Credit",
            "Net Demand (5-6-7-8)",
        ]:
            self.assertIn(phrase, demand)
        for phrase in [
            "We hereby remind you that {{due_pct}} payment of your flat had already been due",
            "was mailed and sent through speed post",
            "We are furnishing below the details of outstanding payment once again for your reference",
            "within a period of {{payment_days}} days from the date of this demand letter",
        ]:
            self.assertIn(phrase, reminder)

    def test_only_letter_templates_are_generated(self):
        self.assertEqual(
            {path.name for path in TEMPLATE_DIR.glob("*.docx")},
            {
                "demand-letter-template-v1.docx",
                "demand-letter-template-v2.docx",
                "reminder-1-template-v1.docx",
                "final-reminder-template-v1.docx",
                "final-reminder-template-v2.docx",
            },
        )
        self.assertFalse((TEMPLATE_DIR / "payment-receipt-template-v1.docx").exists())

    def test_demand_v2_uses_dynamic_milestone_and_gst_placeholders(self):
        current = document_text(TEMPLATE_DIR / "demand-letter-template-v2.docx")
        for placeholder in [
            "{{r1_particular}}", "{{r2_particular}}", "{{r3_particular}}", "{{r4_particular}}",
            "{{sgst_rate}}", "{{cgst_rate}}", "{{gst_rate}}",
        ]:
            self.assertIn(placeholder, current)
        self.assertNotIn("SGST@6%", current)
        self.assertNotIn("CGST@6%", current)

    def test_migration_checksums_match_candidate_files(self):
        migration = "\n".join(
            path.read_text(encoding="utf-8")
            for path in sorted((BASE_DIR / "supabase" / "migrations").glob("*.sql"))
        )
        for path in TEMPLATE_DIR.glob("*.docx"):
            checksum = hashlib.sha256(path.read_bytes()).hexdigest()
            self.assertIn(checksum, migration, f"Migration checksum is stale for {path.name}")

    def test_current_final_reminder_excludes_interest_but_preserves_source_version(self):
        source = document_text(TEMPLATE_DIR / "final-reminder-template-v1.docx").lower()
        current = document_text(TEMPLATE_DIR / "final-reminder-template-v2.docx").lower()
        self.assertIn("delayed payment interest", source)
        self.assertNotIn("interest", current)
        self.assertIn("all rights and remedies of the company", current)

    def test_docx_packages_are_valid_zip_archives(self):
        for path in TEMPLATE_DIR.glob("*.docx"):
            with zipfile.ZipFile(path) as package:
                self.assertIsNone(package.testzip(), path.name)
                self.assertIn("word/document.xml", package.namelist())


if __name__ == "__main__":
    unittest.main()
