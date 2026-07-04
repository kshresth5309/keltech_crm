from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any

from openpyxl.utils.datetime import from_excel


UNIT_ID_RE = re.compile(r"^\s*(K\d+)\s*[\.\-_\s]*\s*(.+?)\s*$", re.IGNORECASE)


def clean(value: Any, *, zero_is_blank: bool = True) -> Any:
    """Normalize obvious spreadsheet blanks without changing meaningful values."""
    if value is None:
        return None
    if isinstance(value, str):
        text = value.strip()
        if text == "" or (zero_is_blank and text == "0"):
            return None
        if text.startswith("#"):
            return None
        return text
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        if zero_is_blank and abs(float(value)) < 1e-9:
            return None
        return float(value)
    return value


def as_number(value: Any) -> float | None:
    value = clean(value)
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value)
    if isinstance(value, str):
        text = value.replace(",", "").strip()
        try:
            return float(text)
        except ValueError:
            return None
    return None


def as_date(value: Any) -> str | None:
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        try:
            return from_excel(value).date().isoformat()
        except Exception:
            return None
    if isinstance(value, str):
        text = value.strip()
        for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d", "%d.%m.%Y"):
            try:
                return datetime.strptime(text, fmt).date().isoformat()
            except ValueError:
                continue
    return None


def is_dateish(value: Any) -> bool:
    return as_date(value) is not None


def normalize_unit_id(value: Any) -> str:
    """Return canonical unit ids like K2-1203A.

    Human-maintained workbook tabs sometimes have punctuation between the tower
    and flat number, for example K2.-1203A. The CRM should store that as
    K2-1203A while retaining the raw source sheet name separately.
    """
    value = clean(value, zero_is_blank=False)
    if value is None:
        return ""
    text = re.sub(r"\s+", "", str(value).strip().upper())
    match = UNIT_ID_RE.match(text)
    if not match:
        return text
    tower = match.group(1).upper()
    flat = match.group(2).upper().lstrip(".-_")
    flat = re.sub(r"[\s_]+", "", flat)
    return f"{tower}-{flat}"


def is_unit_sheet_name(sheet_name: str) -> bool:
    normalized = normalize_unit_id(sheet_name)
    return re.match(r"^K\d+-[A-Z0-9]+$", normalized) is not None


def normalize_status(status: Any) -> str:
    status = clean(status)
    if not status:
        return "Blank"
    text = str(status).strip().lower()
    if "unsold" in text:
        return "Unsold"
    if text.startswith("active"):
        return "Active"
    if "cancell" in text or "surren" in text:
        return "Cancellation/Surrender"
    if "legal" in text or "rera" in text or "drt" in text:
        return "Legal/RERA/DRT"
    if any(token in text for token in ("buy", "bayback", "gulla", "sale", "ots")):
        return "Special/Manual Review"
    return "Other/Manual Review"


def normalize_funding(funding: Any) -> str:
    funding = clean(funding)
    if not funding:
        return "Blank"
    text = str(funding).strip().lower()
    if "self" in text or "sealf" in text:
        return "Self Funding"
    bank_tokens = (
        "loan",
        "bank",
        "hdfc",
        "canara",
        "icici",
        "axis",
        "canfin",
        "indian",
        "sbi",
        "lichfl",
        "punjab",
        "maharashtra",
        "vijaya",
        "allahabad",
        "union",
        "piramal",
        "aadhar",
        "boi",
        "idbi",
        "federal",
        "tata capital",
        "dewan",
        "ubi",
    )
    if any(token in text for token in bank_tokens):
        return "Home Loan / Bank"
    return "Other/Manual Review"
