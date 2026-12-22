import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { ValidationIssue } from '../domain/model';
import { WarningDismissalContext } from './warningDismissalContext';
import {
  dropExpiredWarnings,
  isWarningDismissed,
  readDismissedWarnings,
  saveDismissedWarnings,
  warningKey,
  type DismissedWarnings,
} from './warningDismissals';

export function WarningDismissalProvider({
  storageKey,
  activeIssues,
  children,
}: {
  storageKey: string;
  activeIssues: ValidationIssue[];
  children: ReactNode;
}) {
  const [dismissed, setDismissed] = useState<DismissedWarnings>(() =>
    readDismissedWarnings(storageKey),
  );

  const add = useCallback(
    (issues: ValidationIssue[]) => {
      const now = Date.now();
      const next = dropExpiredWarnings(dismissed, now);
      for (const issue of issues) next[warningKey(issue)] = now;
      setDismissed(next);
      saveDismissedWarnings(storageKey, next);
    },
    [dismissed, storageKey],
  );

  const value = useMemo(
    () => ({
      isDismissed: (issue: ValidationIssue) => isWarningDismissed(dismissed, warningKey(issue)),
      dismiss: (issue: ValidationIssue) => add([issue]),
      clearAll: () => add(activeIssues.filter((issue) => issue.severity === 'warning')),
    }),
    [dismissed, activeIssues, add],
  );

  return (
    <WarningDismissalContext.Provider value={value}>{children}</WarningDismissalContext.Provider>
  );
}
