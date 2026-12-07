"""Rehearse or apply the reviewed December snapshot over a private direct connection."""

import argparse
import os
from pathlib import Path

import psycopg
from psycopg.conninfo import conninfo_to_dict


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--ca-cert", required=True, type=Path)
    parser.add_argument("--apply", action="store_true", help="Commit after checks pass. Default rolls back.")
    args = parser.parse_args()
    database_url = os.environ.get("SUPABASE_DATABASE_URL")
    if not database_url:
        parser.exit(2, "Set SUPABASE_DATABASE_URL locally before running this script.\n")
    try:
        connection = conninfo_to_dict(database_url)
    except psycopg.Error:
        parser.exit(2, "Invalid database connection string.\n")
    if connection.get("host") == "db.qsdkustmefgklvdhqwji.supabase.co":
        if connection.get("user") != "postgres" or connection.get("port", "5432") != "5432":
            parser.exit(2, "Use the release administrator connection.\n")
    elif not (
        connection.get("host", "").endswith(".pooler.supabase.com")
        and connection.get("user") == "postgres.qsdkustmefgklvdhqwji"
        and connection.get("port") == "5432"
    ):
        parser.exit(2, "Expected the Keltech production direct or session-pooler connection.\n")

    if connection.get("dbname") != "postgres" or connection.get("hostaddr"):
        parser.exit(2, "Expected the Keltech postgres database using its verified hostname.\n")
    if not args.ca_cert.is_file():
        parser.exit(2, "Use the CA certificate downloaded from Keltech Supabase Database Settings.\n")
    sql = Path(__file__).with_name("refresh-december-ledgers.sql").read_text(encoding="utf-8")
    snapshot = args.snapshot.read_text(encoding="utf-8")
    try:
        with psycopg.connect(database_url, sslmode="verify-full", sslrootcert=str(args.ca_cert.resolve()),
                             connect_timeout=10) as conn:
            with conn.cursor() as cur:
                cur.execute("create temporary table ledger_refresh_input(payload jsonb) on commit drop")
                cur.execute("insert into ledger_refresh_input values (%s::jsonb)", (snapshot,))
                cur.execute(sql)
                cur.execute("""
                    select b.id, count(u.unit_id)
                      from public.import_batches b join public.units u on u.import_batch_id = b.id
                     where b.notes = 'December 2026 ledger refresh' and b.status = 'completed'
                     group by b.id
                """)
                batch_id, unit_count = cur.fetchone()
            if args.apply:
                conn.commit()
            else:
                conn.rollback()
    except psycopg.Error as exc:
        parser.exit(1, f"Refresh failed and the transaction was closed (SQLSTATE {exc.sqlstate or 'connection'}).\n")
    print(f"{'Committed' if args.apply else 'Rolled back'} batch {batch_id} with {unit_count} units.")


if __name__ == "__main__":
    main()
