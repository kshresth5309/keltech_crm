import { describe, expect, it } from "vitest";
import { normalizePaymentPlan } from "./paymentPlanNormalizer";

describe("payment plan normalization overlay", () => {
  it("keeps compound terms on existing imported possession rows", () => {
    const plan = normalizePaymentPlan({
      milestone_raw: "On Intimation of possession",
      due_percent: 5,
      due_amount: 658321,
      raw_values: { c5: "5% + Other Charges", c7: 658321 },
    });
    expect(plan.basis).toBe("5% + Other Charges");
    expect(plan.dueAmount).toBe(658321);
  });

  it("exposes the original title and explicitly labelled installment total", () => {
    const plan = normalizePaymentPlan({
      due_amount: 3050692.5,
      raw_values: { planName: "SPECIAL PAYMENT PLAN", baseAmount: 3050692.5, totalAmount: 3193917.5 },
    });
    expect(plan.planName).toBe("SPECIAL PAYMENT PLAN");
    expect(plan.totalAmount).toBe(3193917.5);
    expect(plan.dueAmount).toBe(3193917.5);
  });

  it("derives booking percent from live-style raw values without mutating source data", () => {
    const rawValues = {
      c1: "At the time of Booking",
      c5: 0.1,
      c6: "Of Sales Price",
    };
    const row = {
      milestone_raw: "At the time of Booking",
      milestone_bucket: null,
      due_percent: null,
      due_amount: null,
      raw_values: rawValues,
    };

    const normalized = normalizePaymentPlan(row);

    expect(normalized.originalMilestone).toBe("At the time of Booking");
    expect(normalized.normalizedBucket).toBe("booking");
    expect(normalized.constructionStage).toBeNull();
    expect(normalized.duePercent).toBe(10);
    expect(normalized.basis).toBe("Of Sales Price");
    expect(normalized.dueAmount).toBeNull();
    expect(normalized.confidence).toBe("inferred");
    expect(row.milestone_raw).toBe("At the time of Booking");
    expect(row.raw_values).toBe(rawValues);
    expect(rawValues).toEqual({
      c1: "At the time of Booking",
      c5: 0.1,
      c6: "Of Sales Price",
    });
  });

  it("derives within-booking payment plans as booking with a 30 percent due value", () => {
    const normalized = normalizePaymentPlan({
      milestone_raw: "Within 45 days of Booking",
      milestone_bucket: null,
      due_percent: null,
      due_amount: null,
      raw_values: {
        c1: "Within 45 days of Booking",
        c5: 0.3,
        c6: "Of Sales Price",
      },
    });

    expect(normalized.normalizedBucket).toBe("booking");
    expect(normalized.duePercent).toBe(30);
    expect(normalized.basis).toBe("Of Sales Price");
    expect(normalized.confidence).toBe("inferred");
  });

  it("tolerates slab spelling variants while preserving the original text", () => {
    const normalized = normalizePaymentPlan({
      milestone_raw: "On Srart of Sixth Floor Roof Slab",
      milestone_bucket: null,
      due_percent: null,
      due_amount: null,
      raw_values: {
        c1: "On Srart of Sixth Floor Roof Slab",
        c5: 0.05,
        c6: "Of Sales Price",
      },
    });

    expect(normalized.originalMilestone).toBe("On Srart of Sixth Floor Roof Slab");
    expect(normalized.normalizedBucket).toBe("construction_floor_slab");
    expect(normalized.constructionStage).toBe("floor_slab");
    expect(normalized.duePercent).toBe(5);
    expect(normalized.reviewReason).toContain("spelling");
  });

  it("derives construction stage for roof/rod slab variants without changing raw text", () => {
    const normalized = normalizePaymentPlan({
      milestone_raw: "On Start of Twelvth Floor Rod Slab",
      milestone_bucket: null,
      due_percent: null,
      due_amount: null,
      raw_values: {
        c1: "On Start of Twelvth Floor Rod Slab",
        c5: 0.05,
        c6: "Of Sales Price + EEC",
      },
    });

    expect(normalized.originalMilestone).toBe("On Start of Twelvth Floor Rod Slab");
    expect(normalized.normalizedBucket).toBe("construction_floor_slab");
    expect(normalized.constructionStage).toBe("floor_slab");
    expect(normalized.duePercent).toBe(5);
    expect(normalized.basis).toBe("Of Sales Price + EEC");
  });

  it("marks unclear milestones for manual review", () => {
    const normalized = normalizePaymentPlan({
      milestone_raw: "Special customer-linked note",
      milestone_bucket: null,
      due_percent: null,
      due_amount: null,
      raw_values: {
        c1: "Special customer-linked note",
      },
    });

    expect(normalized.originalMilestone).toBe("Special customer-linked note");
    expect(normalized.normalizedBucket).toBe("manual_review");
    expect(normalized.constructionStage).toBeNull();
    expect(normalized.duePercent).toBeNull();
    expect(normalized.dueAmount).toBeNull();
    expect(normalized.confidence).toBe("manual_review");
    expect(normalized.reviewReason).toBe("No known payment-plan pattern matched.");
  });

  it("uses operational typed payment-plan values without changing raw values", () => {
    const rawValues = {
      dueDate: "2026-07-10",
      milestoneRaw: "At the time of Booking",
      basisRaw: "Basic Sale Price",
      duePercent: "10",
      baseAmount: "600000",
      serviceTaxAmount: "",
      gstPercent: "12",
      gstAmount: "72000",
      totalAmount: "672000",
    };

    const normalized = normalizePaymentPlan({
      due_date: "2026-07-10",
      milestone_raw: "At the time of Booking",
      basis_raw: "Basic Sale Price",
      due_percent: 10,
      base_amount: 600000,
      service_tax_amount: null,
      gst_percent: 12,
      gst_amount: 72000,
      total_amount: 672000,
      raw_values: rawValues,
    });

    expect(normalized.originalMilestone).toBe("At the time of Booking");
    expect(normalized.normalizedBucket).toBe("booking");
    expect(normalized.dueDate).toBe("2026-07-10");
    expect(normalized.basis).toBe("Basic Sale Price");
    expect(normalized.duePercent).toBe(10);
    expect(normalized.baseAmount).toBe(600000);
    expect(normalized.serviceTaxAmount).toBeNull();
    expect(normalized.gstPercent).toBe(12);
    expect(normalized.gstAmount).toBe(72000);
    expect(normalized.totalAmount).toBe(672000);
    expect(normalized.dueAmount).toBe(672000);
    expect(rawValues.milestoneRaw).toBe("At the time of Booking");
  });
});
