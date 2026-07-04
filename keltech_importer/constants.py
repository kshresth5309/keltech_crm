from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class WorkbookConfig:
    tower: str
    filename: str
    expected_units: int


LEDGER_FILES: tuple[WorkbookConfig, ...] = (
    WorkbookConfig("K1", "1) K1_Customer Ledger_HCK_MF (1).xlsm", 104),
    WorkbookConfig("K2", "2) K2_Customer Ledger_HCK_MF.xlsm", 104),
    WorkbookConfig("K3", "3) K3_Customer Ledger_HCK_MF.xlsm", 76),
    WorkbookConfig("K4", "4) K4_Customer Ledger_HCK_MF.xlsm", 38),
    WorkbookConfig("K5", "5) K5_Customer Ledger_HCK_MF.xlsm", 38),
)

EXPECTED_TOWER_COUNTS = {config.tower: config.expected_units for config in LEDGER_FILES}

CONTACT_FIELDS = ("name", "mobile", "email", "pan", "uid", "address", "city")

SUMMARY_FIELD_LABELS = {
    "name": "Name of allottee",
    "mobile": "Mobile No",
    "email": "Email ID",
    "pan": "PAN No",
    "uid": "UID",
    "address": "Address",
    "city": "City",
    "status_raw": "Current Status",
    "funding_raw": "Funding from Self / Home Loan",
    "loan_branch": "Home Loan Sanction Branch",
    "loan_amount": "Home Loan Sanction Amount",
    "loan_date": "Home Loan Sanction Date",
    "area_bba": "Flat Area as per BBA (Sq. Ft.)",
    "diff_area": "Diff Area",
    "super_area": "Super Area",
    "booking_date": "Date Of Booking",
    "bba_date": "Date of BBA",
    "broker_raw": "Broker Name",
    "price_psf": "Price Per Sq. Ft.",
    "total_due": "Total Amount Due with Tax",
    "received": "Amount Received With Tax",
    "balance": "Balance Amount",
    "bsp_due_pct": "BSP Due %",
    "received_pct": "Total Received %",
    "office_remarks": "Office Remarks",
}
