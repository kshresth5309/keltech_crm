import { describe, expect, it } from "vitest";
import {
  buildCancelOperationalReceiptPayload,
  buildCreateOperationalReceiptPayload,
  buildUpdateOperationalReceiptPayload,
  createEmptyReceiptDraft,
  createReceiptDraftFromOperationalReceipt,
  validateReceiptCancelDraft,
  validateReceiptDraft,
} from "./receiptWorkflowModel";

describe("receipt workflow model", () => {
  it("requires a receipt date, payment signal, and amount", () => {
    const draft = createEmptyReceiptDraft("K1-001");

    const result = validateReceiptDraft(draft);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Receipt date is required.");
    expect(result.errors).toContain("Receipt number or mode of payment is required.");
    expect(result.errors).toContain("Debit, credit, or total received amount is required.");
  });

  it("keeps mode of payment and all amount fields in the create payload", () => {
    const draft = createEmptyReceiptDraft("K1-001");
    draft.receiptDate = "2026-07-04";
    draft.receiptNoRaw = "QA-36801";
    draft.modeOfPaymentRaw = "Cheque No. QA-36801";
    draft.debitAmount = "";
    draft.creditAmount = "100,000";
    draft.totalReceivedAmount = "100000";
    draft.receiptNote = "QA add receipt";

    const payload = buildCreateOperationalReceiptPayload(draft);

    expect(payload).toMatchObject({
      unit_id: "K1-001",
      receipt_date: "2026-07-04",
      receipt_no_raw: "QA-36801",
      mode_of_payment_raw: "Cheque No. QA-36801",
      debit_amount: null,
      credit_amount: 100000,
      total_received_amount: 100000,
      receipt_note: "QA add receipt",
      raw_values: {
        receiptDate: "2026-07-04",
        receiptNoRaw: "QA-36801",
        modeOfPaymentRaw: "Cheque No. QA-36801",
        debitAmount: "",
        creditAmount: "100,000",
        totalReceivedAmount: "100000",
        receiptNote: "QA add receipt",
      },
    });
  });

  it("builds an update payload that supersedes an operational receipt", () => {
    const draft = createEmptyReceiptDraft("K1-001");
    draft.receiptId = "receipt-1";
    draft.receiptDate = "2026-07-05";
    draft.modeOfPaymentRaw = "RTGS UTR 123";
    draft.creditAmount = "250000";
    draft.totalReceivedAmount = "250000";

    expect(buildUpdateOperationalReceiptPayload(draft)).toMatchObject({
      receipt_id: "receipt-1",
      unit_id: "K1-001",
      mode_of_payment_raw: "RTGS UTR 123",
      credit_amount: 250000,
      total_received_amount: 250000,
    });
  });

  it("hydrates an edit draft from active operational receipt data", () => {
    const draft = createReceiptDraftFromOperationalReceipt({
      id: "receipt-1",
      unitId: "K1-001",
      receiptDate: "2026-07-05",
      receiptNoRaw: null,
      modeOfPaymentRaw: "Cash",
      debitAmount: null,
      creditAmount: 50000,
      totalReceivedAmount: 50000,
      receiptNote: "Counter payment",
    });

    expect(draft).toMatchObject({
      receiptId: "receipt-1",
      unitId: "K1-001",
      receiptDate: "2026-07-05",
      receiptNoRaw: "",
      modeOfPaymentRaw: "Cash",
      debitAmount: "",
      creditAmount: "50000",
      totalReceivedAmount: "50000",
      receiptNote: "Counter payment",
    });
  });

  it("requires a cancellation note and builds a cancel payload", () => {
    expect(validateReceiptCancelDraft("  ").valid).toBe(false);
    expect(validateReceiptCancelDraft("Duplicate entry").valid).toBe(true);

    expect(
      buildCancelOperationalReceiptPayload({
        receiptId: "receipt-1",
        cancellationNote: "Duplicate entry",
      }),
    ).toEqual({
      receipt_id: "receipt-1",
      cancellation_note: "Duplicate entry",
    });
  });
});
