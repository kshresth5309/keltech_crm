import { useMemo, useState } from "react";
import { AlertTriangle, CalendarPlus, Edit3, FileSpreadsheet, Pencil, RefreshCw } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import type { AppProfile } from "../auth/profile";
import { canManageBookings, canViewPii } from "../../lib/roles";
import { compactText, formatCurrency, formatDate, formatNumber, formatPercent } from "../../lib/format";
import { BookingWorkflowDrawer } from "../bookings/BookingWorkflowDrawer";
import { saveIssueReview, useUnitDetail } from "./api";
import { CustomerEditDrawer, UnitEditDrawer } from "./EditDrawers";
import { ExpandableSection } from "./ExpandableSection";
import { LedgerMiniTable } from "./LedgerMiniTable";
import { SourceTraceBlock } from "./SourceTraceBlock";
import {
  ledgerTotal,
  paymentPlanDueAmount,
  statusLabel,
  subStatusLabel,
} from "./ledger";
import { demandColumns, paymentPlanColumns, receiptColumns } from "./ledgerColumns";
import { StatusBadge } from "./StatusBadge";
import type {
  CustomerPrivileged,
  CustomerRedacted,
  ImportIssue,
  IssueReview,
  UnitRow,
} from "./types";

type UnitDetailProps = {
  unit: UnitRow | null;
  profile: AppProfile;
};

export function UnitDetail({ unit, profile }: UnitDetailProps) {
  const { session } = useAuth();
  const detail = useUnitDetail(unit?.unit_id ?? null, profile.role);
  const [unitDrawerOpen, setUnitDrawerOpen] = useState(false);
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [bookingDrawerOpen, setBookingDrawerOpen] = useState(false);

  const totals = useMemo(() => {
    const demands = ledgerTotal(detail.data?.demands ?? [], "demand_amount");
    const receipts = ledgerTotal(detail.data?.receipts ?? [], "credit_amount");
    const paymentPlan = (detail.data?.paymentPlan ?? []).reduce(
      (sum, row) => sum + (paymentPlanDueAmount(row) ?? 0),
      0,
    );
    return { demands, receipts, paymentPlan };
  }, [detail.data]);

  if (!unit) {
    return (
      <aside className="detail-panel empty">
        <FileSpreadsheet size={26} />
        <h2>Select a unit</h2>
        <p>Choose a row to open booking, ledger, issue, and source trace details.</p>
      </aside>
    );
  }

  const customer = detail.data?.customer ?? null;
  const privilegedCustomer =
    detail.data?.customerMode === "privileged" ? (customer as CustomerPrivileged | null) : null;
  const hasDemandRows = (detail.data?.demands.length ?? 0) > 0;
  const hasReceiptRows = (detail.data?.receipts.length ?? 0) > 0;
  const paymentPlanHasAmounts = (detail.data?.paymentPlan ?? []).some((row) => paymentPlanDueAmount(row) !== null);
  const paymentPlanTotalLabel = paymentPlanHasAmounts ? `Total ${formatCurrency(totals.paymentPlan)}` : undefined;
  const demandMetric = hasDemandRows ? totals.demands : unit.total_due_with_tax;
  const receiptMetric = hasReceiptRows ? totals.receipts : unit.amount_received_with_tax;
  const canCreateBooking = canManageBookings(profile.role) && Boolean(detail.data) && !detail.data?.booking;

  return (
    <aside className="detail-panel">
      <header className="detail-header">
        <div>
          <div className="title-row">
            <h2>{unit.unit_id}</h2>
            <StatusBadge value={statusLabel(unit.status_bucket)} />
          </div>
          <p>
            Tower {unit.tower} · Floor {compactText(unit.floor_raw)} · {compactText(unit.unit_type_raw)} ·{" "}
            {formatNumber(unit.super_area_sq_ft, " sq.ft.")}
          </p>
        </div>
        <div className="detail-actions">
          {canCreateBooking ? (
            <button type="button" className="secondary-button compact" onClick={() => setBookingDrawerOpen(true)}>
              <CalendarPlus size={15} />
              Book Unit
            </button>
          ) : null}
          <button type="button" className="secondary-button compact" onClick={() => setUnitDrawerOpen(true)}>
            <Pencil size={15} />
            Edit
          </button>
        </div>
      </header>

      {detail.isLoading ? (
        <div className="loading-block">
          <RefreshCw className="spin" size={18} />
          Loading ledger detail
        </div>
      ) : detail.error ? (
        <div className="form-error">{detail.error.message}</div>
      ) : (
        <>
          <section className="metric-grid">
            <Metric label="Balance" value={formatCurrency(unit.balance_amount)} tone="green" />
            <Metric label="Demand" value={formatCurrency(demandMetric)} tone="red" />
            <Metric label="Receipts" value={formatCurrency(receiptMetric)} tone="blue" />
            <Metric label="Due %" value={formatPercent(unit.bsp_due_pct ?? unit.total_received_pct)} tone="amber" />
          </section>

          <div className="detail-grid">
            <Section title="Customer & Booking" action={canViewPii(profile.role) ? "Edit Customer" : undefined} onAction={() => setCustomerDrawerOpen(true)}>
              <Fact label="Customer" value={customerName(customer)} />
              <Fact label="Mobile" value={customerMobile(customer)} />
              <Fact label="Email" value={customerEmail(customer)} />
              <Fact label="City" value={customerCity(customer)} />
              <Fact label="Booking Date" value={formatDate(detail.data?.booking?.booking_date)} />
              <Fact label="BBA / Agreement" value={formatDate(detail.data?.booking?.bba_date ?? detail.data?.booking?.agreement_date)} />
              <Fact label="Broker" value={compactText(detail.data?.booking?.broker_raw ?? unit.broker_raw)} />
            </Section>

            <Section title="Loan / Funding">
              <Fact label="Funding Type" value={compactText(detail.data?.loan?.funding_raw ?? unit.funding_raw)} />
              <Fact label="Lender" value={compactText(detail.data?.loan?.lender_raw)} />
              <Fact label="Branch" value={compactText(detail.data?.loan?.loan_branch_raw)} />
              <Fact label="Sanction Amount" value={formatCurrency(detail.data?.loan?.sanction_amount)} />
              <Fact label="Sanction Date" value={formatDate(detail.data?.loan?.sanction_date)} />
            </Section>

            <Section title="Ledger Summary">
              <Fact label="Demand Rows" value={String(detail.data?.demands.length ?? 0)} />
              <Fact label="Receipt Rows" value={String(detail.data?.receipts.length ?? 0)} />
              <Fact label="Total Payable" value={formatCurrency(unit.total_due_with_tax)} />
              <Fact label="Total Received" value={formatCurrency(unit.amount_received_with_tax)} />
              <Fact label="Price PSF" value={formatCurrency(unit.price_psf)} />
            </Section>

            <Section title="Sales & Area">
              <Fact label="BBA Area" value={formatNumber(unit.area_bba_sq_ft, " sq.ft.")} />
              <Fact label="Super Area" value={formatNumber(unit.super_area_sq_ft, " sq.ft.")} />
              <Fact label="Area Diff" value={formatNumber(unit.diff_area_sq_ft, " sq.ft.")} />
              <Fact label="Unit Type" value={compactText(unit.unit_type_raw)} />
              <Fact label="Status" value={statusLabel(unit.status_bucket)} />
              <Fact label="Sub-status" value={subStatusLabel(unit.current_status_raw)} />
            </Section>
          </div>

          <section className="lower-grid">
            <Remarks remarks={detail.data?.remarks ?? []} />
            <Issues
              issues={detail.data?.issues ?? []}
              reviews={detail.data?.issueReviews ?? []}
              userId={session?.user.id ?? ""}
              onSaved={() => detail.refetch()}
            />
          </section>

          <section className="ledger-sections">
            <ExpandableSection
              title="Demands"
              count={detail.data?.demands.length ?? 0}
              totalLabel={`Total ${formatCurrency(totals.demands)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.demands ?? []}
                columns={demandColumns}
                emptyText="No demand rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>

            <ExpandableSection
              title="Receipts"
              count={detail.data?.receipts.length ?? 0}
              totalLabel={`Total ${formatCurrency(totals.receipts)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.receipts ?? []}
                columns={receiptColumns}
                emptyText="No receipt rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>

            <ExpandableSection
              title="Payment Plan"
              count={detail.data?.paymentPlan.length ?? 0}
              totalLabel={paymentPlanTotalLabel}
            >
              <LedgerMiniTable
                rows={detail.data?.paymentPlan ?? []}
                columns={paymentPlanColumns}
                emptyText="No payment plan milestones captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
          </section>

          <SourceTraceBlock unit={unit} />
        </>
      )}

      {session?.user.id ? (
        <>
          <UnitEditDrawer
            open={unitDrawerOpen}
            onClose={() => setUnitDrawerOpen(false)}
            unit={unit}
            userId={session.user.id}
          />
          <CustomerEditDrawer
            open={customerDrawerOpen}
            onClose={() => setCustomerDrawerOpen(false)}
            role={profile.role}
            unitId={unit.unit_id}
            customer={privilegedCustomer}
            userId={session.user.id}
          />
          <BookingWorkflowDrawer
            open={bookingDrawerOpen}
            unitId={unit.unit_id}
            onClose={() => setBookingDrawerOpen(false)}
          />
        </>
      ) : null}
    </aside>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`metric-card ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Section({
  title,
  children,
  action,
  onAction,
}: {
  title: string;
  children: React.ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <section className="detail-card">
      <div className="section-title-row">
        <h3>{title}</h3>
        {action ? (
          <button type="button" className="text-button" onClick={onAction}>
            <Edit3 size={14} />
            {action}
          </button>
        ) : null}
      </div>
      <div className="fact-list">{children}</div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="fact-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Remarks({ remarks }: { remarks: UnitDetailDataRemarks }) {
  return (
    <section className="detail-card">
      <h3>Office Remarks ({remarks.length})</h3>
      <div className="remark-list">
        {remarks.slice(0, 4).map((remark) => (
          <div key={remark.id} className="remark-item">
            <span>
              {formatDate(remark.print_date)} · {remark.remark_source}
            </span>
            <p>{remark.remark_text}</p>
          </div>
        ))}
        {!remarks.length ? <p className="muted">No remarks captured for this unit.</p> : null}
      </div>
    </section>
  );
}

type UnitDetailDataRemarks = NonNullable<ReturnType<typeof useUnitDetail>["data"]>["remarks"];

function Issues({
  issues,
  reviews,
  userId,
  onSaved,
}: {
  issues: ImportIssue[];
  reviews: IssueReview[];
  userId: string;
  onSaved: () => void;
}) {
  const [savingIssueId, setSavingIssueId] = useState<string | null>(null);
  const reviewMap = new Map(reviews.map((review) => [review.issue_id, review]));

  async function handleStatus(issue: ImportIssue, status: IssueReview["status"]) {
    setSavingIssueId(issue.id);
    await saveIssueReview(issue.id, status, issue.recommended_action ?? issue.details, userId);
    setSavingIssueId(null);
    onSaved();
  }

  return (
    <section className="detail-card">
      <h3>Import Issues ({issues.length})</h3>
      <div className="issue-list">
        {issues.slice(0, 6).map((issue) => {
          const review = reviewMap.get(issue.id);
          const status = review?.status ?? issue.status;
          return (
            <div key={issue.id} className={`issue-item ${issue.severity}`}>
              <AlertTriangle size={15} />
              <div>
                <strong>{issue.issue_type.replace(/_/g, " ")}</strong>
                <span>{issue.details || issue.recommended_action || "Review required"}</span>
              </div>
              <select
                value={status}
                disabled={savingIssueId === issue.id}
                onChange={(event) => handleStatus(issue, event.target.value as IssueReview["status"])}
              >
                <option value="open">Open</option>
                <option value="accepted">Accepted</option>
                <option value="resolved">Resolved</option>
                <option value="ignored">Ignored</option>
              </select>
            </div>
          );
        })}
        {!issues.length ? <p className="muted">No import issues for this unit.</p> : null}
      </div>
    </section>
  );
}

function customerName(customer: CustomerPrivileged | CustomerRedacted | null) {
  if (!customer) return "—";
  return "name_raw" in customer ? compactText(customer.name_raw) : compactText(customer.name_masked);
}

function customerMobile(customer: CustomerPrivileged | CustomerRedacted | null) {
  if (!customer) return "—";
  return "mobile_raw" in customer ? compactText(customer.mobile_raw) : compactText(customer.mobile_masked);
}

function customerEmail(customer: CustomerPrivileged | CustomerRedacted | null) {
  if (!customer) return "—";
  return "email_raw" in customer ? compactText(customer.email_raw) : compactText(customer.email_masked);
}

function customerCity(customer: CustomerPrivileged | CustomerRedacted | null) {
  if (!customer) return "—";
  return compactText(customer.city_raw);
}
