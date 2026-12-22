import type { ValidationIssue } from '../domain/model';

/** A cleared warning stays hidden in this browser for this long, then returns. */
export const WARNING_DISMISSAL_MS = 14 * 24 * 60 * 60 * 1000;

/** Warning key -> time it was cleared (ms since epoch). */
export type DismissedWarnings = Record<string, number>;

export const warningKey = (issue: ValidationIssue): string =>
  `${issue.severity}:${issue.scope}|${issue.message}`;

export const warningDismissalStorageKey = (
  repositoryMode: string,
  accountId: string,
  schoolId: string,
): string =>
  `bellframe.admin.warning-dismissals.v2:${encodeURIComponent(repositoryMode)}:${encodeURIComponent(accountId)}:${encodeURIComponent(schoolId)}`;

const isActive = (clearedAt: number, now: number): boolean =>
  clearedAt <= now && now - clearedAt < WARNING_DISMISSAL_MS;

export const dropExpiredWarnings = (
  dismissed: DismissedWarnings,
  now = Date.now(),
): DismissedWarnings =>
  Object.fromEntries(Object.entries(dismissed).filter(([, at]) => isActive(at, now)));

export const isWarningDismissed = (
  dismissed: DismissedWarnings,
  key: string,
  now = Date.now(),
): boolean => {
  const clearedAt = dismissed[key];
  return clearedAt !== undefined && isActive(clearedAt, now);
};

export const readDismissedWarnings = (storageKey: string, now = Date.now()): DismissedWarnings => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    return dropExpiredWarnings(
      Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, number] =>
            typeof entry[1] === 'number' && Number.isFinite(entry[1]),
        ),
      ),
      now,
    );
  } catch {
    return {};
  }
};

export const saveDismissedWarnings = (storageKey: string, dismissed: DismissedWarnings): void => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(dismissed));
  } catch {
    // Dismissal is a convenience; unavailable storage must not affect editing.
  }
};
