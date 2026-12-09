"""Read or reconcile a private workbook of per-flat investor allocations."""

import argparse
import hashlib
import os
import re
from dataclasses import astuple, dataclass
from decimal import Decimal, InvalidOperation
from io import BytesIO
from pathlib import Path

from openpyxl import load_workbook

from .normalization import normalize_unit_id

HEADERS = {4: "Flat No.", 20: "Status", 21: "Investor Name", 22: "Net Payable (INR)"}
SHEETS = ("Tower-A", "Tower-B")
UNIT_ID = re.compile(r"K[1-5]-\d{3,4}[A-Z]?")


@dataclass(frozen=True)
class InvestorDetails:
    unit_id: str
    investor_name: str | None
    investor_status_raw: str | None
    net_payable_inr: Decimal | None
    source_file: str
    source_sheet: str
    source_row: int
    source_sha256: str


def _text(value):
    if value is None:
        return None
    return str(value).strip() or None


def _payable(value, location):
    if _text(value) is None:
        return None
    try:
        amount = Decimal(str(value).strip())
        if not amount.is_finite() or abs(amount) >= Decimal("1000000000000") or amount != amount.quantize(Decimal("0.01")):
            raise InvalidOperation()
        return amount
    except InvalidOperation:
        raise ValueError(f"Invalid payable at {location}.") from None


def read_investor_workbook(path: Path) -> list[InvestorDetails]:
    contents = path.read_bytes()
    digest = hashlib.sha256(contents).hexdigest()
    book = load_workbook(BytesIO(contents), read_only=True, data_only=True, keep_links=False)
    try:
        formulas = load_workbook(BytesIO(contents), read_only=True, data_only=False, keep_links=False)
        try:
            return _parse_sheets(book, formulas, path.name, digest)
        finally:
            formulas.close()
    finally:
        book.close()


def _parse_sheets(book, formulas, source_file, digest):
    rows = {}
    for name in SHEETS:
        if name not in book:
            raise ValueError(f"Missing source sheet {name}.")
        sheet = book[name]
        header = next(sheet.iter_rows(min_row=4, max_row=4, max_col=22, values_only=True))
        if any(_text(header[column - 1]) != label for column, label in HEADERS.items()):
            raise ValueError(f"Unexpected headers in {name} row 4.")
        values = sheet.iter_rows(min_row=5, max_col=22, values_only=True)
        raw_cells = formulas[name].iter_rows(min_row=5, max_col=22)
        for row_num, (value, cells) in enumerate(zip(values, raw_cells, strict=True), 5):
            location = f"{name} row {row_num}"
            if any(cells[col - 1].data_type == "f" and value[col - 1] is None for col in HEADERS):
                # Ignore calculated footers with no flat key.
                if _text(value[3]) is not None or cells[3].data_type == "f":
                    raise ValueError(f"Uncached formula at {location}. Recalculate the workbook first.")
            if _text(value[3]) is None:
                continue
            unit_id = normalize_unit_id(value[3])
            if not UNIT_ID.fullmatch(unit_id):
                raise ValueError(f"Invalid flat at {location}.")
            if unit_id in rows:
                raise ValueError(f"Duplicate flat at {location}.")
            status = _text(value[19])
            rows[unit_id] = InvestorDetails(
                unit_id, _text(value[20]), None if status == "0" else status, _payable(value[21], location),
                source_file, name, row_num, digest,
            )
    if not rows:
        raise ValueError("No per-flat data found.")
    return list(rows.values())


def _load_rows(cursor, rows):
    cursor.execute("lock table public.unit_investor_details in share row exclusive mode")
    cursor.execute("select unit_id from public.units")
    crm_ids = {row[0] for row in cursor.fetchall()}
    source_ids = {row.unit_id for row in rows}
    if source_ids - crm_ids:
        raise ValueError(f"{len(source_ids - crm_ids)} workbook flats do not exist in the CRM; nothing committed.")
    cursor.execute("select unit_id from public.unit_investor_details")
    if {row[0] for row in cursor.fetchall()} - source_ids:
        raise ValueError("The workbook omits previously imported flats; reconcile the omissions before reimporting.")
    cursor.executemany("""
        insert into public.unit_investor_details (
            unit_id, investor_name, investor_status_raw, net_payable_inr,
            source_file, source_sheet, source_row, source_sha256
        ) values (%s, %s, %s, %s, %s, %s, %s, %s)
        on conflict (unit_id) do update set
            investor_name = excluded.investor_name,
            investor_status_raw = excluded.investor_status_raw,
            net_payable_inr = excluded.net_payable_inr,
            source_file = excluded.source_file,
            source_sheet = excluded.source_sheet,
            source_row = excluded.source_row,
            source_sha256 = excluded.source_sha256,
            imported_at = now()
    """, (astuple(row) for row in rows))
    cursor.execute("""
        select unit_id, investor_name, investor_status_raw, net_payable_inr,
               source_file, source_sheet, source_row, source_sha256
          from public.unit_investor_details
    """)
    if set(cursor.fetchall()) != {astuple(row) for row in rows}:
        raise ValueError("Database readback does not match the source workbook; nothing committed.")
    print(f"{len(crm_ids - source_ids)} CRM flats are not covered by the workbook.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    parser.add_argument("--ca-cert", type=Path, help="Database rehearsal (rolled back) with verified TLS.")
    parser.add_argument("--apply", action="store_true", help="Commit the reconciled rows on the approved release only.")
    parser.add_argument("--expected-sha256", help="Reviewed workbook hash; required with --apply.")
    args = parser.parse_args()
    try:
        rows = read_investor_workbook(args.workbook)
        digest = rows[0].source_sha256
        if args.expected_sha256 and args.expected_sha256.lower() != digest:
            raise ValueError("Workbook hash differs from the reviewed source.")
        if args.apply and not (args.ca_cert and args.expected_sha256):
            raise ValueError("--apply requires --ca-cert and --expected-sha256.")
        print(f"Source SHA-256: {digest}")
        print(f"{len(rows)} flats, {sum(row.investor_name is not None for row in rows)} investor names, "
              f"{sum(row.net_payable_inr is not None for row in rows)} recorded payables.")
        print(f"Net payable total: INR {sum((row.net_payable_inr or Decimal(0) for row in rows), Decimal(0)):,.2f}")
        if args.ca_cert:
            _reconcile(args, rows)
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    except OSError:
        parser.exit(1, "Could not read the workbook or certificate.\n")


def _reconcile(args, rows):
    import psycopg
    from psycopg.conninfo import conninfo_to_dict

    url = os.environ.get("SUPABASE_DATABASE_URL")
    if not url or not args.ca_cert.is_file():
        raise ValueError("Set SUPABASE_DATABASE_URL locally and provide the database CA certificate.")
    try:
        params = conninfo_to_dict(url)
        host, user = params.get("host"), params.get("user")
        target_matches = (host, user) in {
            ("db.qsdkustmefgklvdhqwji.supabase.co", "postgres"),
            ("aws-1-ap-south-1.pooler.supabase.com", "postgres.qsdkustmefgklvdhqwji"),
        }
        if not target_matches or params.get("dbname") != "postgres" or params.get("hostaddr") or params.get("port", "5432") != "5432":
            raise ValueError("Expected the Keltech release administrator direct or session-pooler connection.")
        with psycopg.connect(url, sslmode="verify-full", sslrootcert=str(args.ca_cert.resolve()), connect_timeout=10) as conn:
            with conn.cursor() as cursor:
                cursor.execute("set local lock_timeout = '5s'")
                _load_rows(cursor, rows)
            if not args.apply:
                conn.rollback()
        print(f"{'Committed' if args.apply else 'Rolled back'} {len(rows)} reconciled investor rows.")
    except psycopg.Error as error:
        raise ValueError(f"Reconciliation failed (SQLSTATE {error.sqlstate or 'connection'}); nothing committed.") from None


if __name__ == "__main__":
    main()
