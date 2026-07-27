type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

type StatusBadgeProps = {
  value: string | null | undefined;
  tone?: StatusTone;
};

export function StatusBadge({ value, tone }: StatusBadgeProps) {
  const label = labelFor(value);
  return <span className={`status-badge ${tone ?? toneFor(label)}`}>{label}</span>;
}

function labelFor(value: string | null | undefined) {
  if (!value) return "Review";
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()).trim();
}

function toneFor(label: string): StatusTone {
  const normalized = label.toLowerCase();
  if (normalized.includes("active") || normalized.includes("booked") || normalized.includes("complete")) return "success";
  if (normalized.includes("legal") || normalized.includes("cancel") || normalized.includes("error")) return "danger";
  if (normalized.includes("hold") || normalized.includes("review") || normalized.includes("pending")) return "warning";
  if (normalized.includes("new") || normalized.includes("open")) return "info";
  return "neutral";
}
