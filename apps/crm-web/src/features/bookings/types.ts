export type BookingCustomerDraft = {
  applicantKind: "primary" | "co_applicant";
  sequenceNo: number;
  nameRaw: string;
  mobileRaw: string;
  emailRaw: string;
  panRaw: string;
  uidRaw: string;
  addressRaw: string;
  cityRaw: string;
};

export type BookingPaymentPlanDraftLine = {
  localId: string;
  dueDate: string;
  milestoneRaw: string;
  basisRaw: string;
  duePercent: string;
  baseAmount: string;
  serviceTaxAmount: string;
  gstPercent: string;
  gstAmount: string;
  totalAmount: string;
};

export type BookingWorkflowDraft = {
  bookingId?: string;
  unitId: string;
  bookingDate: string;
  bbaDate: string;
  agreementDate: string;
  brokerRaw: string;
  fundingRaw: string;
  fundingBucket: string;
  statusRaw: string;
  statusBucket: string;
  bookingNote: string;
  paymentPlanNote: string;
  customers: BookingCustomerDraft[];
  paymentPlanLines: BookingPaymentPlanDraftLine[];
};

export type BookingValidationResult = {
  valid: boolean;
  errors: string[];
};

export type BookingCancelDraft = {
  bookingId: string;
  cancellationNote: string;
};
