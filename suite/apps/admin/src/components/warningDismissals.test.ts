// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  WARNING_DISMISSAL_MS,
  isWarningDismissed,
  readDismissedWarnings,
  saveDismissedWarnings,
  warningDismissalStorageKey,
} from './warningDismissals';

describe('warning dismissal storage', () => {
  const warning = 'warning:Template A / Lunch|Check lunch';
  const storageKey = warningDismissalStorageKey('demo', 'admin-a', 'school-a');

  beforeEach(() => localStorage.clear());

  it('scopes dismissals to repository and account', () => {
    expect(storageKey).not.toBe(warningDismissalStorageKey('supabase', 'admin-a', 'school-a'));
    expect(storageKey).not.toBe(warningDismissalStorageKey('demo', 'admin-b', 'school-a'));
  });

  it('hides a cleared warning for 14 days, then lets it come back', () => {
    const clearedAt = 1_000_000;
    const dismissed = { [warning]: clearedAt };

    expect(isWarningDismissed(dismissed, warning, clearedAt + WARNING_DISMISSAL_MS - 1)).toBe(true);
    expect(isWarningDismissed(dismissed, warning, clearedAt + WARNING_DISMISSAL_MS)).toBe(false);
    expect(isWarningDismissed(dismissed, 'warning:other|x', clearedAt)).toBe(false);
  });

  it('persists in localStorage, drops expired entries and ignores corrupt data', () => {
    const now = 5 * WARNING_DISMISSAL_MS;
    saveDismissedWarnings(storageKey, { [warning]: now - 1000, 'warning:old|x': 0 });
    expect(readDismissedWarnings(storageKey, now)).toEqual({ [warning]: now - 1000 });

    localStorage.setItem(storageKey, '["not","an","object"]');
    expect(readDismissedWarnings(storageKey, now)).toEqual({});
    localStorage.setItem(storageKey, '{bad json');
    expect(readDismissedWarnings(storageKey, now)).toEqual({});
  });
});
