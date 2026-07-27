import type { LucideIcon } from "lucide-react";
import type { PropsWithChildren, ReactNode } from "react";

type ActionInboxItemProps = PropsWithChildren<{
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description?: string;
  status?: ReactNode;
  facts?: ReactNode;
  note?: ReactNode;
  actions?: ReactNode;
}>;

export function ActionInboxItem({ icon: Icon, eyebrow, title, description, status, facts, note, actions, children }: ActionInboxItemProps) {
  return (
    <article className="ui-action-inbox-item">
      <div className="ui-action-inbox-item__icon"><Icon size={18} aria-hidden="true" /></div>
      <div className="ui-action-inbox-item__body">
        <header>
          <div>
            <span className="ui-eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          {status}
        </header>
        {facts ? <div className="ui-action-inbox-item__facts">{facts}</div> : null}
        {note ? <div className="ui-action-inbox-item__note">{note}</div> : null}
        {children}
        {actions ? <footer>{actions}</footer> : null}
      </div>
    </article>
  );
}
