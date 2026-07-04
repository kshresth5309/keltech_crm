export type ReceiptWorkflowDraft = {
  receiptId?: string;
  unitId: string;
  receiptDate: string;
  receiptNoRaw: string;
  modeOfPaymentRaw: string;
  debitAmount: string;
  creditAmount: string;
  totalReceivedAmount: string;
  receiptNote: string;
};

export type ReceiptValidationResult = {
  valid: boolean;
  errors: string[];
};

export type ReceiptCancelDraft = {
  receiptId: string;
  cancellationNote: string;
};
