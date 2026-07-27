import { useId, useRef, type PropsWithChildren, type ReactNode } from "react";
import { X } from "lucide-react";
import { useDialogFocus } from "./useDialogFocus";

type DetailDrawerProps = PropsWithChildren<{
  open: boolean;
  title: string;
  description?: string;
  actions?: ReactNode;
  onClose: () => void;
}>;

export function DetailDrawer({ open, title, description, actions, onClose, children }: DetailDrawerProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocus(open, drawerRef, closeRef, onClose);

  if (!open) return null;

  return (
    <div className="ui-overlay" onMouseDown={onClose}>
      <aside ref={drawerRef} className="ui-detail-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()}>
        <header className="ui-detail-drawer__header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button ref={closeRef} type="button" className="icon-button" aria-label="Close details" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="ui-detail-drawer__body">{children}</div>
        {actions ? <footer className="ui-detail-drawer__footer">{actions}</footer> : null}
      </aside>
    </div>
  );
}
