import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
  level = 1,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  level?: 1 | 2;
}) {
  return (
    <header className="page-header">
      <div>
        {level === 1 ? <h1>{title}</h1> : <h2>{title}</h2>}
        <p>{description}</p>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}
