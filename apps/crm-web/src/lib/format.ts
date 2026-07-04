const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatCurrency(value: number | string | null | undefined) {
  const numberValue = toNumber(value);
  return numberValue === null ? "—" : inrFormatter.format(numberValue);
}

export function formatNumber(value: number | string | null | undefined, suffix = "") {
  const numberValue = toNumber(value);
  return numberValue === null ? "—" : `${numberFormatter.format(numberValue)}${suffix}`;
}

export function formatPercent(value: number | string | null | undefined) {
  const numberValue = toNumber(value);
  return numberValue === null ? "—" : `${numberFormatter.format(numberValue)}%`;
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
}

export function compactText(value: string | null | undefined) {
  return value?.trim() || "—";
}

function toNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}
