import { LoaderCircle } from "lucide-react";

type LoadingStateProps = {
  label?: string;
  compact?: boolean;
};

export function LoadingState({ label = "Loading", compact = false }: LoadingStateProps) {
  return (
    <div className={`ui-loading-state${compact ? " is-compact" : ""}`} role="status" aria-live="polite">
      <LoaderCircle className="spin" size={18} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
