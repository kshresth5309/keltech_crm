import type { PageSize } from "./filtering";
import {
  normalizePaymentPlan,
  paymentPlanBucketLabel as normalizedPaymentPlanBucketLabel,
  paymentPlanConstructionStageLabel,
  paymentPlanConfidenceLabel,
  paymentPlanDueAmount as normalizedPaymentPlanDueAmount,
  paymentPlanDuePercent as normalizedPaymentPlanDuePercent,
} from "./paymentPlanNormalizer";

export { normalizePaymentPlan, paymentPlanConstructionStageLabel, paymentPlanConfidenceLabel };

type RawValues = Record<string, unknown> | null | undefined;

export function ledgerTotal<T extends Record<string, unknown>>(rows: T[], field: keyof T) {
  return rows.reduce((sum, row) => {
    const value = row[field];
    const numberValue = Number(value ?? 0);
    return Number.isFinite(numberValue) ? sum + numberValue : sum;
  }, 0);
}

export function pageCountForSize(totalRows: number, pageSize: PageSize) {
  if (pageSize === "all") return 1;
  return Math.max(1, Math.ceil(totalRows / pageSize));
}

export function pageSizeLabel(pageSize: PageSize) {
  return pageSize === "all" ? "All" : String(pageSize);
}

export function statusLabel(value: string | null | undefined) {
  return titleize(value) || "-";
}

export function subStatusLabel(value: string | null | undefined) {
  return value?.trim() || "-";
}

export function formatRawValues(rawValues: RawValues) {
  const entries = Object.entries(rawValues ?? {})
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .sort(([left], [right]) => rawKeyIndex(left) - rawKeyIndex(right));

  if (!entries.length) return "-";
  return entries.map(([key, value]) => `${key}: ${formatRawValue(value)}`).join(" | ");
}

export function demandBaseAmount(row: { raw_values?: RawValues }) {
  return rawNumber(row.raw_values, "c2");
}

export function demandServiceTaxAmount(row: { raw_values?: RawValues }) {
  return rawNumber(row.raw_values, "c3");
}

export function demandGstAmount(row: { raw_values?: RawValues }) {
  return rawNumber(row.raw_values, "c4");
}

export function demandGstRate(row: { raw_values?: RawValues }) {
  const baseAmount = demandBaseAmount(row);
  const gstAmount = demandGstAmount(row);
  if (baseAmount === null || gstAmount === null || baseAmount === 0) return null;
  return roundPercent((gstAmount / baseAmount) * 100);
}

export function demandTotalAmount(row: {
  demand_amount?: number | string | null;
  raw_values?: RawValues;
}) {
  return rawNumber(row.raw_values, "c5") ?? numericValue(row.demand_amount);
}

export function receiptModeOfPayment(row: {
  mode_of_payment_raw?: string | null;
  receipt_no_raw?: string | null;
  raw_values?: RawValues;
}) {
  if (row.mode_of_payment_raw?.trim()) return row.mode_of_payment_raw.trim();
  const rawMode = rawValue(row.raw_values, "c7");
  if (rawMode !== null && rawMode !== undefined && rawMode !== "") return String(rawMode);
  return row.receipt_no_raw?.trim() || "-";
}

export function receiptDebitAmount(row: {
  debit_amount?: number | string | null;
  raw_values?: RawValues;
}) {
  return rawNumber(row.raw_values, "c8") ?? numericValue(row.debit_amount);
}

export function receiptCreditAmount(row: {
  credit_amount?: number | string | null;
  raw_values?: RawValues;
}) {
  return rawNumber(row.raw_values, "c9") ?? numericValue(row.credit_amount);
}

export function receiptTotalReceivedAmount(row: {
  debit_amount?: number | string | null;
  credit_amount?: number | string | null;
  total_received_amount?: number | string | null;
  raw_values?: RawValues;
}) {
  const rawTotal = rawNumber(row.raw_values, "c10");
  if (rawTotal !== null) return rawTotal;

  const typedTotal = numericValue(row.total_received_amount);
  if (typedTotal !== null) return typedTotal;

  const debitAmount = numericValue(row.debit_amount) ?? 0;
  const creditAmount = numericValue(row.credit_amount) ?? 0;
  return creditAmount - debitAmount;
}

export function paymentPlanDuePercent(row: {
  due_percent?: number | string | null;
  raw_values?: RawValues;
}) {
  return normalizedPaymentPlanDuePercent(row);
}

export function paymentPlanDueAmount(row: {
  due_amount?: number | string | null;
  total_amount?: number | string | null;
  raw_values?: RawValues;
}) {
  return normalizedPaymentPlanDueAmount(row);
}

export function paymentPlanBucketLabel(row: {
  milestone_bucket?: string | null;
  milestone_raw?: string | null;
  due_percent?: number | string | null;
  due_amount?: number | string | null;
  raw_values?: RawValues;
}) {
  return normalizedPaymentPlanBucketLabel(row);
}

function titleize(value: string | null | undefined) {
  return value
    ?.trim()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function rawValue(rawValues: RawValues, key: string) {
  return rawValues?.[key];
}

function rawNumber(rawValues: RawValues, key: string) {
  return numericValue(rawValue(rawValues, key));
}

function rawKeyIndex(key: string) {
  const match = key.match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}

function formatRawValue(value: unknown) {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function numericValue(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && value.includes("%")) return null;
  const numberValue = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(numberValue) ? numberValue : null;
}

function roundPercent(value: number) {
  return Math.round(value * 10000) / 10000;
}
