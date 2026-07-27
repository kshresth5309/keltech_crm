import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Ban, CalendarPlus, Edit3, FileClock, FileSpreadsheet, Pencil, RefreshCw, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import type { AppProfile } from "../auth/profile";
import { canManageBookings, canManageReceipts, canViewPii } from "../../lib/roles";
import { compactText, formatCurrency, formatDate, formatNumber, formatPercent } from "../../lib/format";
import { cancelOperationalBooking, useRefreshBookingWorkflow } from "../bookings/api";
import { BookingWorkflowDrawer } from "../bookings/BookingWorkflowDrawer";
import { createBookingDraftFromOperationalBooking, validateBookingCancelDraft } from "../bookings/bookingWorkflowModel";
import type { BookingWorkflowDraft } from "../bookings/types";
import { cancelOperationalReceipt, useRefreshReceiptWorkflow } from "../receipts/api";
import { ReceiptWorkflowDrawer } from "../receipts/ReceiptWorkflowDrawer";
import {
  createEmptyReceiptDraft,
  createReceiptDraftFromOperationalReceipt,
  validateReceiptCancelDraft,
} from "../receipts/receiptWorkflowModel";
import type { ReceiptWorkflowDraft } from "../receipts/types";
import { ConstructionUnitVisibility } from "../construction/ConstructionUnitVisibility";
import { UnitDocumentsSection } from "../documents/UnitDocumentsSection";
import { UnitHistoryPanel } from "../history/UnitHistoryPanel";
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
  OperationalBookingHistoryRow,
  OperationalPaymentPlanVersionHistoryRow,
  OperationalReceiptHistoryRow,
  UnitRow,
} from "./types";

type UnitDetailProps = {
  unit: UnitRow | null;
  profile: AppProfile;
};

type ReceiptCancelDraftState = {
  receiptId: string;
  unitId: string;
  modeOfPaymentRaw: string | null;
};

export function UnitDetail({ unit, profile }: UnitDetailProps) {
  const { session } = useAuth();
  const detail = useUnitDetail(unit?.unit_id ?? null, profile.role);
  const refreshBookingWorkflow = useRefreshBookingWorkflow();
  const refreshReceiptWorkflow = useRefreshReceiptWorkflow();
  const [unitDrawerOpen, setUnitDrawerOpen] = useState(false);
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [bookingDrawerOpen, setBookingDrawerOpen] = useState(false);
  const [bookingEditDraft, setBookingEditDraft] = useState<BookingWorkflowDraft | null>(null);
  const [bookingCancelOpen, setBookingCancelOpen] = useState(false);
  const [receiptDrawerOpen, setReceiptDrawerOpen] = useState(false);
  const [receiptEditDraft, setReceiptEditDraft] = useState<ReceiptWorkflowDraft | null>(null);
  const [receiptCancelDraft, setReceiptCancelDraft] = useState<ReceiptCancelDraftState | null>(null);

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
  const activeOperationalBooking =
    detail.data?.bookingHistory.find((booking) => booking.workflow_status === "active") ?? null;
  const canCreateBooking = canManageBookings(profile.role) && Boolean(detail.data) && !detail.data?.booking;
  const canEditOperationalBooking = canManageBookings(profile.role) && Boolean(activeOperationalBooking);
  const canManageUnitReceipts = canManageReceipts(profile.role) && Boolean(detail.data);

  function openCreateBooking() {
    setBookingEditDraft(null);
    setBookingDrawerOpen(true);
  }

  function openEditBooking() {
    if (!activeOperationalBooking) return;
    setBookingEditDraft(
      createBookingDraftFromOperationalBooking({
        bookingId: activeOperationalBooking.id,
        unitId: activeOperationalBooking.unit_id,
        bookingDate: activeOperationalBooking.booking_date,
        bbaDate: activeOperationalBooking.bba_date,
        agreementDate: activeOperationalBooking.agreement_date,
        brokerRaw: activeOperationalBooking.broker_raw,
        fundingRaw: activeOperationalBooking.funding_raw,
        fundingBucket: activeOperationalBooking.funding_bucket,
        statusRaw: activeOperationalBooking.status_raw,
        statusBucket: activeOperationalBooking.status_bucket,
        bookingNote: activeOperationalBooking.booking_note,
        primaryCustomer: privilegedCustomer
          ? {
              nameRaw: privilegedCustomer.name_raw,
              mobileRaw: privilegedCustomer.mobile_raw,
              emailRaw: privilegedCustomer.email_raw,
              panRaw: privilegedCustomer.pan_raw,
              uidRaw: privilegedCustomer.uid_raw,
              addressRaw: privilegedCustomer.address_raw,
              cityRaw: privilegedCustomer.city_raw,
            }
          : null,
        paymentPlanLines: (detail.data?.paymentPlan ?? []).map((line) => ({
          dueDate: line.due_date,
          milestoneRaw: line.milestone_raw,
          basisRaw: line.basis_raw,
          duePercent: line.due_percent,
          baseAmount: line.base_amount,
          serviceTaxAmount: line.service_tax_amount,
          gstPercent: line.gst_percent,
          gstAmount: line.gst_amount,
          totalAmount: line.total_amount ?? line.due_amount,
        })),
      }),
    );
    setBookingDrawerOpen(true);
  }

  async function handleCancelBooking(cancellationNote: string) {
    if (!activeOperationalBooking) return;
    await cancelOperationalBooking({
      bookingId: activeOperationalBooking.id,
      cancellationNote,
    });
    await refreshBookingWorkflow();
    setBookingCancelOpen(false);
  }

  function openCreateReceipt() {
    if (!unit) return;
    setReceiptEditDraft(createEmptyReceiptDraft(unit.unit_id));
    setReceiptDrawerOpen(true);
  }

  function openEditReceipt(receipt: OperationalReceiptHistoryRow) {
    setReceiptEditDraft(
      createReceiptDraftFromOperationalReceipt({
        id: receipt.id,
        unitId: receipt.unit_id,
        receiptDate: receipt.receipt_date,
        receiptNoRaw: receipt.receipt_no_raw,
        modeOfPaymentRaw: receipt.mode_of_payment_raw,
        debitAmount: receipt.debit_amount,
        creditAmount: receipt.credit_amount,
        totalReceivedAmount: receipt.total_received_amount,
        receiptNote: receipt.receipt_note,
      }),
    );
    setReceiptDrawerOpen(true);
  }

  async function handleCancelReceipt(cancellationNote: string) {
    if (!receiptCancelDraft) return;
    await cancelOperationalReceipt({
      receiptId: receiptCancelDraft.receiptId,
      cancellationNote,
    });
    await refreshReceiptWorkflow();
    setReceiptCancelDraft(null);
  }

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
            <button type="button" className="secondary-button compact" onClick={openCreateBooking}>
              <CalendarPlus size={15} />
              Book Unit
            </button>
          ) : null}
          {canEditOperationalBooking ? (
            <>
              <button type="button" className="secondary-button compact" onClick={openEditBooking}>
                <Pencil size={15} />
                Edit Booking
              </button>
              <button type="button" className="secondary-button compact danger" onClick={() => setBookingCancelOpen(true)}>
                <Ban size={15} />
                Cancel Booking
              </button>
            </>
          ) : null}
          {canManageUnitReceipts ? (
            <button type="button" className="secondary-button compact" onClick={openCreateReceipt}>
              <CalendarPlus size={15} />
              Add Receipt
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

            <BookingHistoryCard
              bookings={detail.data?.bookingHistory ?? []}
              paymentPlanVersions={detail.data?.paymentPlanVersionHistory ?? []}
            />
            <ReceiptHistoryCard
              receipts={detail.data?.receiptHistory ?? []}
              canManage={canManageUnitReceipts}
              onEdit={openEditReceipt}
              onCancel={(receipt) =>
                setReceiptCancelDraft({
                  receiptId: receipt.id,
                  unitId: receipt.unit_id,
                  modeOfPaymentRaw: receipt.mode_of_payment_raw,
                })
              }
            />
          </div>

          <ConstructionUnitVisibility
            progress={detail.data?.constructionProgress ?? []}
            history={detail.data?.constructionHistory ?? []}
            triggers={detail.data?.constructionTriggers ?? []}
          />

          <UnitDocumentsSection unit={unit} role={profile.role} />

          <UnitHistoryPanel unitId={unit.unit_id} />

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
            initialDraft={bookingEditDraft}
            onClose={() => setBookingDrawerOpen(false)}
          />
          <BookingCancelDrawer
            open={bookingCancelOpen}
            booking={activeOperationalBooking}
            onClose={() => setBookingCancelOpen(false)}
            onSubmit={handleCancelBooking}
          />
          <ReceiptWorkflowDrawer
            open={receiptDrawerOpen}
            unitId={unit.unit_id}
            initialDraft={receiptEditDraft}
            onClose={() => setReceiptDrawerOpen(false)}
          />
          <ReceiptCancelDrawer
            draft={receiptCancelDraft}
            onClose={() => setReceiptCancelDraft(null)}
            onSubmit={handleCancelReceipt}
          />
        </>
      ) : null}
    </aside>
  );
}

function BookingHistoryCard({
  bookings,
  paymentPlanVersions,
}: {
  bookings: OperationalBookingHistoryRow[];
  paymentPlanVersions: OperationalPaymentPlanVersionHistoryRow[];
}) {
  return (
    <section className="detail-card booking-history-card">
      <div className="section-title-row">
        <h3>Booking History</h3>
        <FileClock size={15} />
      </div>
      {bookings.length ? (
        <div className="history-list">
          {bookings.slice(0, 4).map((booking) => (
            <div key={booking.id} className="history-item">
              <div>
                <strong>{statusLabel(booking.status_bucket)}</strong>
                <span>{booking.workflow_status.replace(/_/g, " ")}</span>
              </div>
              <p>
                {formatDate(booking.booking_date)} · {compactText(booking.status_raw)} · Plan v
                {booking.active_payment_plan_version_no ?? "-"} · {booking.active_payment_plan_line_count} rows ·{" "}
                {formatCurrency(booking.active_payment_plan_total)}
              </p>
              {booking.cancellation_note ? <p>{booking.cancellation_note}</p> : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No operational booking history.</p>
      )}

      {paymentPlanVersions.length ? (
        <div className="version-list">
          {paymentPlanVersions.slice(0, 5).map((version) => (
            <span key={version.id} className={`version-pill ${version.version_status}`}>
              v{version.version_no} · {version.version_status} · {version.line_count} rows ·{" "}
              {formatCurrency(version.total_amount)}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ReceiptHistoryCard({
  receipts,
  canManage,
  onEdit,
  onCancel,
}: {
  receipts: OperationalReceiptHistoryRow[];
  canManage: boolean;
  onEdit: (receipt: OperationalReceiptHistoryRow) => void;
  onCancel: (receipt: OperationalReceiptHistoryRow) => void;
}) {
  return (
    <section className="detail-card booking-history-card">
      <div className="section-title-row">
        <h3>Receipt History</h3>
        <FileClock size={15} />
      </div>
      {receipts.length ? (
        <div className="history-list">
          {receipts.slice(0, 5).map((receipt) => (
            <div key={receipt.id} className="history-item">
              <div>
                <strong>{compactText(receipt.mode_of_payment_raw ?? receipt.receipt_no_raw)}</strong>
                <span>{receipt.workflow_status.replace(/_/g, " ")}</span>
                {canManage && receipt.workflow_status === "active" ? (
                  <>
                    <button type="button" className="text-button" onClick={() => onEdit(receipt)}>
                      <Pencil size={14} />
                      Edit
                    </button>
                    <button type="button" className="text-button danger-text" onClick={() => onCancel(receipt)}>
                      <Ban size={14} />
                      Cancel
                    </button>
                  </>
                ) : null}
              </div>
              <p>
                {formatDate(receipt.receipt_date)} / Credit {formatCurrency(receipt.credit_amount)} / Debit{" "}
                {formatCurrency(receipt.debit_amount)} / Total {formatCurrency(receipt.total_received_amount)}
              </p>
              {receipt.receipt_note ? <p>{receipt.receipt_note}</p> : null}
              {receipt.cancellation_note ? <p>{receipt.cancellation_note}</p> : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No operational receipt history.</p>
      )}
    </section>
  );
}

function BookingCancelDrawer({
  open,
  booking,
  onClose,
  onSubmit,
}: {
  open: boolean;
  booking: OperationalBookingHistoryRow | null;
  onClose: () => void;
  onSubmit: (cancellationNote: string) => Promise<void>;
}) {
  const [cancellationNote, setCancellationNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setCancellationNote("");
      setErrors([]);
    }
  }, [open, booking?.id]);

  if (!open || !booking) return null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateBookingCancelDraft(cancellationNote);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      await onSubmit(cancellationNote);
      setCancellationNote("");
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to cancel booking."]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" aria-label={`Cancel booking ${booking.unit_id}`}>
        <div className="drawer-header">
          <h2>Cancel Booking {booking.unit_id}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close">
            <X size={17} />
          </button>
        </div>
        <form className="drawer-form" onSubmit={handleSubmit}>
          <label>
            <span>Cancellation Note</span>
            <textarea
              rows={5}
              value={cancellationNote}
              onChange={(event) => setCancellationNote(event.target.value)}
            />
          </label>
          {errors.length ? (
            <div className="form-error">
              {errors.map((error) => (
                <div key={error}>{error}</div>
              ))}
            </div>
          ) : null}
          <button type="submit" className="primary-button danger" disabled={saving}>
            Cancel booking
          </button>
        </form>
      </aside>
    </div>
  );
}

function ReceiptCancelDrawer({
  draft,
  onClose,
  onSubmit,
}: {
  draft: ReceiptCancelDraftState | null;
  onClose: () => void;
  onSubmit: (cancellationNote: string) => Promise<void>;
}) {
  const [cancellationNote, setCancellationNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (draft) {
      setCancellationNote("");
      setErrors([]);
    }
  }, [draft?.receiptId]);

  if (!draft) return null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateReceiptCancelDraft(cancellationNote);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      await onSubmit(cancellationNote);
      setCancellationNote("");
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to cancel receipt."]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" aria-label={`Cancel receipt ${draft.unitId}`}>
        <div className="drawer-header">
          <h2>Cancel Receipt {draft.unitId}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close">
            <X size={17} />
          </button>
        </div>
        <form className="drawer-form" onSubmit={handleSubmit}>
          <p className="muted">{compactText(draft.modeOfPaymentRaw)}</p>
          <label>
            <span>Cancellation Note</span>
            <textarea
              rows={5}
              value={cancellationNote}
              onChange={(event) => setCancellationNote(event.target.value)}
            />
          </label>
          {errors.length ? (
            <div className="form-error">
              {errors.map((error) => (
                <div key={error}>{error}</div>
              ))}
            </div>
          ) : null}
          <button type="submit" className="primary-button danger" disabled={saving}>
            Cancel receipt
          </button>
        </form>
      </aside>
    </div>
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
