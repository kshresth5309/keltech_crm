import type {
  BookingCancelDraft,
  BookingPaymentPlanDraftLine,
  BookingValidationResult,
  BookingWorkflowDraft,
} from "./types";

type OperationalBookingDraftSource = {
  bookingId: string;
  unitId: string;
  bookingDate: string | null;
  bbaDate: string | null;
  agreementDate: string | null;
  brokerRaw: string | null;
  fundingRaw: string | null;
  fundingBucket: string | null;
  statusRaw: string | null;
  statusBucket: string | null;
  bookingNote: string | null;
  primaryCustomer?: {
    nameRaw: string | null;
    mobileRaw: string | null;
    emailRaw: string | null;
    panRaw: string | null;
    uidRaw: string | null;
    addressRaw: string | null;
    cityRaw: string | null;
  } | null;
  paymentPlanLines: Array<{
    dueDate: string | null;
    milestoneRaw: string | null;
    basisRaw: string | null;
    duePercent: number | string | null;
    baseAmount: number | string | null;
    serviceTaxAmount: number | string | null;
    gstPercent: number | string | null;
    gstAmount: number | string | null;
    totalAmount: number | string | null;
  }>;
};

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

export function createBookingDraftFromOperationalBooking(
  source: OperationalBookingDraftSource,
): BookingWorkflowDraft {
  const draft = createEmptyBookingDraft(source.unitId);
  const primaryCustomer = source.primaryCustomer;

  return {
    ...draft,
    bookingId: source.bookingId,
    bookingDate: source.bookingDate ?? "",
    bbaDate: source.bbaDate ?? "",
    agreementDate: source.agreementDate ?? "",
    brokerRaw: source.brokerRaw ?? "",
    fundingRaw: source.fundingRaw ?? "",
    fundingBucket: source.fundingBucket ?? "",
    statusRaw: source.statusRaw ?? "Booked",
    statusBucket: source.statusBucket ?? "sold",
    bookingNote: source.bookingNote ?? "",
    customers: [
      {
        applicantKind: "primary",
        sequenceNo: 1,
        nameRaw: primaryCustomer?.nameRaw ?? "",
        mobileRaw: primaryCustomer?.mobileRaw ?? "",
        emailRaw: primaryCustomer?.emailRaw ?? "",
        panRaw: primaryCustomer?.panRaw ?? "",
        uidRaw: primaryCustomer?.uidRaw ?? "",
        addressRaw: primaryCustomer?.addressRaw ?? "",
        cityRaw: primaryCustomer?.cityRaw ?? "",
      },
    ],
    paymentPlanLines: source.paymentPlanLines.map((line, index) => ({
      localId: `existing-${index + 1}`,
      dueDate: line.dueDate ?? "",
      milestoneRaw: line.milestoneRaw ?? "",
      basisRaw: line.basisRaw ?? "",
      duePercent: stringValue(line.duePercent),
      baseAmount: stringValue(line.baseAmount),
      serviceTaxAmount: stringValue(line.serviceTaxAmount),
      gstPercent: stringValue(line.gstPercent),
      gstAmount: stringValue(line.gstAmount),
      totalAmount: stringValue(line.totalAmount),
    })),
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
  return buildOperationalBookingPayload(draft);
}

export function buildUpdateOperationalBookingPayload(draft: BookingWorkflowDraft) {
  return {
    booking_id: draft.bookingId,
    ...buildOperationalBookingPayload(draft),
  };
}

export function validateBookingCancelDraft(cancellationNote: string): BookingValidationResult {
  const errors: string[] = [];
  if (!cancellationNote.trim()) errors.push("Cancellation note is required.");
  return { valid: errors.length === 0, errors };
}

export function buildCancelOperationalBookingPayload(draft: BookingCancelDraft) {
  return {
    booking_id: draft.bookingId,
    cancellation_note: draft.cancellationNote.trim(),
  };
}

function buildOperationalBookingPayload(draft: BookingWorkflowDraft) {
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

function stringValue(value: number | string | null | undefined) {
  return value === null || value === undefined ? "" : String(value);
}
