"""Build source-faithful, placeholder-only Keltech document templates."""

from __future__ import annotations

import argparse
import tempfile
import zipfile
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt
from lxml import etree


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "document-generator" / "templates"
PUBLIC_OUT = ROOT / "apps" / "crm-web" / "public" / "document-templates"


def replace_in_paragraph(paragraph, old: str, new: str) -> bool:
    """Replace text spanning runs while preserving surrounding run formatting."""
    changed = False
    if old in "".join(run.text for run in paragraph.runs):
        text = "".join(run.text for run in paragraph.runs)
        start = text.index(old)
        end = start + len(old)
        positions: list[tuple[int, int]] = []
        offset = 0
        for run in paragraph.runs:
            positions.append((offset, offset + len(run.text)))
            offset += len(run.text)
        first = next(i for i, (_, run_end) in enumerate(positions) if run_end > start)
        last = next(i for i, (run_start, _) in enumerate(positions) if run_start < end and positions[i][1] >= end)
        first_start = positions[first][0]
        last_start = positions[last][0]
        prefix = paragraph.runs[first].text[: start - first_start]
        suffix = paragraph.runs[last].text[end - last_start :]
        paragraph.runs[first].text = prefix + new + (suffix if first == last else "")
        if first != last:
            for index in range(first + 1, last):
                paragraph.runs[index].text = ""
            paragraph.runs[last].text = suffix
        changed = True
    return changed


def iter_paragraphs(doc: Document):
    yield from doc.paragraphs
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                yield from cell.paragraphs
    for section in doc.sections:
        yield from section.header.paragraphs
        yield from section.footer.paragraphs


def replace_everywhere(doc: Document, mapping: list[tuple[str, str]]) -> None:
    for paragraph in iter_paragraphs(doc):
        for old, new in mapping:
            replace_in_paragraph(paragraph, old, new)


def replace_cell(cell, value: str) -> None:
    paragraph = cell.paragraphs[0]
    old = paragraph.text
    if old:
        replace_in_paragraph(paragraph, old, value)
    else:
        paragraph.add_run(value)


def common_source_mapping(reminder: bool) -> list[tuple[str, str]]:
    address_1 = "R/o C2-002, Supertech Eco Village-1" if reminder else "Flat No. 104, Sarfabad"
    address_2 = "Sector 1, Bisrakh, Greater Noida, U.P. – 201 306" if reminder else "Sector 73, Noida, U.P. – 201 307"
    return [
        ("02-06-2026" if reminder else "15.10.2025", "{{issue_date}}"),
        ("MR. ATUL KUMAR", "{{customer_name}}"),
        (address_1, ("R/o " if reminder else "") + "{{customer_address_line_1}}"),
        (address_2, "{{customer_address_line_2}}"),
        ("9555209965", "{{customer_mobile}}"),
        ("Dear Sir,", "Dear {{salutation}},"),
        ("K-3/504", "{{unit_no}}"),
        ("Kumar Imperial Greens Project", "{{project_name}} Project"),
        ("Kumar Imperial Greens", "{{project_name}}"),
        ("Plot No. GH-01B, Sector-16, Noida Extn. Greater Noida (West), U.P.", "{{project_address}}"),
        ("90%", "{{due_pct}}"),
        ("Rs.27,94,194/-", "Rs.{{net_amount}}/-"),
        ("Rupees Twenty Seven Lakh Ninety Four Thousand One Hundred Ninety Four Only", "{{net_amount_words}}"),
        ("7 days", "{{payment_days}} days"),
        ("9811914750", "{{crm_phone}}"),
        ("Monika Kohli ", "{{signatory_name}}"),
        ("Asstt. Manager (CRM)", "{{signatory_role}}"),
        ("Mobile # {{crm_phone}}", "Mobile # {{signatory_phone}}"),
        ("Harish Katyal – Sr. Manager (CRM)", "{{signatory_name}} – {{signatory_role}}"),
    ]


def tokenise_table(doc: Document) -> None:
    table = doc.tables[0]
    row_tokens = {
        1: ("{{r1_pct}}", "{{r1_demand}}", "{{r1_sgst}}", "{{r1_cgst}}", "{{r1_total}}"),
        2: ("{{r2_pct}}", "{{r2_demand}}", "{{r2_sgst}}", "{{r2_cgst}}", "{{r2_total}}"),
        3: ("{{r3_pct}}", "{{r3_demand}}", "{{r3_sgst}}", "{{r3_cgst}}", "{{r3_total}}"),
        4: ("{{r4_pct}}", "{{r4_demand}}", "{{r4_sgst}}", "{{r4_cgst}}", "{{r4_total}}"),
        5: ("{{due_pct}}", "{{gross_demand}}", "{{gross_sgst}}", "{{gross_cgst}}", "{{gross_total}}"),
        6: ("", "{{received_base}}", "{{received_sgst}}", "{{received_cgst}}", "{{received_total}}"),
        7: ("{{credit1_pct}}", "{{credit1_base}}", "{{credit1_sgst}}", "{{credit1_cgst}}", "{{credit1_total}}"),
        8: ("{{credit2_pct}}", "{{credit2_base}}", "{{credit2_sgst}}", "{{credit2_cgst}}", "{{credit2_total}}"),
        9: ("{{due_pct}}", "{{net_base}}", "{{net_sgst}}", "{{net_cgst}}", "{{net_amount}}"),
    }
    for row_index, values in row_tokens.items():
        for column_index, value in enumerate(values, start=2):
            replace_cell(table.rows[row_index].cells[column_index], value)
    replace_in_paragraph(table.rows[7].cells[1].paragraphs[0], "06.12.2024", "{{credit1_date}}")
    replace_in_paragraph(table.rows[8].cells[1].paragraphs[0], "01.07.2025", "{{credit2_date}}")


def source_letter(source: Path, output: Path, reminder: bool) -> None:
    mapping = common_source_mapping(reminder)
    if reminder:
        mapping.append(("15.10.2025", "{{demand_letter_date}}"))
        mapping.append(("Reminder-1", "Reminder-{{reminder_no}}"))
    mapping.extend([
        ("Keltech Infrastructure Ltd.", "{{bank_company}}"),
        ("HDFC Bank Ltd. Ansal s Fortune Arcade, K Block, Sector 18, Noida – 201301, UP", "{{bank_branch}}"),
        ("HDFC Bank Ltd.", "{{bank_name}}"),
        ("050200113741969", "{{bank_account}}"),
        ("HDFC0000088", "{{bank_ifsc}}"),
        ("Kotak Mahindra Bank ", "{{bank_name}}"),
        ("3112859832", "{{bank_account}}"),
        ("KKBK0004590", "{{bank_ifsc}}"),
        ("I. P. Extension, Patparganj, Delhi-110092", "{{bank_branch}}"),
    ])
    with zipfile.ZipFile(source) as package:
        document_xml = package.read("word/document.xml")
    root = etree.fromstring(document_xml)
    namespace = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    for paragraph in root.xpath(".//w:p", namespaces=namespace):
        for old, new in mapping:
            xml_replace(paragraph, old, new, namespace)
    table = root.xpath(".//w:tbl", namespaces=namespace)[0]
    rows = table.xpath("./w:tr", namespaces=namespace)
    row_tokens = {
        1: ("{{r1_pct}}", "{{r1_demand}}", "{{r1_sgst}}", "{{r1_cgst}}", "{{r1_total}}"),
        2: ("{{r2_pct}}", "{{r2_demand}}", "{{r2_sgst}}", "{{r2_cgst}}", "{{r2_total}}"),
        3: ("{{r3_pct}}", "{{r3_demand}}", "{{r3_sgst}}", "{{r3_cgst}}", "{{r3_total}}"),
        4: ("{{r4_pct}}", "{{r4_demand}}", "{{r4_sgst}}", "{{r4_cgst}}", "{{r4_total}}"),
        5: ("{{due_pct}}", "{{gross_demand}}", "{{gross_sgst}}", "{{gross_cgst}}", "{{gross_total}}"),
        6: ("", "{{received_base}}", "{{received_sgst}}", "{{received_cgst}}", "{{received_total}}"),
        7: ("{{credit1_pct}}", "{{credit1_base}}", "{{credit1_sgst}}", "{{credit1_cgst}}", "{{credit1_total}}"),
        8: ("{{credit2_pct}}", "{{credit2_base}}", "{{credit2_sgst}}", "{{credit2_cgst}}", "{{credit2_total}}"),
        9: ("{{due_pct}}", "{{net_base}}", "{{net_sgst}}", "{{net_cgst}}", "{{net_amount}}"),
    }
    for row_index, values in row_tokens.items():
        cells = rows[row_index].xpath("./w:tc", namespaces=namespace)
        for column_index, value in enumerate(values, start=2):
            xml_set_text(cells[column_index], value, namespace)
    xml_replace(rows[7], "06.12.2024", "{{credit1_date}}", namespace)
    xml_replace(rows[8], "01.07.2025", "{{credit2_date}}", namespace)
    write_patched_docx(source, output, etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True))


def demand_letter_v2(source: Path, output: Path) -> None:
    """Version the demand table so row descriptions and GST labels can be autofilled."""
    with zipfile.ZipFile(source) as package:
        document_xml = package.read("word/document.xml")
    root = etree.fromstring(document_xml)
    namespace = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    table = root.xpath(".//w:tbl", namespaces=namespace)[0]
    rows = table.xpath("./w:tr", namespaces=namespace)

    header_cells = rows[0].xpath("./w:tc", namespaces=namespace)
    xml_replace(header_cells[4], "SGST@6%", "SGST@{{sgst_rate}}%", namespace)
    xml_replace(header_cells[5], "CGST@6%", "CGST@{{cgst_rate}}%", namespace)
    for row_index in range(1, 5):
        cells = rows[row_index].xpath("./w:tc", namespaces=namespace)
        xml_set_text(cells[1], f"{{{{r{row_index}_particular}}}}", namespace)
    xml_replace(rows[6], "amount received (5% GST)", "amount received ({{gst_rate}}% GST)", namespace)

    write_patched_docx(
        source,
        output,
        etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True),
    )


def xml_replace(element, old: str, new: str, namespace: dict[str, str]) -> bool:
    nodes = element.xpath(".//w:t", namespaces=namespace)
    text = "".join(node.text or "" for node in nodes)
    if old not in text:
        return False
    start, end = text.index(old), text.index(old) + len(old)
    offsets = []
    offset = 0
    for node in nodes:
        value = node.text or ""
        offsets.append((offset, offset + len(value)))
        offset += len(value)
    first = next(i for i, (_, node_end) in enumerate(offsets) if node_end > start)
    last = next(i for i, (node_start, node_end) in enumerate(offsets) if node_start < end <= node_end)
    first_start, last_start = offsets[first][0], offsets[last][0]
    prefix = (nodes[first].text or "")[: start - first_start]
    suffix = (nodes[last].text or "")[end - last_start :]
    nodes[first].text = prefix + new + (suffix if first == last else "")
    if first != last:
        for index in range(first + 1, last):
            nodes[index].text = ""
        nodes[last].text = suffix
    return True


def xml_set_text(element, value: str, namespace: dict[str, str]) -> None:
    nodes = element.xpath(".//w:t", namespaces=namespace)
    if not nodes:
        if not value:
            return
        raise ValueError("Expected a text node in source table cell")
    nodes[0].text = value
    for node in nodes[1:]:
        node.text = ""


def write_patched_docx(source: Path, output: Path, document_xml: bytes) -> None:
    with tempfile.NamedTemporaryFile(suffix=".docx", delete=False, dir=output.parent) as temporary:
        temporary_path = Path(temporary.name)
    try:
        with zipfile.ZipFile(source) as original, zipfile.ZipFile(temporary_path, "w") as patched:
            for item in original.infolist():
                payload = document_xml if item.filename == "word/document.xml" else original.read(item.filename)
                patched.writestr(item, payload)
        output.unlink(missing_ok=True)
        temporary_path.replace(output)
    finally:
        temporary_path.unlink(missing_ok=True)


def setup_letter() -> Document:
    doc = Document()
    section = doc.sections[0]
    section.page_width, section.page_height = Cm(21), Cm(29.7)
    section.top_margin, section.bottom_margin = Cm(1.5), Cm(1.2)
    section.left_margin = section.right_margin = Cm(1.75)
    normal = doc.styles["Normal"]
    normal.font.name, normal.font.size = "Arial", Pt(10)
    normal.paragraph_format.space_after = Pt(6)
    return doc


def add_bank_paragraphs(doc: Document) -> None:
    doc.add_paragraph("The payment may be remitted through NEFT/RTGS using the following bank details:")
    for label, token in [
        ("Company Name", "{{bank_company}}"), ("Bank Name", "{{bank_name}}"),
        ("Account No.", "{{bank_account}}"), ("IFS Code", "{{bank_ifsc}}"),
        ("Branch Address", "{{bank_branch}}"),
    ]:
        p = doc.add_paragraph()
        p.add_run(f"{label}\t: ").bold = True
        p.add_run(token)


def final_reminder(output: Path) -> None:
    doc = setup_letter()
    p = doc.add_paragraph("Date : {{issue_date}}")
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    doc.add_paragraph("{{customer_name}}").runs[0].bold = True
    doc.add_paragraph("R/o {{customer_address_line_1}}")
    doc.add_paragraph("{{customer_address_line_2}}")
    doc.add_paragraph("Mob. No. : {{customer_mobile}}")
    doc.add_paragraph("Dear {{salutation}},")
    p = doc.add_paragraph("Subject: Outstanding demand against booking of the Flat No. {{unit_no}} in {{project_name}}, situated at {{project_address}}")
    p.runs[0].bold = True
    p = doc.add_paragraph("Final Reminder: Outstanding Payment Due")
    p.runs[0].bold = True
    doc.add_paragraph("With reference to the above subject, this is to remind you that despite our Demand Letter dated {{demand_letter_date}} and subsequent Reminder Letters dated {{previous_reminder_dates}}, the outstanding payment in respect of your above-mentioned flat remains unpaid.")
    doc.add_paragraph("As per the terms and conditions of the executed Builder Buyer Agreement, you are required to make payments strictly in accordance with the construction-linked payment schedule. Your continued failure to clear the outstanding dues constitutes a default under the Agreement and is liable to attract the consequences stipulated therein.")
    doc.add_paragraph("As on the date of this letter, an amount of Rs. {{net_amount}}/- (Rupees {{net_amount_words}} Only) is outstanding and payable by you.")
    doc.add_paragraph("You are hereby called upon to remit the aforesaid outstanding amount within {{payment_days}} ({{payment_days_words}}) days from the date of issuance of this letter. In the event of your failure to comply within the stipulated period, the Company shall be constrained to initiate appropriate action as provided under the Builder Buyer Agreement, including but not limited to the levy of delayed payment interest and such other contractual remedies as may be available, without any further notice. All rights and remedies of the Company under the Agreement shall remain expressly reserved.")
    add_bank_paragraphs(doc)
    doc.add_paragraph("In case you have already remitted the above amount, kindly ignore this communication and share the payment details/transaction receipt with us for updating our records. Should you require any clarification regarding the outstanding demand, you may contact our Customer Relations Team at {{crm_phone}}.")
    doc.add_paragraph("Please treat this communication as the Final Reminder. You are advised to give this matter your immediate attention and ensure that the outstanding dues are cleared within the stipulated period to avoid any action under the terms of the Builder Buyer Agreement.")
    doc.add_paragraph("We look forward to your prompt compliance.")
    doc.add_paragraph("For Keltech Infrastructure Ltd.").runs[0].bold = True
    doc.add_paragraph("\nAuthorised Signatory\n{{signatory_name}}\n{{signatory_role}}")
    doc.core_properties.title = "Final Reminder template"
    doc.core_properties.comments = "Wording recovered from the supplied legacy document; legal approval pending."
    doc.save(output)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--demand-source", type=Path, default=Path.home() / "Downloads" / "Demand Letter - 90%_K3-504.docx")
    parser.add_argument("--reminder-source", type=Path, default=Path.home() / "Downloads" / "Reminder-1 agnst Demand Letter_90%_K3-504.docx")
    parser.add_argument("--upgrade-demand-v2-only", action="store_true")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    PUBLIC_OUT.mkdir(parents=True, exist_ok=True)
    if args.upgrade_demand_v2_only:
        demand_letter_v2(OUT / "demand-letter-template-v1.docx", OUT / "demand-letter-template-v2.docx")
        (PUBLIC_OUT / "demand-letter-template-v2.docx").write_bytes(
            (OUT / "demand-letter-template-v2.docx").read_bytes()
        )
        print(f"Built demand-letter-template-v2.docx in {OUT} and {PUBLIC_OUT}")
        return
    source_letter(args.demand_source, OUT / "demand-letter-template-v1.docx", False)
    demand_letter_v2(OUT / "demand-letter-template-v1.docx", OUT / "demand-letter-template-v2.docx")
    source_letter(args.reminder_source, OUT / "reminder-1-template-v1.docx", True)
    final_reminder(OUT / "final-reminder-template-v1.docx")
    (OUT / "payment-receipt-template-v1.docx").unlink(missing_ok=True)
    for filename in ("demand-letter-template-v1.docx", "demand-letter-template-v2.docx", "reminder-1-template-v1.docx", "final-reminder-template-v1.docx"):
        (PUBLIC_OUT / filename).write_bytes((OUT / filename).read_bytes())
    (PUBLIC_OUT / "payment-receipt-template-v1.docx").unlink(missing_ok=True)
    print(f"Built source-faithful letter templates in {OUT} and {PUBLIC_OUT}")


if __name__ == "__main__":
    main()
