import type { ValidationIssue } from '../domain/model';
import { Icon } from './Icon';
import { useWarningDismissals } from './useWarningDismissals';

export function IssuePanel({ issues, scope }: { issues: ValidationIssue[]; scope?: string }) {
  const { isDismissed, dismiss } = useWarningDismissals();
  const visible = (scope ? issues.filter((issue) => issue.scope.startsWith(scope)) : issues).filter(
    (issue) => issue.severity === 'error' || !isDismissed(issue),
  );
  if (visible.length === 0) return null;
  return (
    <section className="issue-panel" aria-label="Validation results">
      <div className="issue-panel-title">
        <Icon name="warning" />{' '}
        <strong>
          {visible.length} validation item{visible.length === 1 ? '' : 's'}
        </strong>
      </div>
      <ul>
        {visible.map((issue, index) => (
          <li key={`${issue.scope}-${issue.message}-${index}`} className={issue.severity}>
            <div>
              <span>{issue.severity}</span>
              <strong>{issue.scope}</strong> - {issue.message}
            </div>
            {issue.severity === 'warning' ? (
              <button
                type="button"
                aria-label={`Clear warning for ${issue.scope}`}
                onClick={() => dismiss(issue)}
              >
                Clear
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
