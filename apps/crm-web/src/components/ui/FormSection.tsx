import type { PropsWithChildren, ReactNode } from "react";

type FormSectionProps = PropsWithChildren<{
  title: string;
  description?: string;
  actions?: ReactNode;
}>;

export function FormSection({ title, description, actions, children }: FormSectionProps) {
  return (
    <section className="ui-form-section">
      <header className="ui-form-section__header">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {actions}
      </header>
      <div className="ui-form-section__body">{children}</div>
    </section>
  );
}
