import { useCallback, useEffect, useState } from 'react';

import { AUTH_MOCK_ENABLED } from '../config';
import { writeSession } from '../auth/session-storage';
import type { AuthStatus } from '../auth/types';
import { STORAGE_KEYS } from '../storage/keys';
import { loadLocalPopupBootstrap, type LocalPopupBootstrap } from './bootstrap';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bellframe could not complete sign-in.';
}

export function useAuth(initialBootstrap: LocalPopupBootstrap | null = null) {
  const [status, setStatus] = useState<AuthStatus>(
    () => initialBootstrap?.status ?? { state: 'checking' },
  );
  const [bootstrap, setBootstrap] = useState<LocalPopupBootstrap | null>(initialBootstrap);

  const applyLocalBootstrap = useCallback(async () => {
    const next = await loadLocalPopupBootstrap();
    setBootstrap(next);
    setStatus(next.status);
  }, []);

  const check = useCallback(async () => {
    setStatus({ state: 'checking' });
    await applyLocalBootstrap();
  }, [applyLocalBootstrap]);

  useEffect(() => {
    if (initialBootstrap) return undefined;
    let active = true;
    void loadLocalPopupBootstrap().then((next) => {
      if (!active) return;
      setBootstrap(next);
      setStatus(next.status);
    });
    return () => {
      active = false;
    };
  }, [initialBootstrap]);

  useEffect(() => {
    const changes = globalThis.chrome?.storage?.onChanged;
    const handleChange = (
      values: Record<string, chrome.storage.StorageChange>,
      area: chrome.storage.AreaName,
    ) => {
      if (area !== 'session' || !(STORAGE_KEYS.authSession in values)) return;
      if (!values[STORAGE_KEYS.authSession]?.newValue) {
        setBootstrap(null);
        setStatus({ state: 'signed-out' });
        return;
      }
      void applyLocalBootstrap();
    };
    changes?.addListener(handleChange);
    return () => changes?.removeListener(handleChange);
  }, [applyLocalBootstrap]);

  useEffect(() => {
    if (status.state !== 'authenticated' || status.session.isMock) return undefined;
    const timer = window.setTimeout(
      () => void check(),
      Math.max(1000, status.session.expiresAt - Date.now() - 60_000),
    );
    return () => window.clearTimeout(timer);
  }, [status, check]);

  const login = useCallback(
    async (options: { chooseAccount?: boolean } = {}) => {
      setStatus({ state: 'signing-in' });
      try {
        const { createMockSession, signIn } = await import('../auth/oauth');
        const mockSession = createMockSession();
        if (mockSession) {
          await writeSession(mockSession);
          await applyLocalBootstrap();
          return;
        }
        await signIn({ chooseAccount: options.chooseAccount ?? true });
        await applyLocalBootstrap();
      } catch (error) {
        setStatus({ state: 'signed-out', message: errorMessage(error) });
      }
    },
    [applyLocalBootstrap],
  );

  const logout = useCallback(async () => {
    const session = status.state === 'authenticated' ? status.session : null;
    setBootstrap(null);
    setStatus({ state: 'signed-out' });
    const { signOut } = await import('../auth/oauth');
    await signOut(session);
  }, [status]);

  const cancel = useCallback(async () => {
    setBootstrap(null);
    setStatus({ state: 'signed-out' });
    const { signOut } = await import('../auth/oauth');
    await signOut(null);
  }, []);

  const expire = useCallback(async () => {
    setBootstrap(null);
    setStatus({ state: 'signed-out', message: 'Your session expired. Sign in again to continue.' });
    const { signOut } = await import('../auth/oauth');
    await signOut(null);
  }, []);

  return {
    status,
    bootstrap,
    check,
    login,
    logout,
    cancel,
    expire,
    mockEnabled: AUTH_MOCK_ENABLED,
  };
}
