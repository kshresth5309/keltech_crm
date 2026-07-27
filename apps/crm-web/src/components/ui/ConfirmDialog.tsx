import { AlertTriangle, X } from "lucide-react";
import { useId, useRef } from "react";
import { useDialogFocus } from "./useDialogFocus";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", cancelLabel = "Cancel", destructive = false, busy = false, onConfirm, onClose }: ConfirmDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  useDialogFocus(open, dialogRef, cancelRef, onClose, busy);

  if (!open) return null;

  return (
    <div className="ui-overlay is-centered" onMouseDown={busy ? undefined : onClose}>
      <section ref={dialogRef} className="ui-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={`${titleId}-description`} onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <AlertTriangle size={19} aria-hidden="true" />
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close confirmation" disabled={busy} onClick={onClose}><X size={17} /></button>
        </header>
        <p id={`${titleId}-description`}>{description}</p>
        <footer>
          <button ref={cancelRef} type="button" className="secondary-button" disabled={busy} onClick={onClose}>{cancelLabel}</button>
          <button type="button" className={`primary-button${destructive ? " danger" : ""}`} disabled={busy} onClick={onConfirm}>{busy ? "Working…" : confirmLabel}</button>
        </footer>
      </section>
    </div>
  );
}
