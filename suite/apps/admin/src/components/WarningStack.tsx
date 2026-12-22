import { useMemo, useState } from 'react';
import type { ValidationIssue } from '../domain/model';
import { Icon } from './Icon';
import { useWarningDismissals } from './useWarningDismissals';
import { warningKey } from './warningDismissals';

export function WarningStack({ issues }: { issues: ValidationIssue[] }) {
  const warnings = useMemo(() => issues.filter((issue) => issue.severity === 'warning'), [issues]);
  const [expanded, setExpanded] = useState(false);
  const { isDismissed, dismiss, clearAll } = useWarningDismissals();
  const visibleWarnings = warnings.filter((issue) => !isDismissed(issue));

  if (!visibleWarnings.length) return null;

  return (
    <section className={`warning-stack${expanded ? ' expanded' : ''}`} aria-label="Warnings">
      <div className="warning-stack-heading">
        <button
          type="button"
          className="warning-stack-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <Icon name="warning" />
          <strong>
            {visibleWarnings.length} warning{visibleWarnings.length === 1 ? '' : 's'}
          </strong>
          <span>{expanded ? 'Collapse' : 'Review'}</span>
        </button>
        <button className="warning-clear-all" type="button" onClick={clearAll}>
          Clear all
        </button>
      </div>
      <ul className="warning-stack-cards">
        {visibleWarnings.map((issue) => (
          <li className="warning-stack-card" key={warningKey(issue)}>
            <div>
              <strong>{issue.scope}</strong>
              <span>{issue.message}</span>
            </div>
            <button
              type="button"
              className="warning-clear"
              aria-label={`Clear warning for ${issue.scope}`}
              onClick={() => dismiss(issue)}
            >
              Clear
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
