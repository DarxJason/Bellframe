// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminRepository } from '../data/repository';
import { AuthGate, AuthProvider } from './AuthProvider';
import { WorkspaceProvider } from '../workspace/WorkspaceProvider';
import { useWorkspace, type WorkspaceContextValue } from '../workspace/WorkspaceContext';
import { createDemoSnapshot } from '../domain/demoData';

const adminUser = {
  id: '10000000-0000-4000-8000-000000000001',
  email: 'owner@school.example',
};
const secondAdminUser = {
  id: '10000000-0000-4000-8000-000000000002',
  email: ' Second.Admin@SCHOOL.EXAMPLE ',
};

describe('administrator access recovery', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
    sessionStorage.clear();
    localStorage.clear();
  });

  it.each([adminUser, secondAdminUser])(
    'keeps edits through token refresh, repeated sign-in, focus checks, and role checks for $email, while still revoking removed access',
    async (user) => {
      let workspace: WorkspaceContextValue | undefined;
      let authChanged: (event: string, session: { user: typeof user } | null) => void = () => {};
      let roleChanged: () => void = () => {};
      let authorized = true;
      const channel = {
        on: vi.fn((_event: string, _filter: unknown, callback: () => void) => {
          roleChanged = callback;
          return channel;
        }),
        subscribe: vi.fn(() => channel),
      };
      const client = {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
          onAuthStateChange: vi.fn((callback: typeof authChanged) => {
            authChanged = callback;
            return { data: { subscription: { unsubscribe: vi.fn() } } };
          }),
        },
        channel: vi.fn(() => channel),
        removeChannel: vi.fn().mockResolvedValue('ok'),
      };
      const loadWorkspace = vi.fn().mockResolvedValue(createDemoSnapshot());
      const repository = {
        mode: 'supabase',
        loadWorkspace,
        getRole: vi.fn(() =>
          Promise.resolve(authorized ? { role: 'admin', email: user.email } : null),
        ),
        getRealtimeClient: () => client,
      } as unknown as AdminRepository;
      const Probe = () => {
        workspace = useWorkspace();
        return <p>Workspace editor</p>;
      };
      await act(async () => {
        root.render(
          <AuthProvider repository={repository} mode="supabase">
            <AuthGate>
              <WorkspaceProvider repository={repository}>
                <Probe />
              </WorkspaceProvider>
            </AuthGate>
          </AuthProvider>,
        );
        await Promise.resolve();
      });
      expect(workspace?.draft).not.toBeNull();
      await act(async () => {
        workspace?.updateDraft((draft) => ({
          ...draft,
          settings: { ...draft.settings, schoolDayStart: '08:17' },
        }));
        workspace?.updateEditor(() => ({ publishSummary: 'Do not wipe this' }));
        await Promise.resolve();
      });
      await act(async () => {
        authChanged('TOKEN_REFRESHED', { user: { ...user } });
        authChanged('SIGNED_IN', { user: { ...user } });
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((resolve) => setTimeout(resolve, 10));
        roleChanged();
        await Promise.resolve();
      });
      expect(loadWorkspace).toHaveBeenCalledTimes(1);
      expect(client.channel).toHaveBeenCalledTimes(1);
      expect(workspace?.draft?.settings.schoolDayStart).toBe('08:17');
      expect(workspace?.editor.publishSummary).toBe('Do not wipe this');
      expect(container.textContent).toBe('Workspace editor');
      await act(async () => {
        authorized = false;
        roleChanged();
        await Promise.resolve();
      });
      expect(container.textContent).toContain('Your administrator role was removed.');
      expect(container.textContent).not.toContain('Workspace editor');
    },
  );

  it.each([
    { label: 'missing', user: { id: 'missing-email' }, role: 'admin' },
    { label: 'outside', user: { id: 'outside', email: 'admin@gmail.com' }, role: 'admin' },
    {
      label: 'lookalike',
      user: { id: 'lookalike', email: 'admin@school.example.example.com' },
      role: 'admin',
    },
    {
      label: 'student',
      user: { id: 'student', email: 'student@school.example' },
      role: 'student',
    },
    { label: 'staff', user: { id: 'staff', email: 'staff@school.example' }, role: 'staff' },
    {
      label: 'no active role',
      user: { id: 'inactive', email: 'inactive@school.example' },
      role: null,
    },
  ])('denies $label accounts', async ({ user, role }) => {
    const getRole = vi.fn().mockResolvedValue(role ? { role, email: user.email } : null);
    const repository = {
      mode: 'supabase',
      getRole,
      getRealtimeClient: () => ({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
          onAuthStateChange: vi
            .fn()
            .mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
        },
      }),
    } as unknown as AdminRepository;
    await act(async () => {
      root.render(
        <AuthProvider repository={repository} mode="supabase">
          <AuthGate>
            <p>Administrator workspace</p>
          </AuthGate>
        </AuthProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('Administrator access unavailable');
    expect(container.textContent).not.toContain('Administrator workspace');
    if (user.email === undefined || !user.email.endsWith('@school.example')) {
      expect(getRole).not.toHaveBeenCalled();
    } else {
      expect(getRole).toHaveBeenCalledWith(user.id);
    }
  });

  it('preserves callback failures when the initial session event arrives', async () => {
    window.history.replaceState({}, '', '/auth/google/callback?state=invalid&code=invalid');
    const repository = {
      mode: 'supabase',
      getRealtimeClient: () => ({
        auth: {
          onAuthStateChange: (callback: (event: string, session: null) => void) => {
            queueMicrotask(() => callback('INITIAL_SESSION', null));
            return { data: { subscription: { unsubscribe: vi.fn() } } };
          },
        },
      }),
    } as unknown as AdminRepository;
    await act(async () => {
      root.render(
        <AuthProvider repository={repository} mode="supabase">
          <AuthGate>
            <p>Administrator workspace</p>
          </AuthGate>
        </AuthProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(container.textContent).toContain('Start Google sign-in again from this browser.');
    expect(window.location.search).toBe('');
  });

  it('turns a forbidden retry into a fresh administrator sign-in', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    const repository = {
      mode: 'supabase',
      getRole: vi.fn().mockResolvedValue(null),
      getRealtimeClient: () => ({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: adminUser }, error: null }),
          onAuthStateChange: vi.fn().mockReturnValue({
            data: { subscription: { unsubscribe: vi.fn() } },
          }),
          signOut,
        },
      }),
    } as unknown as AdminRepository;

    await act(async () => {
      root.render(
        <AuthProvider repository={repository} mode="supabase">
          <AuthGate>
            <p>Administrator workspace</p>
          </AuthGate>
        </AuthProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Administrator access unavailable');
    expect(container.textContent).toContain('Sign in again to refresh access.');

    const retry = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Sign in again',
    );
    expect(retry).toBeDefined();

    await act(async () => {
      retry?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(container.textContent).toContain('Sign in to Bellframe Admin');
    expect(container.textContent).toContain(
      'Sign in again to create a fresh administrator session.',
    );
    expect(container.textContent).toContain('Continue with Google');
  });
});
