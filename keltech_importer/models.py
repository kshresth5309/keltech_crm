from __future__ import annotations

from collections import Counter
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class SourceFile:
    tower: str
    source_file: str
    expected_units: int
    sheet_count: int
    summary_unit_count: int
    ledger_unit_count: int
    summary_title: str | None


@dataclass
class SummaryUnit:
    unit_id: str
    tower: str
    source_file: str
    source_sheet: str
    source_row: int
    raw_flat_no: str
    floor: Any = None
    name: Any = None
    mobile: Any = None
    email: Any = None
    pan: Any = None
    uid: Any = None
    address: Any = None
    city: Any = None
    status_raw: Any = None
    status_bucket: str = "Blank"
    funding_raw: Any = None
    funding_bucket: str = "Blank"
    loan_branch: Any = None
    loan_amount: float | None = None
    loan_date: str | None = None
    area_bba: float | None = None
    diff_area: float | None = None
    super_area: float | None = None
    booking_date: str | None = None
    bba_date: str | None = None
    broker_raw: Any = None
    price_psf: float | None = None
    total_due: float | None = None
    received: float | None = None
    balance: float | None = None
    bsp_due_pct: float | None = None
    received_pct: float | None = None
    office_remarks: Any = None


@dataclass
class LedgerUnit:
    unit_id: str
    tower: str
    source_file: str
    raw_sheet_name: str
    source_sheet: str
    print_date: str | None = None
    applicant_present: bool = False
    coapplicant_name: Any = None
    internal_unit_id_raw: Any = None
    internal_unit_id: str | None = None
    booking_date: str | None = None
    agreement_date: str | None = None
    unit_type: Any = None
    broker_present: bool = False
    status_raw: Any = None
    status_bucket: str = "Blank"
    funding_raw: Any = None
    funding_bucket: str = "Blank"
    branch_present: bool = False
    sanction_amount_present: bool = False
    sanction_date_present: bool = False
    area_bba: float | None = None
    new_area: float | None = None
    diff_area: float | None = None
    charge_line_count: int = 0
    charge_types: list[str] = field(default_factory=list)
    payment_plan_line_count: int = 0
    demand_line_count: int = 0
    receipt_line_count: int = 0
    demand_total: float = 0.0
    receipt_debit_total: float = 0.0
    receipt_credit_total: float = 0.0
    balance_as_on_date: float | None = None
    office_remarks_present: bool = False
    transaction_sections: list[str] = field(default_factory=list)
    max_row: int = 0
    max_col: int = 0


@dataclass
class ChargeLine:
    unit_id: str
    tower: str
    source_file: str
    source_sheet: str
    source_row: int
    sequence_no: int
    charge_type_raw: str
    raw_values: dict[str, Any]


@dataclass
class PaymentPlanMilestone:
    unit_id: str
    tower: str
    source_file: str
    source_sheet: str
    source_row: int
    sequence_no: int
    milestone_raw: str
    milestone_bucket: str | None
    due_percent: float | None
    due_amount: float | None
    raw_values: dict[str, Any]


@dataclass
class DemandLine:
    unit_id: str
    tower: str
    source_file: str
    source_sheet: str
    source_row: int
    sequence_no: int
    section_raw: str | None
    demand_date: str | None
    demand_amount: float | None
    raw_values: dict[str, Any]


@dataclass
class ReceiptLine:
    unit_id: str
    tower: str
    source_file: str
    source_sheet: str
    source_row: int
    sequence_no: int
    receipt_date: str | None
    debit_amount: float | None
    credit_amount: float | None
    raw_values: dict[str, Any]


@dataclass
class OfficeRemark:
    unit_id: str
    tower: str
    source_file: str
    source_sheet: str
    source_row: int | None
    remark_text: str
    remark_source: str
    print_date: str | None = None


@dataclass
class ImportIssue:
    issue_type: str
    severity: str
    source_file: str
    source_sheet: str | None = None
    unit_id: str | None = None
    source_row: int | None = None
    details: str | None = None
    recommended_action: str | None = None
    raw_value: Any = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ProjectData:
    source_files: list[SourceFile] = field(default_factory=list)
    summary_units: list[SummaryUnit] = field(default_factory=list)
    ledger_units: list[LedgerUnit] = field(default_factory=list)
    charge_lines: list[ChargeLine] = field(default_factory=list)
    payment_plan_milestones: list[PaymentPlanMilestone] = field(default_factory=list)
    demand_lines: list[DemandLine] = field(default_factory=list)
    receipt_lines: list[ReceiptLine] = field(default_factory=list)
    office_remarks: list[OfficeRemark] = field(default_factory=list)

    def summary_tower_counts(self) -> dict[str, int]:
        return dict(Counter(unit.tower for unit in self.summary_units))

    def ledger_tower_counts(self) -> dict[str, int]:
        return dict(Counter(unit.tower for unit in self.ledger_units))

    def summary_by_unit(self) -> dict[str, SummaryUnit]:
        return {unit.unit_id: unit for unit in self.summary_units}

    def ledger_by_unit(self) -> dict[str, LedgerUnit]:
        return {unit.unit_id: unit for unit in self.ledger_units}
