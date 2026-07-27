import type { ReactNode } from "react";

type ViewToolbarProps = {
  search?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
  summary?: ReactNode;
  ariaLabel?: string;
};

export function ViewToolbar({ search, filters, actions, summary, ariaLabel = "View controls" }: ViewToolbarProps) {
  return (
    <section className="ui-view-toolbar" aria-label={ariaLabel}>
      {(search || actions) ? (
        <div className="ui-view-toolbar__primary">
          {search ? <div className="ui-view-toolbar__search">{search}</div> : null}
          {actions ? <div className="ui-view-toolbar__actions">{actions}</div> : null}
        </div>
      ) : null}
      {filters ? <div className="ui-view-toolbar__filters">{filters}</div> : null}
      {summary ? <div className="ui-view-toolbar__summary">{summary}</div> : null}
    </section>
  );
}
