import { describe, expect, it } from "vitest";
import {
  formatRawValues,
  demandBaseAmount,
  demandGstAmount,
  demandGstRate,
  demandServiceTaxAmount,
  demandTotalAmount,
  ledgerTotal,
  pageCountForSize,
  pageSizeLabel,
  paymentPlanBucketLabel,
  paymentPlanDueAmount,
  paymentPlanDuePercent,
  receiptCreditAmount,
  receiptDebitAmount,
  receiptModeOfPayment,
  receiptTotalReceivedAmount,
  statusLabel,
  subStatusLabel,
} from "./ledger";

describe("ledger helpers", () => {
  it("sums nullable numeric fields", () => {
    expect(
      ledgerTotal(
        [
          { amount: 1000 },
          { amount: null },
          { amount: 250.5 },
        ],
        "amount",
      ),
    ).toBe(1250.5);
  });

  it("returns one page for all page size", () => {
    expect(pageCountForSize(360, "all")).toBe(1);
    expect(pageCountForSize(360, 100)).toBe(4);
    expect(pageCountForSize(0, 25)).toBe(1);
  });

  it("renders stable page size labels", () => {
    expect(pageSizeLabel(100)).toBe("100");
    expect(pageSizeLabel("all")).toBe("All");
  });

  it("separates normalized status and raw sub-status", () => {
    expect(statusLabel("active")).toBe("Active");
    expect(statusLabel(null)).toBe("-");
    expect(subStatusLabel("Booked (Active)")).toBe("Booked (Active)");
    expect(subStatusLabel(null)).toBe("-");
  });

  it("formats raw ledger cells in source column order", () => {
    expect(
      formatRawValues({
        c9: 1037100,
        c1: "At the time of Booking",
        c4: 0.1,
      }),
    ).toBe("c1: At the time of Booking | c4: 0.1 | c9: 1037100");
  });

  it("extracts demand Excel amount fields with GST rate", () => {
    const row = {
      demand_amount: 672000,
      raw_values: {
        c1: "2025-05-12",
        c2: 600000,
        c4: 72000,
        c5: 672000,
      },
    };

    expect(demandBaseAmount(row)).toBe(600000);
    expect(demandServiceTaxAmount(row)).toBeNull();
    expect(demandGstAmount(row)).toBe(72000);
    expect(demandGstRate(row)).toBe(12);
    expect(demandTotalAmount(row)).toBe(672000);
  });

  it("extracts receipt Excel mode and total received fields", () => {
    const row = {
      debit_amount: null,
      credit_amount: 100000,
      raw_values: {
        c6: "2025-05-14",
        c7: "Chq No. 36801",
        c9: 100000,
        c10: 100000,
      },
    };

    expect(receiptModeOfPayment(row)).toBe("Chq No. 36801");
    expect(receiptDebitAmount(row)).toBeNull();
    expect(receiptCreditAmount(row)).toBe(100000);
    expect(receiptTotalReceivedAmount(row)).toBe(100000);
  });

  it("prefers typed operational receipt mode and total values when present", () => {
    const row = {
      receipt_no_raw: "QA-001",
      mode_of_payment_raw: "RTGS UTR 123",
      debit_amount: null,
      credit_amount: 250000,
      total_received_amount: 250000,
      raw_values: {},
    };

    expect(receiptModeOfPayment(row)).toBe("RTGS UTR 123");
    expect(receiptTotalReceivedAmount(row)).toBe(250000);
  });

  it("falls back to payment plan raw values for due fields", () => {
    const row = {
      due_percent: null,
      due_amount: null,
      raw_values: {
        c1: "At the time of Booking",
        c4: 0.1,
        c9: 1037100,
      },
    };

    expect(paymentPlanDuePercent(row)).toBe(10);
    expect(paymentPlanDueAmount(row)).toBe(1037100);
  });

  it("labels payment plan buckets from typed or milestone values", () => {
    expect(
      paymentPlanBucketLabel({
        milestone_bucket: "tile_work",
        milestone_raw: "At the time of start of Tiles Work",
      }),
    ).toBe("Tile Work");
    expect(
      paymentPlanBucketLabel({
        milestone_bucket: null,
        milestone_raw: "At the completion of Super Structure",
      }),
    ).toBe("Superstructure");
    expect(paymentPlanBucketLabel({ milestone_bucket: null, milestone_raw: "" })).toBe("Manual Review");
  });
});
