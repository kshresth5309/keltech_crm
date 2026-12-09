import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import { canManageCollections, canViewConstruction, canViewPii, type AppRole } from "../../lib/roles";
import type { CollectionConstructionTriggerRow } from "../collections/types";
import type { ConstructionHistoryRow, ConstructionWorkspaceRow } from "../construction/types";
import type {
  BookingRow,
  CustomerFieldEditPayload,
  CustomerPrivileged,
  CustomerRedacted,
  DemandLine,
  ImportIssue,
  IssueReview,
  LoanRow,
  OfficeRemark,
  OperationalBookingHistoryRow,
  OperationalPaymentPlanVersionHistoryRow,
  OperationalReceiptHistoryRow,
  PaymentPlanMilestone,
  ReceiptLine,
  UnitFieldEditPayload,
  UnitRow,
} from "./types";
import { attachUnitSearchMetadata, fetchUnitSearchMetadata } from "./searchMetadata";
import type { UnitInvestorDetails } from "./investorDetails";

export type UnitDetailData = {
  booking: BookingRow | null;
  loan: LoanRow | null;
  customer: CustomerPrivileged | CustomerRedacted | null;
  customerMode: "privileged" | "redacted";
  demands: DemandLine[];
  receipts: ReceiptLine[];
  paymentPlan: PaymentPlanMilestone[];
  remarks: OfficeRemark[];
  issues: ImportIssue[];
  issueReviews: IssueReview[];
  bookingHistory: OperationalBookingHistoryRow[];
  paymentPlanVersionHistory: OperationalPaymentPlanVersionHistoryRow[];
  receiptHistory: OperationalReceiptHistoryRow[];
  constructionProgress: ConstructionWorkspaceRow[];
  constructionHistory: ConstructionHistoryRow[];
  constructionTriggers: CollectionConstructionTriggerRow[];
};

export function useUnits(role: AppRole | null | undefined) {
  return useQuery({
    queryKey: ["units", role],
    enabled: Boolean(role),
    queryFn: async () => {
      const [{ data, error }, metadata] = await Promise.all([
        supabase
          .from("effective_units")
          .select("*")
          .order("tower", { ascending: true })
          .order("unit_id", { ascending: true }),
        fetchUnitSearchMetadata(role),
      ]);

      if (error) throw error;
      return attachUnitSearchMetadata((data ?? []) as UnitRow[], metadata) as UnitRow[];
    },
  });
}

export function useUnitInvestorDetails(userId: string, role: AppRole, active: boolean) {
  return useQuery({
    queryKey: ["unit-investor-details", userId, role],
    enabled: active && canViewPii(role),
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unit_investor_details")
        .select("unit_id,investor_name,investor_status_raw,net_payable_inr")
        .order("unit_id");
      if (error) throw error;
      return (data ?? []) as UnitInvestorDetails[];
    },
  });
}

export function useUnitDetail(unitId: string | null, role: AppRole | null | undefined) {
  return useQuery({
    queryKey: ["unit-detail", unitId, role],
    enabled: Boolean(unitId && role),
    queryFn: async () => {
      const [
        bookingResult,
        loanResult,
        demandResult,
        receiptResult,
        paymentPlanResult,
        remarkResult,
        issueResult,
        customerResult,
        bookingHistoryResult,
        paymentPlanVersionHistoryResult,
        receiptHistoryResult,
        constructionVisibility,
      ] = await Promise.all([
        supabase
          .from("effective_bookings")
          .select("id,unit_id,booking_date,bba_date,agreement_date,broker_raw,source_kind,source_file,source_sheet,source_row,created_at")
          .eq("unit_id", unitId!)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("loans")
          .select("id,unit_id,funding_raw,funding_bucket,loan_branch_raw,lender_raw,sanction_amount,sanction_date,source_file,source_sheet,source_row")
          .eq("unit_id", unitId!)
          .limit(1)
          .maybeSingle(),
        supabase
          .from("demand_lines")
          .select("id,unit_id,sequence_no,section_raw,demand_date,demand_amount,raw_values,source_file,source_sheet,source_row")
          .eq("unit_id", unitId!)
          .order("sequence_no", { ascending: true }),
        supabase
          .from("effective_receipt_rows")
          .select("id,unit_id,sequence_no,receipt_date,receipt_no_raw,mode_of_payment_raw,debit_amount,credit_amount,total_received_amount,receipt_note,raw_values,source_kind,source_file,source_sheet,source_row")
          .eq("unit_id", unitId!)
          .order("sequence_no", { ascending: true }),
        supabase
          .from("effective_payment_plan_rows")
          .select("id,unit_id,sequence_no,due_date,milestone_raw,milestone_bucket,basis_raw,due_percent,base_amount,service_tax_amount,gst_percent,gst_amount,total_amount,due_amount,raw_values,source_kind,source_file,source_sheet,source_row")
          .eq("unit_id", unitId!)
          .order("sequence_no", { ascending: true }),
        supabase
          .from("office_remarks")
          .select("id,unit_id,remark_text,remark_source,print_date,source_row")
          .eq("unit_id", unitId!)
          .order("print_date", { ascending: false }),
        supabase
          .from("import_issues")
          .select("id,unit_id,issue_type,severity,status,details,recommended_action,source_file,source_sheet,source_row")
          .eq("unit_id", unitId!)
          .order("severity", { ascending: false }),
        readCustomer(unitId!, role),
        supabase
          .from("operational_booking_history")
          .select("id,unit_id,workflow_status,booking_date,bba_date,agreement_date,broker_raw,funding_raw,funding_bucket,status_raw,status_bucket,booking_note,source_kind,created_at,updated_at,cancelled_at,cancellation_note,active_payment_plan_version_id,active_payment_plan_version_no,payment_plan_version_count,active_payment_plan_line_count,active_payment_plan_total")
          .eq("unit_id", unitId!)
          .order("created_at", { ascending: false }),
        supabase
          .from("operational_payment_plan_version_history")
          .select("id,booking_id,unit_id,version_no,version_status,version_note,created_at,updated_at,superseded_at,line_count,total_amount")
          .eq("unit_id", unitId!)
          .order("version_no", { ascending: false }),
        supabase
          .from("operational_receipt_history")
          .select("id,unit_id,workflow_status,supersedes_receipt_id,sequence_no,receipt_date,receipt_no_raw,mode_of_payment_raw,debit_amount,credit_amount,total_received_amount,receipt_note,source_kind,created_at,updated_at,cancelled_at,cancellation_note")
          .eq("unit_id", unitId!)
          .order("created_at", { ascending: false }),
        readConstructionVisibility(unitId!, role),
      ]);

      for (const result of [
        bookingResult,
        loanResult,
        demandResult,
        receiptResult,
        paymentPlanResult,
        remarkResult,
        issueResult,
        bookingHistoryResult,
        paymentPlanVersionHistoryResult,
        receiptHistoryResult,
      ]) {
        if (result.error) throw result.error;
      }

      const issues = (issueResult.data ?? []) as ImportIssue[];
      const issueReviews = await readIssueReviews(issues.map((issue) => issue.id));

      return {
        booking: bookingResult.data as BookingRow | null,
        loan: loanResult.data as LoanRow | null,
        demands: (demandResult.data ?? []) as DemandLine[],
        receipts: (receiptResult.data ?? []) as ReceiptLine[],
        paymentPlan: (paymentPlanResult.data ?? []) as PaymentPlanMilestone[],
        remarks: (remarkResult.data ?? []) as OfficeRemark[],
        issues,
        issueReviews,
        customer: customerResult.customer,
        customerMode: customerResult.mode,
        bookingHistory: (bookingHistoryResult.data ?? []) as OperationalBookingHistoryRow[],
        paymentPlanVersionHistory: (paymentPlanVersionHistoryResult.data ?? []) as OperationalPaymentPlanVersionHistoryRow[],
        receiptHistory: (receiptHistoryResult.data ?? []) as OperationalReceiptHistoryRow[],
        constructionProgress: constructionVisibility.progress,
        constructionHistory: constructionVisibility.history,
        constructionTriggers: constructionVisibility.triggers,
      } satisfies UnitDetailData;
    },
  });
}

async function readConstructionVisibility(unitId: string, role: AppRole | null | undefined) {
  if (!canViewConstruction(role)) {
    return { progress: [], history: [], triggers: [] };
  }

  const progressQuery = supabase
    .from("construction_progress_workspace")
    .select("*")
    .eq("unit_id", unitId)
    .order("display_order", { ascending: true });
  const historyQuery = supabase
    .from("construction_progress_history")
    .select("*")
    .eq("unit_id", unitId)
    .order("recorded_at", { ascending: false });
  const triggerQuery = canManageCollections(role)
    ? supabase
        .from("collection_construction_trigger_workspace")
        .select("*")
        .eq("unit_id", unitId)
        .order("became_eligible_at", { ascending: false })
    : Promise.resolve({ data: [], error: null });

  const [progressResult, historyResult, triggerResult] = await Promise.all([
    progressQuery,
    historyQuery,
    triggerQuery,
  ]);
  if (progressResult.error) throw progressResult.error;
  if (historyResult.error) throw historyResult.error;
  if (triggerResult.error) throw triggerResult.error;

  return {
    progress: (progressResult.data ?? []) as ConstructionWorkspaceRow[],
    history: (historyResult.data ?? []) as ConstructionHistoryRow[],
    triggers: (triggerResult.data ?? []) as CollectionConstructionTriggerRow[],
  };
}

export function useRefreshUnits() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["units"] }),
      queryClient.invalidateQueries({ queryKey: ["unit-detail"] }),
    ]);
}

export async function saveUnitEdit(payload: UnitFieldEditPayload) {
  const { error } = await supabase.from("unit_field_edits").upsert(payload, {
    onConflict: "unit_id",
  });
  if (error) throw error;
}

export async function saveCustomerEdit(payload: CustomerFieldEditPayload) {
  const { error } = await supabase.from("customer_field_edits").upsert(payload, {
    onConflict: "unit_id",
  });
  if (error) throw error;
}

export async function saveIssueReview(
  issueId: string,
  status: IssueReview["status"],
  reviewNote: string | null,
  userId: string,
) {
  const { error } = await supabase.from("issue_reviews").upsert(
    {
      issue_id: issueId,
      status,
      review_note: reviewNote,
      updated_by: userId,
    },
    { onConflict: "issue_id" },
  );
  if (error) throw error;
}

async function readCustomer(unitId: string, role: AppRole | null | undefined) {
  if (canViewPii(role)) {
    const { data, error } = await supabase
      .from("effective_customers_privileged")
      .select("*")
      .eq("unit_id", unitId)
      .maybeSingle();

    if (error) throw error;
    return { customer: data as CustomerPrivileged | null, mode: "privileged" as const };
  }

  const { data, error } = await supabase
    .from("customer_redactions")
    .select("*")
    .eq("unit_id", unitId)
    .maybeSingle();

  if (error) throw error;
  return { customer: data as CustomerRedacted | null, mode: "redacted" as const };
}

async function readIssueReviews(issueIds: string[]) {
  if (!issueIds.length) return [];

  const { data, error } = await supabase
    .from("issue_reviews")
    .select("issue_id,status,review_note")
    .in("issue_id", issueIds);

  if (error) throw error;
  return (data ?? []) as IssueReview[];
}
