// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../auth/AuthContext';
import { createDemoSnapshot } from '../domain/demoData';
import { DemoAdminRepository } from '../data/demoRepository';
import { WorkspaceProvider } from '../workspace/WorkspaceProvider';
import { useWorkspace, type WorkspaceContextValue } from '../workspace/WorkspaceContext';
import { RolesPage } from './RolesPage';

it('shows combined source attribution once, filters by source, and retains role edits across filters', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  const snapshot = createDemoSnapshot();
  const administrator = snapshot.roles[0]!;
  const legacy = {
    ...administrator,
    id: 'legacy-user',
    userId: 'legacy-user',
    email: 'legacy@school.example',
    role: 'student' as const,
  };
  delete legacy.loginSources;
  snapshot.roles.push(
    {
      ...administrator,
      id: 'source-student',
      userId: 'student-user',
      email: 'student@school.example',
      role: 'student',
      loginSources: ['extension'],
    },
    {
      ...administrator,
      id: 'source-staff',
      userId: 'staff-user',
      email: 'staff@school.example',
      role: 'staff',
      loginSources: ['website'],
    },
    legacy,
  );
  const repository = new DemoAdminRepository({
    getItem: () => JSON.stringify(snapshot),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  const update = vi.spyOn(repository, 'upsertRole');
  const auth: AuthContextValue = {
    status: 'demo',
    identity: { id: administrator.userId, email: administrator.email, role: 'admin', isDemo: true },
    message: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
    retry: vi.fn(),
  };
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(
        <AuthContext.Provider value={auth}>
          <WorkspaceProvider repository={repository}>
            <RolesPage repository={repository} />
          </WorkspaceProvider>
        </AuthContext.Provider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(container.textContent).toContain('Not yet recorded');

    const filter = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Filter users by sign-in source"]',
    )!;
    const choose = async (value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(
          filter,
          value,
        );
        filter.dispatchEvent(new Event('change', { bubbles: true }));
        await Promise.resolve();
      });
    await choose('extension');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2);
    const combinedRow = Array.from(container.querySelectorAll('tbody tr')).find((row) =>
      row.textContent?.includes(administrator.email),
    )!;
    expect(combinedRow.textContent).toContain('Website');
    expect(combinedRow.textContent).toContain('Extension');
    const studentRow = Array.from(container.querySelectorAll('tbody tr')).find((row) =>
      row.textContent?.includes('student@school.example'),
    )!;
    const studentRole = studentRow.querySelector<HTMLSelectElement>('select')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(
        studentRole,
        'staff',
      );
      studentRole.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });

    await choose('website');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(container.textContent).toContain('staff@school.example');
    await choose('extension');
    const restoredStudent = Array.from(container.querySelectorAll('tbody tr')).find((row) =>
      row.textContent?.includes('student@school.example'),
    )!;
    expect(restoredStudent.querySelector('select')?.value).toBe('staff');
    await act(async () => {
      restoredStudent.querySelector<HTMLButtonElement>('button')!.click();
      await Promise.resolve();
    });
    expect(update).toHaveBeenCalledWith(snapshot.draft.settings.schoolId, {
      userId: 'student-user',
      email: 'student@school.example',
      role: 'staff',
    });
  } finally {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.restoreAllMocks();
  }
});

it('saves only the selected role, retains a dirty schedule and failed selections, and protects the current administrator', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  const snapshot = createDemoSnapshot();
  const administrator = snapshot.roles[0]!;
  const student = {
    ...administrator,
    id: 'student-role',
    userId: 'student-user',
    email: 'student@school.example',
    role: 'student' as const,
  };
  snapshot.roles.push(student);
  const repository = new DemoAdminRepository({
    getItem: () => JSON.stringify(snapshot),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  const load = vi.spyOn(repository, 'loadWorkspace');
  const update = vi.spyOn(repository, 'upsertRole');
  const auth: AuthContextValue = {
    status: 'demo',
    identity: { id: administrator.userId, email: administrator.email, role: 'admin', isDemo: true },
    message: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
    retry: vi.fn(),
  };
  let workspace: WorkspaceContextValue | undefined;
  const Probe = () => {
    workspace = useWorkspace();
    return <RolesPage repository={repository} />;
  };
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(
        <AuthContext.Provider value={auth}>
          <WorkspaceProvider repository={repository}>
            <Probe />
          </WorkspaceProvider>
        </AuthContext.Provider>,
      );
      await Promise.resolve();
    });
    await act(async () => {
      workspace?.updateDraft((draft) => ({
        ...draft,
        settings: { ...draft.settings, schoolDayStart: '08:17' },
      }));
      await Promise.resolve();
    });
    const select = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Role for student@school.example"]',
    )!;
    const save = select.closest('tr')!.querySelector<HTMLButtonElement>('button')!;
    await act(async () => {
      select.value = 'admin';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    await act(async () => {
      save.click();
      await Promise.resolve();
    });
    expect(update).toHaveBeenCalledWith(snapshot.draft.settings.schoolId, {
      userId: student.userId,
      email: student.email,
      role: 'admin',
    });
    expect(load).toHaveBeenCalledTimes(1);
    expect(workspace?.draft?.settings.schoolDayStart).toBe('08:17');
    expect(workspace?.dirty).toBe(true);
    expect(workspace?.snapshot?.roles.find((role) => role.userId === student.userId)?.role).toBe(
      'admin',
    );
    update.mockRejectedValueOnce(new Error('Network interrupted'));
    await act(async () => {
      select.value = 'staff';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    await act(async () => {
      save.click();
      await Promise.resolve();
    });
    expect(select.value).toBe('staff');
    expect(container.textContent).toContain('Network interrupted');
    expect(
      Array.from(container.querySelectorAll('tbody tr'))
        .find((row) => row.textContent?.includes(administrator.email))
        ?.querySelector<HTMLButtonElement>('button')?.disabled,
    ).toBe(true);
  } finally {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.restoreAllMocks();
  }
});
