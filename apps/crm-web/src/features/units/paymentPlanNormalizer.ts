type RawValues = Record<string, unknown> | null | undefined;

export type PaymentPlanConfidence = "exact" | "inferred" | "manual_review" | "unparsed";

export type NormalizedPaymentPlan = {
  planName: string | null;
  originalMilestone: string;
  normalizedBucket: string;
  constructionStage: string | null;
  dueDate: string | null;
  duePercent: number | null;
  basis: string | null;
  baseAmount: number | null;
  serviceTaxAmount: number | null;
  gstPercent: number | null;
  gstAmount: number | null;
  totalAmount: number | null;
  dueAmount: number | null;
  confidence: PaymentPlanConfidence;
  reviewReason: string | null;
};

export type PaymentPlanSourceRow = {
  due_date?: string | null;
  milestone_raw?: string | null;
  milestone_bucket?: string | null;
  basis_raw?: string | null;
  due_percent?: number | string | null;
  base_amount?: number | string | null;
  service_tax_amount?: number | string | null;
  gst_percent?: number | string | null;
  gst_amount?: number | string | null;
  total_amount?: number | string | null;
  due_amount?: number | string | null;
  raw_values?: RawValues;
};

export function normalizePaymentPlan(row: PaymentPlanSourceRow): NormalizedPaymentPlan {
  const originalMilestone = row.milestone_raw?.trim() || "-";
  const inferred = inferPaymentPlanClassification(originalMilestone, row.milestone_bucket);
  const dueDate = paymentPlanDueDate(row);
  const duePercent = paymentPlanDuePercent(row);
  const basis = row.basis_raw?.trim() || paymentPlanBasis(row.raw_values);
  const baseAmount = paymentPlanBaseAmount(row);
  const serviceTaxAmount = paymentPlanServiceTaxAmount(row);
  const gstPercent = paymentPlanGstPercent(row);
  const gstAmount = paymentPlanGstAmount(row);
  const totalAmount = paymentPlanTotalAmount(row);
  const dueAmount = paymentPlanDueAmount(row);
  const hasTypedValues =
    numericValue(row.due_percent) !== null ||
    numericValue(row.due_amount) !== null ||
    numericValue(row.total_amount) !== null ||
    numericValue(row.base_amount) !== null;
  const hasDerivedValues =
    dueDate !== null ||
    duePercent !== null ||
    dueAmount !== null ||
    basis !== null ||
    baseAmount !== null ||
    serviceTaxAmount !== null ||
    gstPercent !== null ||
    gstAmount !== null ||
    totalAmount !== null;
  const confidence = paymentPlanConfidence(inferred.normalizedBucket, hasTypedValues, hasDerivedValues);

  return {
    planName: paymentPlanName(row.raw_values),
    originalMilestone,
    normalizedBucket: inferred.normalizedBucket,
    constructionStage: inferred.constructionStage,
    dueDate,
    duePercent,
    basis,
    baseAmount,
    serviceTaxAmount,
    gstPercent,
    gstAmount,
    totalAmount,
    dueAmount,
    confidence,
    reviewReason: reviewReason(inferred, confidence),
  };
}

export function paymentPlanDuePercent(row: {
  due_percent?: number | string | null;
  raw_values?: RawValues;
}) {
  const typedValue = numericValue(row.due_percent);
  if (typedValue !== null) return typedValue;

  for (const value of orderedRawValues(row.raw_values)) {
    if (typeof value === "string") {
      const match = value.match(/(-?\d+(?:\.\d+)?)\s*%/);
      if (match) return Number(match[1]);
    }

    const rawNumber = numericValue(value);
    if (rawNumber === null) continue;
    if (Math.abs(rawNumber) > 0 && Math.abs(rawNumber) <= 1) return roundPercent(rawNumber * 100);
    if (Math.abs(rawNumber) > 1 && Math.abs(rawNumber) <= 100) return rawNumber;
  }

  return null;
}

export function paymentPlanDueAmount(row: {
  due_amount?: number | string | null;
  total_amount?: number | string | null;
  raw_values?: RawValues;
}) {
  const typedValue = numericValue(row.total_amount) ?? labelledTotalAmount(row.raw_values) ?? numericValue(row.due_amount);
  if (typedValue !== null) return typedValue;

  const rawTotal = rawTotalAmount(row.raw_values);
  if (rawTotal !== null) return rawTotal;

  for (const value of orderedRawValues(row.raw_values)) {
    const rawNumber = numericValue(value);
    if (rawNumber !== null && Math.abs(rawNumber) >= 100) return rawNumber;
  }

  return null;
}

export function paymentPlanBasis(rawValues: RawValues) {
  const basisRaw = rawValues?.basisRaw;
  if (typeof basisRaw === "string" && basisRaw.trim()) return basisRaw.trim();
  const compoundTerms = orderedRawValues(rawValues).find(
    (value): value is string => typeof value === "string" && /\d\s*%\s*\+/.test(value),
  );
  if (compoundTerms) return compoundTerms.trim();

  const c6 = rawValues?.c6;
  if (typeof c6 === "string" && c6.trim()) return c6.trim();

  for (const value of orderedRawValues(rawValues)) {
    if (typeof value !== "string") continue;
    const text = value.trim();
    if (!text) continue;
    if (/sales|price|plc|lease|rent|ffc|eec|amount|basic/i.test(text)) return text;
  }

  return null;
}

export function paymentPlanName(rawValues: RawValues) {
  const name = rawValues?.planName;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

export function paymentPlanDueDate(row: PaymentPlanSourceRow) {
  if (row.due_date) return row.due_date;
  return dateLikeValue(row.raw_values?.dueDate ?? row.raw_values?.date);
}

export function paymentPlanBaseAmount(row: PaymentPlanSourceRow) {
  return numericValue(row.base_amount) ?? numericValue(row.raw_values?.baseAmount ?? row.raw_values?.basic ?? row.raw_values?.c2);
}

export function paymentPlanServiceTaxAmount(row: PaymentPlanSourceRow) {
  return (
    numericValue(row.service_tax_amount) ??
    numericValue(row.raw_values?.serviceTaxAmount ?? row.raw_values?.serviceTax ?? row.raw_values?.c3)
  );
}

export function paymentPlanGstAmount(row: PaymentPlanSourceRow) {
  return numericValue(row.gst_amount) ?? numericValue(row.raw_values?.gstAmount ?? row.raw_values?.gst ?? row.raw_values?.c4);
}

export function paymentPlanGstPercent(row: PaymentPlanSourceRow) {
  const explicitRate = percentValue(row.gst_percent ?? row.raw_values?.gstPercent ?? row.raw_values?.gstRate);
  if (explicitRate !== null) return explicitRate;

  const baseAmount = paymentPlanBaseAmount(row);
  const gstAmount = paymentPlanGstAmount(row);
  if (baseAmount === null || gstAmount === null || baseAmount === 0) return null;
  return roundPercent((gstAmount / baseAmount) * 100);
}

export function paymentPlanTotalAmount(row: PaymentPlanSourceRow) {
  const typedTotal = numericValue(row.total_amount) ?? labelledTotalAmount(row.raw_values) ?? numericValue(row.due_amount);
  if (typedTotal !== null) return typedTotal;

  return rawTotalAmount(row.raw_values);
}

export function paymentPlanBucketLabel(row: PaymentPlanSourceRow) {
  return titleize(normalizePaymentPlan(row).normalizedBucket);
}

export function paymentPlanConstructionStageLabel(row: PaymentPlanSourceRow) {
  return titleize(normalizePaymentPlan(row).constructionStage) || "-";
}

export function paymentPlanConfidenceLabel(row: PaymentPlanSourceRow) {
  return titleize(normalizePaymentPlan(row).confidence);
}

function inferPaymentPlanClassification(
  milestone: string | null | undefined,
  importedBucket: string | null | undefined,
) {
  const imported = importedBucket?.trim();
  if (imported) {
    const normalizedBucket = normalizeBucket(imported);
    return {
      normalizedBucket,
      constructionStage: constructionStageForBucket(normalizedBucket),
      hasSpellingVariant: false,
    };
  }

  const text = milestone?.trim().toLowerCase() ?? "";
  const compact = text.replace(/\s+/g, " ");
  const hasSpellingVariant = /\b(srart|twelvth|forth|fourteentgh|rod slab)\b/.test(compact);

  if (!compact || compact === "-") return manualReview(hasSpellingVariant);
  if (compact.includes("booking")) return classified("booking", null, hasSpellingVariant);
  if (compact.includes("agreement") || compact.includes("signing")) {
    return classified("agreement", null, hasSpellingVariant);
  }
  if (compact.includes("superstructure") || compact.includes("super structure")) {
    return classified("superstructure", "superstructure", hasSpellingVariant);
  }
  if (compact.includes("tile")) return classified("tile_work", "tile_work", hasSpellingVariant);
  if (compact.includes("painting") || compact.includes("paiting")) {
    return classified("painting", "painting", hasSpellingVariant || compact.includes("paiting"));
  }
  if (compact.includes("possession")) return classified("possession", "possession", hasSpellingVariant);
  if (isFloorSlabMilestone(compact)) {
    return classified("construction_floor_slab", "floor_slab", hasSpellingVariant);
  }
  if (/\b\d{4}\b/.test(compact)) return classified("schedule_date", null, hasSpellingVariant);

  return manualReview(hasSpellingVariant);
}

function classified(normalizedBucket: string, constructionStage: string | null, hasSpellingVariant: boolean) {
  return { normalizedBucket, constructionStage, hasSpellingVariant };
}

function manualReview(hasSpellingVariant: boolean) {
  return classified("manual_review", null, hasSpellingVariant);
}

function isFloorSlabMilestone(text: string) {
  if (!text.includes("slab")) return false;
  return /roof|rod|floor|ground|first|second|third|forth|fourth|sixth|eighth|tenth|twelvth|twelfth|fourteentgh|fourteenth|sixteenth|eighteenth/.test(
    text,
  );
}

function normalizeBucket(value: string) {
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (normalized === "construction") return "construction_floor_slab";
  return normalized || "manual_review";
}

function constructionStageForBucket(bucket: string) {
  if (bucket === "construction_floor_slab") return "floor_slab";
  if (["superstructure", "tile_work", "painting", "possession"].includes(bucket)) return bucket;
  return null;
}

function paymentPlanConfidence(bucket: string, hasTypedValues: boolean, hasDerivedValues: boolean) {
  if (bucket === "manual_review") return "manual_review";
  if (hasTypedValues) return "exact";
  return hasDerivedValues ? "inferred" : "unparsed";
}

function reviewReason(
  inferred: { normalizedBucket: string; hasSpellingVariant: boolean },
  confidence: PaymentPlanConfidence,
) {
  if (inferred.normalizedBucket === "manual_review") return "No known payment-plan pattern matched.";
  if (inferred.hasSpellingVariant) return "Matched with spelling-tolerant milestone wording.";
  if (confidence === "unparsed") return "Milestone matched, but no due percent or amount was parsed.";
  if (confidence === "inferred") return "Derived from original milestone text and raw Excel values.";
  return null;
}

function titleize(value: string | null | undefined) {
  return (
    value
      ?.trim()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase()) || "-"
  );
}

function orderedRawValues(rawValues: RawValues) {
  return Object.entries(rawValues ?? {})
    .sort(([left], [right]) => rawKeyIndex(left) - rawKeyIndex(right))
    .map(([, value]) => value);
}

function rawKeyIndex(key: string) {
  const match = key.match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}

function numericValue(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && value.includes("%")) return null;
  const numberValue = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(numberValue) ? numberValue : null;
}

function rawTotalAmount(rawValues: RawValues) {
  const explicitTotal = labelledTotalAmount(rawValues);
  if (explicitTotal !== null) return explicitTotal;

  const c5 = numericValue(rawValues?.c5);
  return c5 !== null && Math.abs(c5) >= 100 ? c5 : null;
}

function labelledTotalAmount(rawValues: RawValues) {
  return numericValue(rawValues?.totalAmount ?? rawValues?.total);
}

function percentValue(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const numberValue = Number(String(value).replace(/[% ,]/g, ""));
  return Number.isFinite(numberValue) ? numberValue : null;
}

function dateLikeValue(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(trimmed)) return trimmed;
  return null;
}

function roundPercent(value: number) {
  return Math.round(value * 10000) / 10000;
}
