import type {
  BookingPaymentPlanDraftLine,
  BookingValidationResult,
  BookingWorkflowDraft,
} from "./types";

export function createEmptyBookingDraft(unitId: string): BookingWorkflowDraft {
  return {
    unitId,
    bookingDate: "",
    bbaDate: "",
    agreementDate: "",
    brokerRaw: "",
    fundingRaw: "",
    fundingBucket: "",
    statusRaw: "Booked",
    statusBucket: "sold",
    bookingNote: "",
    paymentPlanNote: "",
    customers: [
      {
        applicantKind: "primary",
        sequenceNo: 1,
        nameRaw: "",
        mobileRaw: "",
        emailRaw: "",
        panRaw: "",
        uidRaw: "",
        addressRaw: "",
        cityRaw: "",
      },
    ],
    paymentPlanLines: [],
  };
}

export function validateBookingDraft(draft: BookingWorkflowDraft): BookingValidationResult {
  const errors: string[] = [];
  const primaryCustomer = draft.customers.find((customer) => customer.applicantKind === "primary");

  if (!draft.bookingDate.trim()) errors.push("Booking date is required.");
  if (!primaryCustomer?.nameRaw.trim() && !primaryCustomer?.mobileRaw.trim()) {
    errors.push("Primary customer name or mobile is required.");
  }
  if (!draft.paymentPlanLines.length) errors.push("At least one payment-plan row is required.");

  return { valid: errors.length === 0, errors };
}

export function buildCreateOperationalBookingPayload(draft: BookingWorkflowDraft) {
  return {
    unit_id: draft.unitId,
    booking_date: blankToNull(draft.bookingDate),
    bba_date: blankToNull(draft.bbaDate),
    agreement_date: blankToNull(draft.agreementDate),
    broker_raw: blankToNull(draft.brokerRaw),
    funding_raw: blankToNull(draft.fundingRaw),
    funding_bucket: blankToNull(draft.fundingBucket),
    status_raw: blankToNull(draft.statusRaw) ?? "Booked",
    status_bucket: blankToNull(draft.statusBucket) ?? "sold",
    booking_note: blankToNull(draft.bookingNote),
    payment_plan_note: blankToNull(draft.paymentPlanNote),
    customers: draft.customers.map((customer) => ({
      applicant_kind: customer.applicantKind,
      sequence_no: customer.sequenceNo,
      name_raw: blankToNull(customer.nameRaw),
      mobile_raw: blankToNull(customer.mobileRaw),
      email_raw: blankToNull(customer.emailRaw),
      pan_raw: blankToNull(customer.panRaw),
      uid_raw: blankToNull(customer.uidRaw),
      address_raw: blankToNull(customer.addressRaw),
      city_raw: blankToNull(customer.cityRaw),
    })),
    payment_plan_lines: draft.paymentPlanLines.map((line, index) => buildPaymentPlanLinePayload(line, index)),
  };
}

function buildPaymentPlanLinePayload(line: BookingPaymentPlanDraftLine, index: number) {
  return {
    sequence_no: index + 1,
    due_date: blankToNull(line.dueDate),
    milestone_raw: line.milestoneRaw,
    basis_raw: blankToNull(line.basisRaw),
    due_percent: parseNullableNumber(line.duePercent),
    base_amount: parseNullableNumber(line.baseAmount),
    service_tax_amount: parseNullableNumber(line.serviceTaxAmount),
    gst_percent: parseNullableNumber(line.gstPercent),
    gst_amount: parseNullableNumber(line.gstAmount),
    total_amount: parseNullableNumber(line.totalAmount),
    raw_values: {
      dueDate: line.dueDate,
      milestoneRaw: line.milestoneRaw,
      basisRaw: line.basisRaw,
      duePercent: line.duePercent,
      baseAmount: line.baseAmount,
      serviceTaxAmount: line.serviceTaxAmount,
      gstPercent: line.gstPercent,
      gstAmount: line.gstAmount,
      totalAmount: line.totalAmount,
    },
  };
}

function blankToNull(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseNullableNumber(value: string) {
  const trimmed = value.replace(/,/g, "").trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}
