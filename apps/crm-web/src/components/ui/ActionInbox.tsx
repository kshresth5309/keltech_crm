import type { PropsWithChildren, ReactNode } from "react";

type ActionInboxProps = PropsWithChildren<{
  ariaLabel: string;
  count: number;
  description?: string;
  actions?: ReactNode;
}>;

export function ActionInbox({ ariaLabel, count, description, actions, children }: ActionInboxProps) {
  return (
    <section className="ui-action-inbox" aria-label={ariaLabel}>
      <header className="ui-action-inbox__header">
        <div>
          <strong>{count} {count === 1 ? "action" : "actions"}</strong>
          {description ? <span>{description}</span> : null}
        </div>
        {actions}
      </header>
      <div className="ui-action-inbox__list">{children}</div>
    </section>
  );
}
