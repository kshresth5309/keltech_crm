import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

type ExpandableSectionProps = {
  title: string;
  count: number;
  totalLabel?: string;
  defaultOpen?: boolean;
  children: ReactNode;
};

export function ExpandableSection({
  title,
  count,
  totalLabel,
  defaultOpen = false,
  children,
}: ExpandableSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <details className="expandable-section" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span className="expandable-title">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <strong>{title}</strong>
        </span>
        <span className="expandable-meta">
          <span>
            {count} {count === 1 ? "row" : "rows"}
          </span>
          {totalLabel ? <span>{totalLabel}</span> : null}
        </span>
      </summary>
      <div className="expandable-body">{children}</div>
    </details>
  );
}
