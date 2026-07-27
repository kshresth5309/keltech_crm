import unittest
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[1]


class MigrationSqlTests(unittest.TestCase):
    def test_unified_history_is_invoker_read_only_redacted_and_source_backed(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260726170000_unified_version_history.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        self.assertIn("create or replace view public.unified_history with (security_invoker = true)", normalized)
        self.assertIn("crm_private.redact_history_value", normalized)
        self.assertIn("jsonb_each(redact_history_value.value) as pair(key_name, item_value)", normalized)
        self.assertIn("regexp_replace(lower(item.key_name)", normalized)
        self.assertNotIn("jsonb_each(value)", normalized)
        self.assertIn("security invoker", normalized)
        self.assertIn("revoke all on table public.unified_history from public, anon, authenticated", normalized)
        self.assertIn("grant select on table public.unified_history to authenticated", normalized)
        self.assertNotIn("create table public.unified_history", normalized)
        self.assertNotIn("grant insert", normalized)
        self.assertNotIn("grant update", normalized)
        self.assertNotIn("grant delete", normalized)

        for source in [
            "status_history", "crm_change_log", "operational_booking_history",
            "operational_payment_plan_version_history", "operational_receipt_history",
            "collection_case_history", "collection_interaction_history",
            "collection_follow_up_history", "construction_progress_history",
            "construction_milestone_versions", "construction_payment_plan_link_versions",
            "collection_construction_trigger_disposition_versions", "unit_document_history",
            "unit_document_deletion_requests", "generated_document_history",
            "operational_demand_events", "demand_receipt_allocation_versions",
            "document_template_versions", "document_generation_constant_versions",
            "document_bank_account_versions",
        ]:
            self.assertIn(source, normalized)

        for forbidden in [
            "update public.status_history", "delete from public.status_history",
            "update public.crm_change_log", "delete from public.crm_change_log",
            "insert into public.status_history", "insert into public.crm_change_log",
            "update public.generated_document_versions", "delete from public.generated_document_versions",
        ]:
            self.assertNotIn(forbidden, normalized)
    def test_admin_permissions_module_is_guarded_audited_and_admin_only(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260726113645_admin_permissions_module.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        for table in ["app_role_capabilities", "admin_access_change_log"]:
            self.assertIn(f"create table public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)
        for view in ["admin_user_directory", "admin_capability_matrix", "admin_user_audit_history"]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
        for function in ["admin_validate_user_invitation", "admin_register_invited_user", "admin_update_user_access"]:
            signature = f"function public.{function}(jsonb)"
            self.assertIn(f"revoke all on {signature} from public, anon, authenticated", normalized)
            self.assertIn(f"grant execute on {signature} to authenticated", normalized)

        self.assertIn("acting_user uuid := crm_private.require_admin_actor()", normalized)
        self.assertIn("auth.uid()", normalized)
        self.assertIn("final active admin cannot be disabled", normalized)
        self.assertIn("confirmation must match the user email", normalized)
        self.assertIn("length(trim(reason)) < 10", normalized)
        self.assertIn("pg_advisory_xact_lock", normalized)
        self.assertIn("revoke insert, update, delete on table public.app_profiles from authenticated", normalized)
        self.assertNotIn("user_metadata", normalized)
        self.assertNotIn("service_role", normalized)

    def test_document_autofill_financial_recovery_is_guarded_labelled_and_non_destructive(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260716174317_document_autofill_financial_recovery_v2.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        for view in ["document_payment_plan_rows", "document_generator_candidates", "document_generator_context"]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
        self.assertIn("raw_evidence", normalized)
        self.assertIn("derived_unit_basis", normalized)
        self.assertIn("payment_plan_summary_reconciled", normalized)
        self.assertIn("imported_demand_ledger_reconciled", normalized)
        self.assertIn("payment_plan_basis_summary_fallback", normalized)
        self.assertIn("unit_summary_total_only", normalized)
        self.assertIn("financial_base_source", normalized)
        self.assertIn("'status',financial_status", normalized)
        self.assertIn("when unresolved_count > 0", normalized)
        self.assertIn("greatest(cumulative_due_after_credit-received_total,0)", normalized)
        self.assertIn("'interest',0", normalized)
        self.assertIn("demand-letter-template-v2.docx", normalized)
        self.assertIn("3aa75c96c609a611a0d9668c9133c408448b8eb617198f403ef288e8211dd305", normalized)
        self.assertIn("where v.configuration_key='dev_preview_only'", normalized)
        self.assertIn("'financial_evidence_reconciled_at',now()", normalized)
        self.assertIn("v.version_status='active' for update", normalized)

        for function in ["get_document_generation_autofill", "create_demand_draft", "save_generated_document_draft"]:
            signature = f"function public.{function}(jsonb)"
            self.assertIn("security definer set search_path = ''", normalized)
            self.assertIn(f"revoke all on {signature} from public, anon, authenticated", normalized)
            self.assertIn(f"grant execute on {signature} to authenticated", normalized)

        self.assertNotIn("service_role", normalized)
        for fragment in [
            "update public.units", "delete from public.units",
            "update public.customers", "delete from public.customers",
            "update public.bookings", "delete from public.bookings",
            "update public.payment_plan_milestones", "delete from public.payment_plan_milestones",
            "update public.demand_lines", "delete from public.demand_lines",
            "update public.receipt_lines", "delete from public.receipt_lines",
        ]:
            self.assertNotIn(fragment, normalized)

    def test_management_reporting_upgrade_is_reconciled_role_scoped_and_read_only(self):
        sql_path = BASE_DIR / "migrations" / "024_management_reporting_upgrade.sql"
        mirror_path = BASE_DIR / "supabase" / "migrations" / "20260726115358_management_reporting_upgrade.sql"
        self.assertTrue(sql_path.exists())
        self.assertEqual(sql_path.read_text(encoding="utf-8"), mirror_path.read_text(encoding="utf-8"))
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        for view in [
            "management_reporting_units",
            "management_issued_demand_report",
            "management_receipt_report",
            "management_construction_report",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn(f"grant select on table public.{view} to authenticated", normalized)
        self.assertGreaterEqual(normalized.count("array['admin', 'management']"), 4)
        self.assertIn("greatest(coalesce(r.total_received_amount, r.credit_amount, 0), 0)", normalized)
        self.assertIn("coalesce(l.latest_demand_date, b.booking_date)", normalized)
        self.assertIn("then 'final_escalation'", normalized)
        self.assertIn("then 'reminder_due'", normalized)
        for forbidden in ["insert into ", "update public.", "delete from ", "service_role"]:
            self.assertNotIn(forbidden, normalized)

    def test_cumulative_demand_calculation_uses_receipt_credit_and_excludes_interest(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260716161112_cumulative_tax_inclusive_demand_calculation.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        self.assertIn("create or replace view public.document_generator_context", normalized)
        self.assertIn("with (security_invoker = true)", normalized)
        self.assertIn("coalesce(c.due_amount, 0) + coalesce(prior.prior_due_amount, 0) - coalesce(receipts.received_amount, 0)", normalized)
        self.assertNotIn("coalesce(c.due_amount,0)+greatest(coalesce(prior.prior_due_amount,0)-coalesce(receipts.received_amount,0),0)", normalized)
        self.assertIn('"excess_receipts_treatment":"advance_credit"', normalized)
        self.assertIn('"interest_enabled":false', normalized)
        self.assertIn("revoke all on table public.document_generator_context from public, anon, authenticated", normalized)
        self.assertIn("grant select on table public.document_generator_context to authenticated", normalized)

        for forbidden in [
            "update public.payment_plan_milestones", "delete from public.payment_plan_milestones",
            "update public.demand_lines", "delete from public.demand_lines",
            "update public.receipt_lines", "delete from public.receipt_lines",
            "update public.customers", "update public.bookings", "update public.units",
        ]:
            self.assertNotIn(forbidden, normalized)

    def test_final_reminder_no_interest_template_is_versioned_and_guarded(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260716164324_final_reminder_no_interest_v2.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        self.assertIn("final-reminder-template-v2.docx", normalized)
        self.assertIn("542d5dcde991bb71cae6b470321b12e847a173d7240b251a00b3d9b94712acae", normalized)
        self.assertIn("set version_status = 'superseded'", normalized)
        self.assertIn('"interest_enabled":false', normalized)
        self.assertIn("version.version_status = 'development'", normalized)
        self.assertIn("create or replace function public.create_reminder_draft(request jsonb)", normalized)
        self.assertIn("set search_path = ''", normalized)
        self.assertIn("revoke all on function public.create_reminder_draft(jsonb) from public, anon, authenticated", normalized)
        self.assertIn("grant execute on function public.create_reminder_draft(jsonb) to authenticated", normalized)

        for forbidden in [
            "update public.payment_plan_milestones", "delete from public.payment_plan_milestones",
            "update public.demand_lines", "delete from public.demand_lines",
            "update public.receipt_lines", "delete from public.receipt_lines",
            "update public.customers", "update public.bookings", "update public.units",
        ]:
            self.assertNotIn(forbidden, normalized)

    def test_document_autofill_and_draft_render_are_guarded_and_non_destructive(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260716094207_document_autofill_and_draft_render.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())
        for function in ["get_document_generation_autofill", "create_reminder_draft", "record_generated_document_render"]:
            signature = f"function public.{function}(jsonb)"
            self.assertIn(f"revoke all on {signature} from public,anon,authenticated", normalized)
            self.assertIn(f"grant execute on {signature} to authenticated", normalized)
        self.assertGreaterEqual(normalized.count("security definer"), 3)
        self.assertGreaterEqual(normalized.count("set search_path = ''"), 3)
        self.assertIn("generated_documents_one_demand_stage_idx", normalized)
        self.assertIn("n.due_at <= now()", normalized)
        self.assertIn("coalesce(n.current_balance,0) > 0", normalized)
        self.assertIn("sha-256 checksum", normalized)
        self.assertIn("draft docx generated for internal review only", normalized)
        self.assertNotIn("service_role", normalized)
        for forbidden in ["update public.customers", "delete from public.customers", "update public.payment_plan_milestones", "delete from public.payment_plan_milestones", "update public.receipt_lines", "delete from public.receipt_lines", "update public.units", "delete from public.units"]:
            self.assertNotIn(forbidden, normalized)

    def test_source_templates_bank_accounts_and_reminder_policy_are_guarded(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260716094151_source_templates_bank_and_reminder_policy.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        for table in ["document_bank_accounts", "document_bank_account_versions"]:
            self.assertIn(f"create table public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)

        for view in ["document_bank_account_workspace", "document_reminder_policy", "document_workflow_notification_inbox", "document_generator_context"]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)

        self.assertIn("canonicalize_document_bank_snapshot", normalized)
        self.assertIn("bank.account_version_id", normalized)
        self.assertIn("milestone_plus_previous_unpaid", normalized)
        self.assertIn("previous_unpaid_candidate", normalized)
        self.assertIn('"stage":"reminder_1","days_after_previous_stage":10', normalized)
        self.assertIn("'reminder_2'", normalized)
        self.assertIn("'reminder_3'", normalized)
        self.assertIn("'final_reminder'", normalized)
        self.assertIn("set search_path = ''", normalized)
        self.assertNotIn("service_role", normalized)
        self.assertNotIn("payment_receipt", normalized)

        for forbidden in [
            "update public.payment_plan_milestones", "delete from public.payment_plan_milestones",
            "update public.demand_lines", "delete from public.demand_lines",
            "update public.receipt_lines", "delete from public.receipt_lines",
            "update public.customers", "update public.bookings", "update public.units",
        ]:
            self.assertNotIn(forbidden, normalized)

    def test_document_generator_foundation_is_guarded_versioned_and_template_blocked(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260716094126_document_generator_foundation.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        for table in [
            "document_templates",
            "document_template_versions",
            "document_generation_constant_versions",
            "generated_documents",
            "generated_document_versions",
            "operational_demand_cases",
            "operational_demand_events",
            "demand_receipt_allocations",
            "demand_receipt_allocation_versions",
        ]:
            self.assertIn(f"create table public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)

        self.assertIn("generated_document_versions_one_active_idx", normalized)
        self.assertIn("join public.document_templates dt on dt.id=t.template_id", normalized)
        self.assertIn("dt.name as template_name", normalized)
        self.assertIn("demand_receipt_allocation_versions_one_active_idx", normalized)
        self.assertIn("is_development_placeholder", normalized)
        self.assertIn("not an approved letter", normalized)
        self.assertIn("development previews cannot be issued", normalized)
        self.assertIn("issuance is blocked until approved database numbering", normalized)
        self.assertNotIn("supplied_number", normalized)
        self.assertIn("make_interval(days =>", normalized)
        self.assertIn("then 'generate_reminder'", normalized)
        self.assertIn("set search_path = ''", normalized)

        for view in [
            "document_generator_candidates",
            "document_generator_context",
            "generated_document_workspace",
            "generated_document_history",
            "demand_action_inbox",
            "demand_receipt_allocation_workspace",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)

        for function in [
            "create_demand_draft",
            "save_generated_document_draft",
            "submit_generated_document",
            "review_generated_document",
            "issue_generated_document",
            "save_demand_receipt_allocation",
        ]:
            signature = f"function public.{function}(jsonb)"
            self.assertIn(f"revoke all on {signature} from public, anon, authenticated", normalized)
            self.assertIn(f"grant execute on {signature} to authenticated", normalized)

        for forbidden in [
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "update public.demand_lines",
            "delete from public.demand_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
            "update public.customers",
            "delete from public.customers",
            "update public.bookings",
            "delete from public.bookings",
            "update public.units",
            "delete from public.units",
        ]:
            self.assertNotIn(forbidden, normalized)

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

    def test_collection_workspace_migration_is_safe_audited_and_timeline_ready(self):
        sql = (
            BASE_DIR / "migrations" / "009_collection_workspace.sql"
        ).read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for table in [
            "collection_cases",
            "collection_case_versions",
            "collection_interaction_entries",
            "collection_follow_up_entries",
        ]:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)
            self.assertIn(f"grant select on table public.{table} to authenticated", normalized)

        for function_name in [
            "save_collection_case_update",
            "create_collection_interaction",
            "update_collection_interaction",
            "cancel_collection_interaction",
            "create_collection_follow_up",
            "update_collection_follow_up",
            "complete_collection_follow_up",
            "cancel_collection_follow_up",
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
            "collection_worklist",
            "collection_case_history",
            "collection_interaction_history",
            "collection_follow_up_history",
            "collection_timeline_history",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertIn("crm_private.has_app_role(array['admin', 'management', 'crm_staff'])", normalized)
        self.assertIn(
            "crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts'])",
            normalized,
        )
        self.assertIn("crm_private.log_app_change", normalized)
        self.assertIn("source_kind", normalized)
        self.assertIn("construction_milestone", normalized)
        self.assertIn(
            "when coalesce(l.demand_total, 0) > 0 and coalesce(l.receipt_credit_total, 0) <= coalesce(l.demand_total, 0) then greatest(coalesce(l.demand_total, 0) - coalesce(l.receipt_credit_total, 0), 0)",
            normalized,
        )
        self.assertNotIn(
            "when coalesce(l.demand_total, 0) <> 0 or coalesce(l.receipt_credit_total, 0) <> 0",
            normalized,
        )
        self.assertIn("'case_update'::text as event_kind", normalized)
        self.assertIn("'conversation'::text as event_kind", normalized)
        self.assertIn("'follow_up'::text as event_kind", normalized)
        self.assertIn("event_at", normalized)
        self.assertIn("updated_at", normalized)
        self.assertNotIn("service_role", normalized)

    def test_collection_workspace_migration_does_not_mutate_import_tables(self):
        sql = (
            BASE_DIR / "migrations" / "009_collection_workspace.sql"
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

    def test_collection_customer_name_migration_exposes_role_gated_name_only(self):
        sql_path = BASE_DIR / "migrations" / "010_collection_customer_names.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn(
            "create or replace function crm_private.collection_customer_display_name(target_unit_id text)",
            normalized,
        )
        self.assertIn("security definer", normalized)
        self.assertIn(
            "crm_private.has_app_role(array['admin', 'management', 'crm_staff', 'accounts'])",
            normalized,
        )
        self.assertIn("coalesce(e.name_raw, c.name_raw)", normalized)
        self.assertIn("create or replace view public.collection_worklist", normalized)
        self.assertIn("cr.name_masked as customer_name_masked", normalized)
        self.assertIn(
            "coalesce(crm_private.collection_customer_display_name(l.unit_id), cr.name_masked) as customer_display_name",
            normalized,
        )
        self.assertNotIn('drop policy if exists "customers_select_privileged"', normalized)
        self.assertNotIn("service_role", normalized)

    def test_collection_assignment_access_migration_scopes_visibility(self):
        sql_path = BASE_DIR / "migrations" / "011_collection_assignment_access.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn("create or replace view public.collection_assignable_users", normalized)
        self.assertIn("role in ('admin', 'management', 'crm_staff', 'accounts', 'legal')", normalized)
        self.assertIn("create or replace function crm_private.can_access_collection_case", normalized)
        self.assertIn("owner_user_id = (select auth.uid())", normalized)
        self.assertIn("assigned_to = (select auth.uid())", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
        self.assertIn("crm_private.has_app_role(array['crm_staff'])", normalized)
        self.assertIn("mobile_raw", normalized)
        self.assertIn("email_raw", normalized)
        self.assertNotIn("pan_raw", normalized)
        self.assertNotIn("uid_raw", normalized)
        self.assertNotIn("address_raw", normalized)
        self.assertNotIn("service_role", normalized)

    def test_collection_assigned_work_permissions_migration_scopes_rpc_writes(self):
        sql_path = BASE_DIR / "migrations" / "012_collection_assigned_work_permissions.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn("create or replace function crm_private.can_update_collection_progress", normalized)
        self.assertIn("create or replace function crm_private.can_create_collection_timeline_entry", normalized)
        self.assertIn("create or replace function crm_private.can_manage_collection_follow_up", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management', 'crm_staff'])", normalized)
        self.assertIn("crm_private.has_app_role(array['accounts', 'legal'])", normalized)
        self.assertIn("assigned_to = (select auth.uid())", normalized)
        self.assertIn("created_by <> acting_user", normalized)
        self.assertIn("only assigned collection users can create collection conversations", normalized)
        self.assertNotIn("service_role", normalized)

    def test_collection_fk_indexes_migration_covers_collection_foreign_keys(self):
        sql_path = BASE_DIR / "migrations" / "013_collection_fk_indexes.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for index_name in [
            "idx_collection_cases_created_by",
            "idx_collection_cases_updated_by",
            "idx_collection_case_versions_created_by",
            "idx_collection_case_versions_updated_by",
            "idx_collection_case_versions_supersedes",
            "idx_collection_interactions_created_by",
            "idx_collection_interactions_updated_by",
            "idx_collection_interactions_cancelled_by",
            "idx_collection_interactions_supersedes",
            "idx_collection_followups_created_by",
            "idx_collection_followups_updated_by",
            "idx_collection_followups_completed_by",
            "idx_collection_followups_cancelled_by",
            "idx_collection_followups_supersedes",
        ]:
            self.assertIn(f"create index if not exists {index_name}", normalized)

        self.assertNotIn("service_role", normalized)

    def test_management_dashboard_views_are_management_scoped(self):
        sql_path = BASE_DIR / "migrations" / "014_management_dashboard_views.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for view in [
            "management_collection_summary",
            "management_tower_collection_summary",
            "management_staff_collection_summary",
            "management_hot_collection_rows",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
        self.assertIn("from public.collection_worklist", normalized)
        self.assertIn("from public.ledger_receipt_rows", normalized)
        self.assertIn("pending_amount_total", normalized)
        self.assertIn("receipts_this_month", normalized)
        self.assertNotIn("service_role", normalized)

    def test_management_dashboard_summary_followup_keeps_role_gate_on_aggregate(self):
        sql_path = BASE_DIR / "migrations" / "015_management_dashboard_summary_role_gate.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn("create or replace view public.management_collection_summary", normalized)
        self.assertIn("security_invoker = true", normalized)
        self.assertIn("management_gate as", normalized)
        self.assertIn("join management_gate on true", normalized)
        self.assertIn("cross join management_gate", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
        self.assertIn("from public.collection_worklist", normalized)
        self.assertIn("from public.ledger_receipt_rows", normalized)
        self.assertIn("grant select on public.management_collection_summary to authenticated", normalized)
        self.assertNotIn("service_role", normalized)

    def test_collection_detail_contact_and_office_remarks_are_in_worklist(self):
        sql_path = BASE_DIR / "migrations" / "016_collection_detail_contact_remarks.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn("create or replace view public.collection_worklist", normalized)
        self.assertIn("security_invoker = true", normalized)
        self.assertIn("customer_mobile_raw", normalized)
        self.assertIn("customer_email_raw", normalized)
        self.assertIn("left join lateral", normalized)
        self.assertIn("from public.office_remarks", normalized)
        self.assertIn("office_remark_count", normalized)
        self.assertIn("office_remarks", normalized)
        self.assertIn("remark_text", normalized)
        self.assertIn("grant select on public.collection_worklist to authenticated", normalized)
        self.assertNotIn("insert into public.office_remarks", normalized)
        self.assertNotIn("update public.office_remarks", normalized)
        self.assertNotIn("delete from public.office_remarks", normalized)
        self.assertNotIn("service_role", normalized)

    def test_construction_progress_workspace_is_versioned_and_role_scoped(self):
        sql_path = BASE_DIR / "migrations" / "017_construction_progress_workspace.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn("construction_head", normalized)
        for table in [
            "construction_milestones",
            "construction_milestone_versions",
            "construction_progress_batches",
            "construction_progress_batch_units",
            "construction_unit_progress",
            "construction_unit_progress_versions",
            "construction_payment_plan_links",
            "construction_payment_plan_link_versions",
        ]:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)

        self.assertIn("idx_construction_milestone_versions_one_active", normalized)
        self.assertIn("idx_construction_progress_versions_one_active", normalized)
        self.assertIn("idx_construction_payment_link_versions_one_active", normalized)
        self.assertIn("create or replace function public.record_construction_progress", normalized)
        self.assertIn("create or replace function public.save_construction_milestone", normalized)
        self.assertIn("create or replace function public.review_construction_payment_link", normalized)
        self.assertIn("crm_private.has_app_role(array['construction_head', 'admin', 'management'])", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)

        for view in [
            "construction_progress_workspace",
            "construction_progress_history",
            "construction_progress_summary",
            "construction_collection_trigger_candidates",
            "construction_payment_plan_mapping_review",
            "construction_milestone_catalog",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        self.assertIn("revoke all on function public.record_construction_progress(jsonb)", normalized)
        self.assertIn("grant execute on function public.record_construction_progress(jsonb) to authenticated", normalized)
        self.assertIn("audit_construction_unit_progress_versions", normalized)
        self.assertNotIn("service_role", normalized)

        for fragment in [
            "update public.units",
            "delete from public.units",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "update public.demand_lines",
            "delete from public.demand_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
            "update public.operational_payment_plan_lines",
            "delete from public.operational_payment_plan_lines",
        ]:
            self.assertNotIn(fragment, normalized)

    def test_construction_milestone_catalog_keeps_inactive_versions_manageable(self):
        sql_path = BASE_DIR / "migrations" / "018_construction_milestone_catalog.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn("create or replace view public.construction_milestone_catalog", normalized)
        self.assertIn("security_invoker = true", normalized)
        self.assertIn("mv.is_active", normalized)
        self.assertIn("mv.description as milestone_description", normalized)
        self.assertIn("mv.version_status = 'active'", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management'])", normalized)
        self.assertIn("grant select on public.construction_milestone_catalog to authenticated", normalized)
        self.assertNotIn("service_role", normalized)

    def test_collection_construction_triggers_are_versioned_and_do_not_create_financial_records(self):
        sql_path = BASE_DIR / "migrations" / "019_collection_construction_triggers.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        for table in [
            "collection_construction_trigger_dispositions",
            "collection_construction_trigger_disposition_versions",
        ]:
            self.assertIn(f"create table public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)
            self.assertIn(f"grant select on table public.{table} to authenticated", normalized)

        self.assertIn("create unique index collection_construction_trigger_disposition_active_idx", normalized)
        self.assertIn("create or replace function public.save_collection_construction_trigger_disposition", normalized)
        self.assertIn("crm_private.has_app_role(array['admin', 'management', 'crm_staff'])", normalized)
        self.assertIn("only admin or management can reset a trigger to pending", normalized)
        self.assertIn("create or replace view public.collection_construction_trigger_workspace", normalized)
        self.assertIn("create or replace view public.collection_construction_trigger_history", normalized)
        self.assertIn("security_invoker = true", normalized)
        self.assertIn("grant execute on function public.save_collection_construction_trigger_disposition(jsonb) to authenticated", normalized)
        self.assertNotIn("service_role", normalized)

        for fragment in [
            "insert into public.collection_cases",
            "insert into public.demand_lines",
            "insert into public.receipt_lines",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
            "update public.operational_payment_plan_lines",
            "delete from public.operational_payment_plan_lines",
        ]:
            self.assertNotIn(fragment, normalized)

    def test_superstructure_trigger_activation_is_controlled_and_preserves_raw_imports(self):
        sql_path = BASE_DIR / "migrations" / "020_activate_superstructure_collection_triggers.sql"
        self.assertTrue(sql_path.exists())

        sql = sql_path.read_text(encoding="utf-8")
        normalized = " ".join(sql.lower().split())

        self.assertIn("create or replace view public.construction_collection_trigger_candidates", normalized)
        self.assertIn("create or replace view public.collection_construction_trigger_workspace", normalized)
        self.assertIn("pp.raw_values as payment_plan_raw_values", normalized)
        self.assertIn("public.save_construction_milestone", normalized)
        self.assertIn("public.review_construction_payment_link", normalized)
        self.assertIn("super[[:space:]]*structure|superstructure", normalized)
        self.assertIn("completion|completon", normalized)
        self.assertIn("'match_method', 'normalized_rule'", normalized)
        self.assertIn("'confidence', 'exact'", normalized)
        self.assertNotIn("update public.payment_plan_milestones", normalized)
        self.assertNotIn("delete from public.payment_plan_milestones", normalized)
        self.assertNotIn("insert into public.collection_cases", normalized)
        self.assertNotIn("insert into public.demand_lines", normalized)
        self.assertNotIn("insert into public.receipt_lines", normalized)

    def test_collection_trigger_foreign_keys_have_supporting_indexes(self):
        sql_path = BASE_DIR / "migrations" / "021_collection_trigger_fk_indexes.sql"
        self.assertTrue(sql_path.exists())

        sql = " ".join(sql_path.read_text(encoding="utf-8").lower().split())
        self.assertIn("collection_construction_trigger_dispositions_progress_version_idx", sql)
        self.assertIn("on public.collection_construction_trigger_dispositions (construction_progress_version_id)", sql)
        self.assertIn("collection_construction_trigger_dispositions_created_by_idx", sql)
        self.assertIn("on public.collection_construction_trigger_dispositions (created_by)", sql)
        self.assertIn("collection_construction_trigger_disposition_supersedes_idx", sql)
        self.assertIn("on public.collection_construction_trigger_disposition_versions (supersedes_version_id)", sql)


    def test_crm_notification_inbox_is_durable_role_scoped_and_non_financial(self):
        sql = (BASE_DIR / "migrations" / "022_crm_construction_notification_inbox.sql").read_text(
            encoding="utf-8"
        )
        normalized = " ".join(sql.lower().split())
        self.assertIn("create or replace view public.crm_notification_inbox", normalized)
        self.assertIn("with (security_invoker = true)", normalized)
        self.assertIn("array['admin', 'management', 'crm_staff']", normalized)
        self.assertIn("payment_plan_raw_values_snapshot", normalized)
        self.assertIn("sync_crm_notifications_from_construction_progress", normalized)
        self.assertIn("sync_crm_notifications_from_payment_link", normalized)
        self.assertIn("'withdrawn'", normalized)
        self.assertIn("grant select on table public.crm_notification_inbox to authenticated", normalized)
        self.assertNotIn("insert into public.collection_cases", normalized)
        self.assertNotIn("insert into public.demand_lines", normalized)
        self.assertNotIn("insert into public.receipt_lines", normalized)
        self.assertNotIn("update public.payment_plan_milestones", normalized)

    def test_unit_documents_are_versioned_role_scoped_and_require_deletion_approval(self):
        sql_path = BASE_DIR / "migrations" / "023_unit_documents_v1.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        for table in [
            "unit_documents",
            "unit_document_versions",
            "unit_document_deletion_requests",
        ]:
            self.assertIn(f"create table if not exists public.{table}", normalized)
            self.assertIn(f"alter table public.{table} enable row level security", normalized)

        self.assertIn("unit_document_versions_one_active_idx", normalized)
        self.assertIn("unit_document_deletion_one_pending_idx", normalized)
        self.assertIn("array['admin', 'management', 'crm_staff', 'accounts', 'legal']", normalized)
        self.assertIn("only admin or management can review document deletion requests", normalized)
        self.assertIn("create or replace function public.save_unit_document", normalized)
        self.assertIn("'request_delete'", normalized)
        self.assertIn("'review_delete'", normalized)
        self.assertIn("'deletion_approved'", normalized)
        self.assertIn("document_status = 'archived'", normalized)
        self.assertNotIn("delete from public.unit_documents", normalized)
        self.assertNotIn("delete from public.unit_document_versions", normalized)

        for view in [
            "unit_document_workspace",
            "unit_document_history",
            "unit_document_deletion_queue",
        ]:
            self.assertIn(f"create or replace view public.{view}", normalized)
            self.assertIn("security_invoker = true", normalized)
            self.assertIn(f"grant select on public.{view} to authenticated", normalized)

        for fragment in [
            "update public.units",
            "delete from public.units",
            "update public.customers",
            "delete from public.customers",
            "update public.demand_lines",
            "delete from public.demand_lines",
            "update public.receipt_lines",
            "delete from public.receipt_lines",
            "update public.payment_plan_milestones",
            "delete from public.payment_plan_milestones",
        ]:
            self.assertNotIn(fragment, normalized)

    def test_payment_plan_backfill_is_ledger_activity_safe(self):
        sql_path = BASE_DIR / "supabase" / "migrations" / "20260726120000_payment_plan_data_backfill.sql"
        self.assertTrue(sql_path.exists())
        normalized = " ".join(sql_path.read_text(encoding="utf-8").lower().split())

        self.assertIn("payment_plan_backfill_source", normalized)
        self.assertIn("update public.payment_plan_milestones", normalized)
        self.assertIn("insert into public.payment_plan_milestones", normalized)
        self.assertIn("target.source_file = source.source_file", normalized)
        self.assertIn("2) k2_customer ledger_hck_mf.xlsm", normalized)
        self.assertNotIn("2) k2_customer ledger_hck_mf (2).xlsm", normalized)
        self.assertNotIn("delete from public.payment_plan_milestones", normalized)
        for protected_table in [
            "demand_lines",
            "receipt_lines",
            "operational_payment_plan_lines",
            "customers",
            "bookings",
        ]:
            self.assertNotIn(f"update public.{protected_table}", normalized)
            self.assertNotIn(f"insert into public.{protected_table}", normalized)
            self.assertNotIn(f"delete from public.{protected_table}", normalized)


if __name__ == "__main__":
    unittest.main()
