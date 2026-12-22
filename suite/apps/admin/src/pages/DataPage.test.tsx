// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../auth/AuthContext';
import { DemoAdminRepository, type StorageLike } from '../data/demoRepository';
import { createDemoSnapshot } from '../domain/demoData';
import { WorkspaceProvider } from '../workspace/WorkspaceProvider';
import { DataPage } from './DataPage';

function DataRoute({ repository }: { repository: DemoAdminRepository }) {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/data?view=unknown')}>
        Invalid view
      </button>
      <DataPage repository={repository} />
    </>
  );
}

it('preserves unsaved user-role selections when switching data tabs and falls back to history', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  const snapshot = createDemoSnapshot();
  const admin = snapshot.roles[0]!;
  snapshot.roles.push({
    ...admin,
    id: 'role-student',
    userId: 'student-user',
    email: 'student@school.example',
    role: 'student',
  });
  const storage: StorageLike = {
    getItem: () => JSON.stringify(snapshot),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  };
  const repository = new DemoAdminRepository(storage);
  const auth: AuthContextValue = {
    status: 'demo',
    identity: { id: admin.userId, email: admin.email, role: 'admin', isDemo: true },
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
            <MemoryRouter initialEntries={['/data?view=users']}>
              <Routes>
                <Route path="/data" element={<DataRoute repository={repository} />} />
              </Routes>
            </MemoryRouter>
          </WorkspaceProvider>
        </AuthContext.Provider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const role = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Role for student@school.example"]',
    )!;
    act(() => {
      role.value = 'staff';
      role.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => {
      Array.from(
        container.querySelectorAll<HTMLButtonElement>('nav[aria-label="Data views"] button'),
      )
        .find((button) => button.textContent === 'Publishing history')!
        .click();
    });
    act(() => {
      Array.from(
        container.querySelectorAll<HTMLButtonElement>('nav[aria-label="Data views"] button'),
      )
        .find((button) => button.textContent === 'Google users')!
        .click();
    });
    expect(role.value).toBe('staff');
    expect(
      container.querySelector('nav[aria-label="Data views"] button[aria-current="page"]')
        ?.textContent,
    ).toBe('Google users');

    act(() => {
      Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
        .find((button) => button.textContent === 'Invalid view')!
        .click();
    });
    expect(
      container.querySelector('nav[aria-label="Data views"] button[aria-current="page"]')
        ?.textContent,
    ).toBe('Publishing history');
  } finally {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.restoreAllMocks();
  }
});
