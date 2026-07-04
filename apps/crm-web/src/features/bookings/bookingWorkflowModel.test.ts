import { describe, expect, it } from "vitest";
import {
  buildCancelOperationalBookingPayload,
  buildCreateOperationalBookingPayload,
  buildUpdateOperationalBookingPayload,
  createBookingDraftFromOperationalBooking,
  createEmptyBookingDraft,
  validateBookingCancelDraft,
  validateBookingDraft,
} from "./bookingWorkflowModel";

describe("booking workflow model", () => {
  it("requires booking date, primary customer signal, and at least one payment-plan line", () => {
    const draft = createEmptyBookingDraft("K1-999");

    const result = validateBookingDraft(draft);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Booking date is required.");
    expect(result.errors).toContain("Primary customer name or mobile is required.");
    expect(result.errors).toContain("At least one payment-plan row is required.");
  });

  it("keeps all payment-plan data fields in the RPC payload", () => {
    const draft = createEmptyBookingDraft("K1-999");
    draft.bookingDate = "2026-07-04";
    draft.brokerRaw = "Direct";
    draft.fundingRaw = "Self";
    draft.customers[0].nameRaw = "Asha Buyer";
    draft.customers[0].mobileRaw = "9999999999";
    draft.paymentPlanLines.push({
      localId: "line-1",
      dueDate: "2026-07-10",
      milestoneRaw: "At the time of Booking",
      basisRaw: "Basic Sale Price",
      duePercent: "10",
      baseAmount: "600000",
      serviceTaxAmount: "",
      gstPercent: "12",
      gstAmount: "72000",
      totalAmount: "672000",
    });

    const payload = buildCreateOperationalBookingPayload(draft);

    expect(payload).toMatchObject({
      unit_id: "K1-999",
      booking_date: "2026-07-04",
      broker_raw: "Direct",
      funding_raw: "Self",
      status_raw: "Booked",
      status_bucket: "sold",
    });
    expect(payload.customers[0]).toMatchObject({
      applicant_kind: "primary",
      sequence_no: 1,
      name_raw: "Asha Buyer",
      mobile_raw: "9999999999",
    });
    expect(payload.payment_plan_lines[0]).toMatchObject({
      sequence_no: 1,
      due_date: "2026-07-10",
      milestone_raw: "At the time of Booking",
      basis_raw: "Basic Sale Price",
      due_percent: 10,
      base_amount: 600000,
      service_tax_amount: null,
      gst_percent: 12,
      gst_amount: 72000,
      total_amount: 672000,
      raw_values: {
        dueDate: "2026-07-10",
        milestoneRaw: "At the time of Booking",
        basisRaw: "Basic Sale Price",
        duePercent: "10",
        baseAmount: "600000",
        serviceTaxAmount: "",
        gstPercent: "12",
        gstAmount: "72000",
        totalAmount: "672000",
      },
    });
  });

  it("preserves blank payment-plan milestone text in the payload", () => {
    const draft = createEmptyBookingDraft("K1-999");
    draft.bookingDate = "2026-07-04";
    draft.customers[0].mobileRaw = "9999999999";
    draft.paymentPlanLines.push({
      localId: "line-1",
      dueDate: "",
      milestoneRaw: "",
      basisRaw: "",
      duePercent: "",
      baseAmount: "",
      serviceTaxAmount: "",
      gstPercent: "",
      gstAmount: "",
      totalAmount: "",
    });

    expect(validateBookingDraft(draft).valid).toBe(true);
    expect(buildCreateOperationalBookingPayload(draft).payment_plan_lines[0]).toMatchObject({
      milestone_raw: "",
      raw_values: {
        milestoneRaw: "",
      },
    });
  });

  it("builds an edit payload with booking id and a replacement payment-plan version", () => {
    const draft = createEmptyBookingDraft("K1-999");
    draft.bookingId = "booking-1";
    draft.bookingDate = "2026-07-04";
    draft.customers[0].nameRaw = "QA Buyer";
    draft.paymentPlanNote = "Revised plan";
    draft.paymentPlanLines.push({
      localId: "line-1",
      dueDate: "2026-08-01",
      milestoneRaw: "Within 45 days of Booking",
      basisRaw: "BASIC",
      duePercent: "30",
      baseAmount: "1800000",
      serviceTaxAmount: "0",
      gstPercent: "12",
      gstAmount: "216000",
      totalAmount: "2016000",
    });

    const payload = buildUpdateOperationalBookingPayload(draft);

    expect(payload).toMatchObject({
      booking_id: "booking-1",
      unit_id: "K1-999",
      payment_plan_note: "Revised plan",
    });
    expect(payload.payment_plan_lines).toHaveLength(1);
    expect(payload.payment_plan_lines[0]).toMatchObject({
      sequence_no: 1,
      milestone_raw: "Within 45 days of Booking",
      total_amount: 2016000,
    });
  });

  it("hydrates an edit draft from active operational booking data", () => {
    const draft = createBookingDraftFromOperationalBooking({
      bookingId: "booking-1",
      unitId: "K1-999",
      bookingDate: "2026-07-04",
      bbaDate: "2026-07-05",
      agreementDate: null,
      brokerRaw: "Direct",
      fundingRaw: "Self Funded",
      fundingBucket: "self_funded",
      statusRaw: "Booked",
      statusBucket: "sold",
      bookingNote: "Initial booking",
      primaryCustomer: {
        nameRaw: "QA Buyer",
        mobileRaw: "9999999999",
        emailRaw: null,
        panRaw: null,
        uidRaw: null,
        addressRaw: null,
        cityRaw: "Noida",
      },
      paymentPlanLines: [
        {
          dueDate: "2026-08-01",
          milestoneRaw: "Within 45 days of Booking",
          basisRaw: "BASIC",
          duePercent: 30,
          baseAmount: 1800000,
          serviceTaxAmount: 0,
          gstPercent: 12,
          gstAmount: 216000,
          totalAmount: 2016000,
        },
      ],
    });

    expect(draft).toMatchObject({
      bookingId: "booking-1",
      unitId: "K1-999",
      bookingDate: "2026-07-04",
      bbaDate: "2026-07-05",
      brokerRaw: "Direct",
      fundingRaw: "Self Funded",
      statusRaw: "Booked",
      bookingNote: "Initial booking",
    });
    expect(draft.customers[0]).toMatchObject({
      nameRaw: "QA Buyer",
      mobileRaw: "9999999999",
      cityRaw: "Noida",
    });
    expect(draft.paymentPlanLines[0]).toMatchObject({
      duePercent: "30",
      gstAmount: "216000",
      totalAmount: "2016000",
    });
  });

  it("requires a cancellation note and builds a cancel payload", () => {
    expect(validateBookingCancelDraft("  ").valid).toBe(false);
    expect(validateBookingCancelDraft("Buyer requested cancellation").valid).toBe(true);

    expect(
      buildCancelOperationalBookingPayload({
        bookingId: "booking-1",
        cancellationNote: "Buyer requested cancellation",
      }),
    ).toEqual({
      booking_id: "booking-1",
      cancellation_note: "Buyer requested cancellation",
    });
  });
});
