import type { ReceiptCancelDraft, ReceiptValidationResult, ReceiptWorkflowDraft } from "./types";

type OperationalReceiptDraftSource = {
  id: string;
  unitId: string;
  receiptDate: string | null;
  receiptNoRaw: string | null;
  modeOfPaymentRaw: string | null;
  debitAmount: number | string | null;
  creditAmount: number | string | null;
  totalReceivedAmount: number | string | null;
  receiptNote: string | null;
};

export function createEmptyReceiptDraft(unitId: string): ReceiptWorkflowDraft {
  return {
    unitId,
    receiptDate: "",
    receiptNoRaw: "",
    modeOfPaymentRaw: "",
    debitAmount: "",
    creditAmount: "",
    totalReceivedAmount: "",
    receiptNote: "",
  };
}

export function createReceiptDraftFromOperationalReceipt(
  source: OperationalReceiptDraftSource,
): ReceiptWorkflowDraft {
  return {
    ...createEmptyReceiptDraft(source.unitId),
    receiptId: source.id,
    receiptDate: source.receiptDate ?? "",
    receiptNoRaw: source.receiptNoRaw ?? "",
    modeOfPaymentRaw: source.modeOfPaymentRaw ?? "",
    debitAmount: stringValue(source.debitAmount),
    creditAmount: stringValue(source.creditAmount),
    totalReceivedAmount: stringValue(source.totalReceivedAmount),
    receiptNote: source.receiptNote ?? "",
  };
}

export function validateReceiptDraft(draft: ReceiptWorkflowDraft): ReceiptValidationResult {
  const errors: string[] = [];

  if (!draft.receiptDate.trim()) errors.push("Receipt date is required.");
  if (!draft.receiptNoRaw.trim() && !draft.modeOfPaymentRaw.trim()) {
    errors.push("Receipt number or mode of payment is required.");
  }
  if (
    parseNullableNumber(draft.debitAmount) === null &&
    parseNullableNumber(draft.creditAmount) === null &&
    parseNullableNumber(draft.totalReceivedAmount) === null
  ) {
    errors.push("Debit, credit, or total received amount is required.");
  }

  return { valid: errors.length === 0, errors };
}

export function buildCreateOperationalReceiptPayload(draft: ReceiptWorkflowDraft) {
  return buildOperationalReceiptPayload(draft);
}

export function buildUpdateOperationalReceiptPayload(draft: ReceiptWorkflowDraft) {
  return {
    receipt_id: draft.receiptId,
    ...buildOperationalReceiptPayload(draft),
  };
}

export function validateReceiptCancelDraft(cancellationNote: string): ReceiptValidationResult {
  const errors: string[] = [];
  if (!cancellationNote.trim()) errors.push("Cancellation note is required.");
  return { valid: errors.length === 0, errors };
}

export function buildCancelOperationalReceiptPayload(draft: ReceiptCancelDraft) {
  return {
    receipt_id: draft.receiptId,
    cancellation_note: draft.cancellationNote.trim(),
  };
}

function buildOperationalReceiptPayload(draft: ReceiptWorkflowDraft) {
  return {
    unit_id: draft.unitId,
    receipt_date: blankToNull(draft.receiptDate),
    receipt_no_raw: blankToNull(draft.receiptNoRaw),
    mode_of_payment_raw: blankToNull(draft.modeOfPaymentRaw),
    debit_amount: parseNullableNumber(draft.debitAmount),
    credit_amount: parseNullableNumber(draft.creditAmount),
    total_received_amount: parseNullableNumber(draft.totalReceivedAmount),
    receipt_note: blankToNull(draft.receiptNote),
    raw_values: {
      receiptDate: draft.receiptDate,
      receiptNoRaw: draft.receiptNoRaw,
      modeOfPaymentRaw: draft.modeOfPaymentRaw,
      debitAmount: draft.debitAmount,
      creditAmount: draft.creditAmount,
      totalReceivedAmount: draft.totalReceivedAmount,
      receiptNote: draft.receiptNote,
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
