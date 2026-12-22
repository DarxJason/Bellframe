// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ValidationIssue } from '../domain/model';
import { IssuePanel } from './IssuePanel';
import { WarningDismissalProvider } from './WarningDismissalProvider';
import { WarningStack } from './WarningStack';

describe('warning presentation', () => {
  let container: HTMLDivElement;
  let root: Root;
  const warning: ValidationIssue = {
    severity: 'warning',
    scope: 'A Schedule / Lunch',
    message: 'Block falls outside the validation boundary.',
  };
  const error: ValidationIssue = {
    severity: 'error',
    scope: 'A Schedule / Class',
    message: 'Block name is required.',
  };

  const render = (activeIssues: ValidationIssue[]) => {
    act(() => {
      root.render(
        <WarningDismissalProvider
          storageKey="bellframe.admin.warning-dismissals.v2:demo:admin:school"
          activeIssues={activeIssues}
        >
          <WarningStack issues={activeIssues} />
          <IssuePanel issues={activeIssues} />
        </WarningDismissalProvider>,
      );
    });
  };

  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  });

  it('syncs clears across panels, preserves errors, and keeps a cleared warning hidden for 14 days', () => {
    render([warning, error]);
    expect(container.textContent).toContain(warning.message);
    expect(container.textContent).toContain(error.message);

    act(() => {
      container.querySelector<HTMLButtonElement>('.issue-panel button')?.click();
    });
    expect(container.textContent).not.toContain(warning.message);
    expect(container.textContent).toContain(error.message);

    // Still hidden after the issue list changes and after a reload (fresh provider).
    render([error]);
    render([warning, error]);
    expect(container.textContent).not.toContain(warning.message);

    const storageKey = 'bellframe.admin.warning-dismissals.v2:demo:admin:school';
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, number>;
    expect(Object.keys(stored)).toEqual([
      'warning:A Schedule / Lunch|Block falls outside the validation boundary.',
    ]);

    // Once 14 days have passed the warning is shown again.
    const [key] = Object.keys(stored);
    localStorage.setItem(
      storageKey,
      JSON.stringify({ [key!]: Date.now() - 15 * 24 * 60 * 60 * 1000 }),
    );
    act(() => root.unmount());
    root = createRoot(container);
    render([warning, error]);
    expect(container.textContent).toContain(warning.message);
  });
});
