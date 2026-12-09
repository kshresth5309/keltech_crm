import { compactText, formatCurrency, formatDate, formatPercent } from "../../lib/format";
import type { LedgerColumn } from "./LedgerMiniTable";
import {
  demandBaseAmount,
  demandGstAmount,
  demandGstRate,
  demandServiceTaxAmount,
  demandTotalAmount,
  formatRawValues,
  normalizePaymentPlan,
  paymentPlanBucketLabel,
  paymentPlanConfidenceLabel,
  paymentPlanConstructionStageLabel,
  paymentPlanDueAmount,
  paymentPlanDuePercent,
  receiptCreditAmount,
  receiptDebitAmount,
  receiptModeOfPayment,
  receiptTotalReceivedAmount,
} from "./ledger";
import type { DemandLine, PaymentPlanMilestone, ReceiptLine } from "./types";

export const demandColumns: Array<LedgerColumn<DemandLine>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "section", header: "Section", render: (row) => compactText(row.section_raw) },
  { key: "date", header: "Demand Date", render: (row) => formatDate(row.demand_date) },
  {
    key: "base",
    header: "Charge",
    align: "right",
    render: (row) => formatCurrency(demandBaseAmount(row)),
  },
  {
    key: "serviceTax",
    header: "Service Tax",
    align: "right",
    render: (row) => formatCurrency(demandServiceTaxAmount(row)),
  },
  {
    key: "gstRate",
    header: "GST %",
    align: "right",
    render: (row) => formatPercent(demandGstRate(row)),
  },
  {
    key: "gst",
    header: "GST",
    align: "right",
    render: (row) => formatCurrency(demandGstAmount(row)),
  },
  {
    key: "total",
    header: "Total",
    align: "right",
    render: (row) => formatCurrency(demandTotalAmount(row)),
  },
  { key: "source", header: "Source", className: "ledger-source-cell", render: (row) => ledgerSource(row) },
  {
    key: "raw",
    header: "Source Values",
    className: "ledger-source-values-cell",
    render: (row) => formatRawValues(row.raw_values),
  },
];

export const receiptColumns: Array<LedgerColumn<ReceiptLine>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "date", header: "Receipt Date", render: (row) => formatDate(row.receipt_date) },
  { key: "mode", header: "Mode of Payment", render: (row) => receiptModeOfPayment(row) },
  {
    key: "debit",
    header: "Debit",
    align: "right",
    render: (row) => formatCurrency(receiptDebitAmount(row)),
  },
  {
    key: "credit",
    header: "Credit",
    align: "right",
    render: (row) => formatCurrency(receiptCreditAmount(row)),
  },
  {
    key: "totalReceived",
    header: "Total Received",
    align: "right",
    render: (row) => formatCurrency(receiptTotalReceivedAmount(row)),
  },
  { key: "source", header: "Source", className: "ledger-source-cell", render: (row) => ledgerSource(row) },
  {
    key: "raw",
    header: "Source Values",
    className: "ledger-source-values-cell",
    render: (row) => formatRawValues(row.raw_values),
  },
];

export const paymentPlanColumns: Array<LedgerColumn<PaymentPlanMilestone>> = [
  { key: "sequence", header: "#", render: (row) => row.sequence_no },
  { key: "plan", header: "Plan", render: (row) => compactText(normalizePaymentPlan(row).planName) },
  { key: "dueDate", header: "Due Date", render: (row) => formatDate(normalizePaymentPlan(row).dueDate) },
  { key: "milestone", header: "Original Milestone", render: (row) => row.milestone_raw },
  { key: "bucket", header: "Normalized Bucket", render: (row) => paymentPlanBucketLabel(row) },
  { key: "stage", header: "Construction Stage", render: (row) => paymentPlanConstructionStageLabel(row) },
  {
    key: "percent",
    header: "Due %",
    align: "right",
    render: (row) => formatPercent(paymentPlanDuePercent(row)),
  },
  { key: "basis", header: "Basis", render: (row) => compactText(normalizePaymentPlan(row).basis) },
  {
    key: "base",
    header: "Base",
    align: "right",
    render: (row) => formatCurrency(normalizePaymentPlan(row).baseAmount),
  },
  {
    key: "serviceTax",
    header: "Service Tax",
    align: "right",
    render: (row) => formatCurrency(normalizePaymentPlan(row).serviceTaxAmount),
  },
  {
    key: "gstRate",
    header: "GST %",
    align: "right",
    render: (row) => formatPercent(normalizePaymentPlan(row).gstPercent),
  },
  {
    key: "gst",
    header: "GST",
    align: "right",
    render: (row) => formatCurrency(normalizePaymentPlan(row).gstAmount),
  },
  {
    key: "total",
    header: "Total",
    align: "right",
    render: (row) => formatCurrency(normalizePaymentPlan(row).totalAmount ?? paymentPlanDueAmount(row)),
  },
  { key: "confidence", header: "Confidence", render: (row) => paymentPlanConfidenceLabel(row) },
  { key: "review", header: "Review Reason", render: (row) => compactText(normalizePaymentPlan(row).reviewReason) },
  { key: "source", header: "Source", className: "ledger-source-cell", render: (row) => ledgerSource(row) },
  {
    key: "raw",
    header: "Source Values",
    className: "ledger-source-values-cell",
    render: (row) => formatRawValues(row.raw_values),
  },
];

function ledgerSource(row: { source_kind?: string | null; source_file: string; source_sheet: string; source_row: number | null }) {
  const rowLabel = row.source_row ? `row ${row.source_row}` : "row -";
  const sourceKind = row.source_kind?.startsWith("operational") ? "operational" : "imported";
  return `${sourceKind}: ${row.source_file} / ${row.source_sheet} / ${rowLabel}`;
}
