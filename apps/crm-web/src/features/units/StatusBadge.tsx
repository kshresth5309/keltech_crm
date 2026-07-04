type StatusBadgeProps = {
  value: string | null | undefined;
};

export function StatusBadge({ value }: StatusBadgeProps) {
  const label = labelFor(value);
  const tone = toneFor(label);
  return <span className={`status-badge ${tone}`}>{label}</span>;
}

function labelFor(value: string | null | undefined) {
  if (!value) return "Review";
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim();
}

function toneFor(label: string) {
  const normalized = label.toLowerCase();
  if (normalized.includes("active") || normalized.includes("booked")) return "success";
  if (normalized.includes("legal") || normalized.includes("cancel")) return "danger";
  if (normalized.includes("hold") || normalized.includes("review")) return "warning";
  return "neutral";
}
