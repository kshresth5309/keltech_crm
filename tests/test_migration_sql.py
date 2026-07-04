import unittest
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[1]


class MigrationSqlTests(unittest.TestCase):
    def test_schema_contains_required_tables_and_rls(self):
        sql = (BASE_DIR / "migrations" / "001_initial_supabase_schema.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())
        required_tables = [
            "import_batches",
            "import_source_files",
            "import_issues",
            "units",
            "customers",
            "co_applicants",
            "bookings",
            "loans",
            "charge_lines",
            "payment_plan_milestones",
            "demand_lines",
            "receipt_lines",
            "status_history",
            "office_remarks",
        ]
        for table in required_tables:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)

    def test_schema_keeps_source_trace_columns(self):
        sql = (BASE_DIR / "migrations" / "001_initial_supabase_schema.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())
        for column in ["source_file", "source_sheet", "source_row", "import_batch_id"]:
            self.assertIn(column, normalized)

    def test_app_schema_adds_roles_corrections_and_masked_surfaces(self):
        sql = (BASE_DIR / "migrations" / "003_app_schema_rls.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        for table in [
            "app_profiles",
            "unit_field_edits",
            "customer_field_edits",
            "issue_reviews",
            "crm_change_log",
        ]:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)

        for view in [
            "effective_units",
            "customer_redactions",
            "effective_customers_privileged",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)

        self.assertIn("create schema if not exists crm_private", normalized)
        self.assertIn("crm_private.current_app_role", normalized)
        self.assertIn("crm_private.has_app_role", normalized)
        self.assertIn("to authenticated", normalized)
        self.assertNotIn("service_role", normalized)

    def test_ledger_read_views_are_security_invoker(self):
        sql = (BASE_DIR / "migrations" / "004_ledger_read_views.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())

        for view in [
            "ledger_unit_summaries",
            "ledger_demand_rows",
            "ledger_receipt_rows",
            "ledger_payment_plan_rows",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertNotIn("service_role", normalized)
        self.assertNotIn("insert into public.demand_lines", normalized)
        self.assertNotIn("update public.receipt_lines", normalized)
        self.assertNotIn("delete from public.payment_plan_milestones", normalized)

    def test_ledger_view_grants_are_explicitly_read_only(self):
        sql = (
            BASE_DIR / "migrations" / "005_harden_ledger_view_privileges.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for view in [
            "ledger_unit_summaries",
            "ledger_demand_rows",
            "ledger_receipt_rows",
            "ledger_payment_plan_rows",
        ]:
            self.assertIn(
                f"revoke all on table public.{view} from public, anon, authenticated",
                normalized,
            )
            self.assertIn(f"grant select on table public.{view} to authenticated", normalized)

        self.assertNotIn("grant select on table public.ledger_unit_summaries to anon", normalized)
        self.assertNotIn("grant insert", normalized)
        self.assertNotIn("grant update", normalized)
        self.assertNotIn("grant delete", normalized)

    def test_operational_booking_migration_is_safe_and_audited(self):
        sql = (
            BASE_DIR / "migrations" / "006_operational_booking_payment_plan.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for table in [
            "operational_bookings",
            "operational_booking_customers",
            "operational_payment_plan_versions",
            "operational_payment_plan_lines",
        ]:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)
            self.assertIn(f"grant select on table public.{table} to authenticated", normalized)

        self.assertIn(
            "create or replace function public.create_operational_booking",
            normalized,
        )
        self.assertIn(
            "grant execute on function public.create_operational_booking(jsonb) to authenticated",
            normalized,
        )
        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
        self.assertIn("crm_private.log_app_change", normalized)
        self.assertIn("source_kind", normalized)
        self.assertNotIn("service_role", normalized)

    def test_operational_booking_migration_does_not_mutate_import_tables(self):
        sql = (
            BASE_DIR / "migrations" / "006_operational_booking_payment_plan.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        forbidden_fragments = [
            "insert into public.units",
            "update public.units",
            "delete from public.units",
            "insert into public.customers",
            "update public.customers",
            "delete from public.customers",
            "insert into public.bookings",
            "update public.bookings",
            "delete from public.bookings",
            "insert into public.payment_plan_milestones",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "insert into public.receipt_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
            "insert into public.demand_lines",
            "update public.demand_lines",
            "delete from public.demand_lines",
        ]

        for fragment in forbidden_fragments:
            self.assertNotIn(fragment, normalized)

    def test_operational_booking_effective_views_are_security_invoker(self):
        sql = (
            BASE_DIR / "migrations" / "006_operational_booking_payment_plan.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for view in [
            "effective_bookings",
            "effective_payment_plan_rows",
            "effective_units",
            "ledger_unit_summaries",
            "ledger_payment_plan_rows",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

    def test_operational_booking_history_edit_cancel_migration_is_safe(self):
        sql = (
            BASE_DIR / "migrations" / "007_booking_history_edit_cancel.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for function_name in [
            "update_operational_booking",
            "cancel_operational_booking",
        ]:
            self.assertIn(
                f"create or replace function public.{function_name}",
                normalized,
            )
            self.assertIn(
                f"grant execute on function public.{function_name}(jsonb) to authenticated",
                normalized,
            )

        for view in [
            "operational_booking_history",
            "operational_payment_plan_version_history",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
        self.assertIn("version_status = 'superseded'", normalized)
        self.assertIn("workflow_status = 'cancelled'", normalized)
        self.assertIn("cancellation_note", normalized)
        self.assertNotIn("service_role", normalized)

    def test_operational_booking_history_edit_cancel_does_not_mutate_import_tables(self):
        sql = (
            BASE_DIR / "migrations" / "007_booking_history_edit_cancel.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        forbidden_fragments = [
            "insert into public.units",
            "update public.units",
            "delete from public.units",
            "insert into public.customers",
            "update public.customers",
            "delete from public.customers",
            "insert into public.bookings",
            "update public.bookings",
            "delete from public.bookings",
            "insert into public.payment_plan_milestones",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "insert into public.receipt_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
            "insert into public.demand_lines",
            "update public.demand_lines",
            "delete from public.demand_lines",
        ]

        for fragment in forbidden_fragments:
            self.assertNotIn(fragment, normalized)

    def test_operational_receipt_migration_is_safe_and_audited(self):
        sql = (
            BASE_DIR / "migrations" / "008_operational_receipts.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn(
            "create table if not exists public.operational_receipt_entries",
            normalized,
        )
        self.assertIn(
            "alter table public.operational_receipt_entries enable row level security",
            normalized,
        )
        self.assertIn(
            "grant select on table public.operational_receipt_entries to authenticated",
            normalized,
        )

        for function_name in [
            "create_operational_receipt",
            "update_operational_receipt",
            "cancel_operational_receipt",
        ]:
            self.assertIn(
                f"create or replace function public.{function_name}",
                normalized,
            )
            self.assertIn(
                f"grant execute on function public.{function_name}(jsonb) to authenticated",
                normalized,
            )

        for view in [
            "effective_receipt_rows",
            "operational_receipt_history",
            "ledger_unit_summaries",
            "ledger_receipt_rows",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertIn(
            "crm_private.has_app_role(array['admin', 'management', 'accounts'])",
            normalized,
        )
        self.assertIn("mode_of_payment_raw", normalized)
        self.assertIn("total_received_amount", normalized)
        self.assertIn("workflow_status = 'superseded'", normalized)
        self.assertIn("workflow_status = 'cancelled'", normalized)
        self.assertIn("crm_private.log_app_change", normalized)
        self.assertNotIn("service_role", normalized)

    def test_operational_receipt_migration_does_not_mutate_import_tables(self):
        sql = (
            BASE_DIR / "migrations" / "008_operational_receipts.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        forbidden_fragments = [
            "insert into public.units",
            "update public.units",
            "delete from public.units",
            "insert into public.customers",
            "update public.customers",
            "delete from public.customers",
            "insert into public.bookings",
            "update public.bookings",
            "delete from public.bookings",
            "insert into public.payment_plan_milestones",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "insert into public.receipt_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
            "insert into public.demand_lines",
            "update public.demand_lines",
            "delete from public.demand_lines",
        ]

        for fragment in forbidden_fragments:
            self.assertNotIn(fragment, normalized)


if __name__ == "__main__":
    unittest.main()
