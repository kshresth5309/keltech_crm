import { FormEvent, useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { compactText, formatCurrency, formatPercent } from "../../lib/format";
import { normalizePaymentPlan } from "../units/paymentPlanNormalizer";
import { createOperationalBooking, updateOperationalBooking, useRefreshBookingWorkflow } from "./api";
import { createEmptyBookingDraft, validateBookingDraft } from "./bookingWorkflowModel";
import type {
  BookingCustomerDraft,
  BookingPaymentPlanDraftLine,
  BookingWorkflowDraft,
} from "./types";

type BookingWorkflowDrawerProps = {
  open: boolean;
  unitId: string;
  initialDraft?: BookingWorkflowDraft | null;
  onClose: () => void;
};

type CustomerTextField = Exclude<keyof BookingCustomerDraft, "applicantKind" | "sequenceNo">;

export function BookingWorkflowDrawer({ open, unitId, initialDraft, onClose }: BookingWorkflowDrawerProps) {
  const refresh = useRefreshBookingWorkflow();
  const [draft, setDraft] = useState<BookingWorkflowDraft>(() => initialDraft ?? createEmptyBookingDraft(unitId));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const isEdit = Boolean(draft.bookingId);

  useEffect(() => {
    if (open) {
      setDraft(initialDraft ?? createEmptyBookingDraft(unitId));
      setErrors([]);
    }
  }, [open, unitId, initialDraft]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateBookingDraft(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      if (draft.bookingId) {
        await updateOperationalBooking(draft);
      } else {
        await createOperationalBooking(draft);
      }
      await refresh();
      onClose();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to create booking."]);
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof BookingWorkflowDraft>(key: K, value: BookingWorkflowDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updatePrimaryCustomer(key: CustomerTextField, value: string) {
    setDraft((current) => ({
      ...current,
      customers: [{ ...current.customers[0], [key]: value }],
    }));
  }

  function addPaymentPlanLine() {
    setDraft((current) => ({
      ...current,
      paymentPlanLines: [...current.paymentPlanLines, createPaymentPlanLine()],
    }));
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer booking-drawer" aria-label={`Book ${unitId}`}>
        <div className="drawer-header">
          <h2>{isEdit ? "Edit Booking" : "Book"} {unitId}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close">
            <X size={17} />
          </button>
        </div>

        <form className="drawer-form booking-form" onSubmit={handleSubmit}>
          <section className="booking-form-section">
            <h3>Customer</h3>
            <Field label="Name" value={draft.customers[0].nameRaw} onChange={(value) => updatePrimaryCustomer("nameRaw", value)} />
            <Field label="Mobile" value={draft.customers[0].mobileRaw} onChange={(value) => updatePrimaryCustomer("mobileRaw", value)} />
            <Field label="Email" value={draft.customers[0].emailRaw} onChange={(value) => updatePrimaryCustomer("emailRaw", value)} />
            <Field label="PAN" value={draft.customers[0].panRaw} onChange={(value) => updatePrimaryCustomer("panRaw", value)} />
            <Field label="UID" value={draft.customers[0].uidRaw} onChange={(value) => updatePrimaryCustomer("uidRaw", value)} />
            <Field label="City" value={draft.customers[0].cityRaw} onChange={(value) => updatePrimaryCustomer("cityRaw", value)} />
            <label>
              <span>Address</span>
              <textarea
                rows={3}
                value={draft.customers[0].addressRaw}
                onChange={(event) => updatePrimaryCustomer("addressRaw", event.target.value)}
              />
            </label>
          </section>

          <section className="booking-form-section">
            <h3>Booking</h3>
            <Field label="Booking Date" type="date" value={draft.bookingDate} onChange={(value) => update("bookingDate", value)} />
            <Field label="BBA Date" type="date" value={draft.bbaDate} onChange={(value) => update("bbaDate", value)} />
            <Field label="Agreement Date" type="date" value={draft.agreementDate} onChange={(value) => update("agreementDate", value)} />
            <Field label="Broker / Source" value={draft.brokerRaw} onChange={(value) => update("brokerRaw", value)} />
            <Field label="Funding" value={draft.fundingRaw} onChange={(value) => update("fundingRaw", value)} />
            <Field label="Funding Bucket" value={draft.fundingBucket} onChange={(value) => update("fundingBucket", value)} />
            <Field label="Status Raw" value={draft.statusRaw} onChange={(value) => update("statusRaw", value)} />
            <Field label="Status Bucket" value={draft.statusBucket} onChange={(value) => update("statusBucket", value)} />
            <label>
              <span>Booking Note</span>
              <textarea
                rows={3}
                value={draft.bookingNote}
                onChange={(event) => update("bookingNote", event.target.value)}
              />
            </label>
          </section>

          <section className="booking-form-section booking-payment-plan-section">
            <div className="section-title-row">
              <h3>Payment Plan</h3>
              <button type="button" className="text-button" onClick={addPaymentPlanLine}>
                <Plus size={14} />
                Add Row
              </button>
            </div>
            <PaymentPlanEditor
              lines={draft.paymentPlanLines}
              onChange={(paymentPlanLines) => update("paymentPlanLines", paymentPlanLines)}
            />
            <label>
              <span>Payment Plan Note</span>
              <textarea
                rows={3}
                value={draft.paymentPlanNote}
                onChange={(event) => update("paymentPlanNote", event.target.value)}
              />
            </label>
          </section>

          {errors.length ? (
            <div className="form-error">
              {errors.map((error) => (
                <div key={error}>{error}</div>
              ))}
            </div>
          ) : null}

          <button type="submit" className="primary-button" disabled={saving}>
            {isEdit ? "Save booking" : "Create booking"}
          </button>
        </form>
      </aside>
    </div>
  );
}

function PaymentPlanEditor({
  lines,
  onChange,
}: {
  lines: BookingPaymentPlanDraftLine[];
  onChange: (lines: BookingPaymentPlanDraftLine[]) => void;
}) {
  if (!lines.length) return <p className="muted">No payment-plan rows added.</p>;

  function updateLine(index: number, key: keyof BookingPaymentPlanDraftLine, value: string) {
    onChange(lines.map((line, lineIndex) => (lineIndex === index ? { ...line, [key]: value } : line)));
  }

  function removeLine(index: number) {
    onChange(lines.filter((_, lineIndex) => lineIndex !== index));
  }

  return (
    <div className="booking-plan-list">
      {lines.map((line, index) => {
        const normalized = normalizePaymentPlan({
          due_date: line.dueDate || null,
          milestone_raw: line.milestoneRaw,
          basis_raw: line.basisRaw || null,
          due_percent: line.duePercent || null,
          base_amount: line.baseAmount || null,
          service_tax_amount: line.serviceTaxAmount || null,
          gst_percent: line.gstPercent || null,
          gst_amount: line.gstAmount || null,
          total_amount: line.totalAmount || null,
          raw_values: line,
        });

        return (
          <div className="booking-plan-row" key={line.localId}>
            <Field label="Date" type="date" value={line.dueDate} onChange={(value) => updateLine(index, "dueDate", value)} />
            <Field label="Milestone" value={line.milestoneRaw} onChange={(value) => updateLine(index, "milestoneRaw", value)} />
            <Field label="Basis" value={line.basisRaw} onChange={(value) => updateLine(index, "basisRaw", value)} />
            <Field label="Due %" value={line.duePercent} onChange={(value) => updateLine(index, "duePercent", value)} />
            <Field label="Base" value={line.baseAmount} onChange={(value) => updateLine(index, "baseAmount", value)} />
            <Field label="Service Tax" value={line.serviceTaxAmount} onChange={(value) => updateLine(index, "serviceTaxAmount", value)} />
            <Field label="GST %" value={line.gstPercent} onChange={(value) => updateLine(index, "gstPercent", value)} />
            <Field label="GST" value={line.gstAmount} onChange={(value) => updateLine(index, "gstAmount", value)} />
            <Field label="Total" value={line.totalAmount} onChange={(value) => updateLine(index, "totalAmount", value)} />
            <div className="booking-plan-preview">
              <span>{compactText(normalized.normalizedBucket)}</span>
              <span>{compactText(normalized.constructionStage)}</span>
              <span>{formatPercent(normalized.duePercent)}</span>
              <span>{formatCurrency(normalized.totalAmount)}</span>
            </div>
            <button type="button" className="icon-button" title="Remove row" onClick={() => removeLine(index)}>
              <Trash2 size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label>
      <span>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function createPaymentPlanLine(): BookingPaymentPlanDraftLine {
  return {
    localId: crypto.randomUUID(),
    dueDate: "",
    milestoneRaw: "",
    basisRaw: "",
    duePercent: "",
    baseAmount: "",
    serviceTaxAmount: "",
    gstPercent: "",
    gstAmount: "",
    totalAmount: "",
  };
}
