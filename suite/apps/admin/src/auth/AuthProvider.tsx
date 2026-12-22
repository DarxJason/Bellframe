import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { RealtimeChannel, User } from '@supabase/supabase-js';
import type { AdminRepository, RepositoryMode } from '../data/repository';
import { canManageAdmin, hasExactEmailDomain } from '../data/repository';
import { startAdminGoogleSignIn, finishAdminGoogleSignIn } from './google-oauth';
import {
  AuthContext,
  useAuth,
  type AdminIdentity,
  type AuthContextValue,
  type AuthStatus,
} from './AuthContext';

type AuthProviderProps = {
  repository: AdminRepository | null;
  mode: RepositoryMode;
  children: ReactNode;
};

export function AuthProvider({ repository, mode, children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const channelUserRef = useRef<string | null>(null);
  const verificationRef = useRef(0);

  const clearChannel = useCallback(() => {
    const client = repository?.getRealtimeClient?.();
    if (client && channelRef.current) void client.removeChannel(channelRef.current);
    channelRef.current = null;
    channelUserRef.current = null;
  }, [repository]);

  const verifyUser = useCallback(
    async (user: User | null): Promise<void> => {
      const verificationId = ++verificationRef.current;
      if (!repository || repository.mode !== 'supabase') return;
      if (!user) {
        clearChannel();
        setIdentity(null);
        setStatus('signed-out');
        setMessage(null);
        return;
      }
      if (!hasExactEmailDomain(user.email, 'school.example')) {
        clearChannel();
        setIdentity(null);
        setStatus('forbidden');
        setMessage('This account is not authorized for the Bellframe administrator dashboard.');
        return;
      }
      const assignment = await repository.getRole(user.id);
      if (verificationId !== verificationRef.current) return;
      if (!assignment || !canManageAdmin(assignment.role)) {
        clearChannel();
        setIdentity(null);
        setStatus('forbidden');
        setMessage(
          'This session cannot access your live Bellframe administrator role. Sign in again to refresh access.',
        );
        return;
      }
      const email = user.email?.trim().toLowerCase() ?? assignment.email;
      setIdentity((current) =>
        current?.id === user.id && current.email === email && current.role === assignment.role
          ? current
          : { id: user.id, email, role: 'admin', isDemo: false },
      );
      setStatus('authorized');
      setMessage(null);
      const client = repository.getRealtimeClient?.();
      if (client && (!channelRef.current || channelUserRef.current !== user.id)) {
        clearChannel();
        channelUserRef.current = user.id;
        channelRef.current = client
          .channel(`bellframe-admin-role-${user.id}-${verificationId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'api',
              table: 'school_memberships',
              filter: `user_id=eq.${user.id}`,
            },
            () => {
              const roleCheck = ++verificationRef.current;
              void repository
                .getRole(user.id)
                .then((next) => {
                  if (roleCheck !== verificationRef.current || channelUserRef.current !== user.id)
                    return;
                  if (!next || !canManageAdmin(next.role)) {
                    clearChannel();
                    setIdentity(null);
                    setStatus('forbidden');
                    setMessage('Your administrator role was removed.');
                  }
                })
                .catch(() => {
                  // A network interruption does not mean access was revoked. RLS
                  // still checks every write, and the next auth check retries.
                });
            },
          )
          .subscribe();
      }
    },
    [clearChannel, repository],
  );

  const checkSession = useCallback(
    async (silent = false): Promise<void> => {
      if (mode === 'misconfigured' || !repository) {
        setStatus('misconfigured');
        setIdentity(null);
        setMessage(
          'Production admin access is disabled until the Supabase URL and publishable key are configured.',
        );
        return;
      }
      if (mode === 'demo') {
        setStatus('demo');
        setIdentity({
          id: '10000000-0000-4000-8000-000000000003',
          email: 'admin@school.example',
          role: 'admin',
          isDemo: true,
        });
        setMessage(
          'Development demo - all changes stay in this browser and never grant production access.',
        );
        return;
      }
      if (!silent) setStatus('checking');
      try {
        const client = repository.getRealtimeClient?.();
        if (!client) throw new Error('Supabase authentication is unavailable.');
        const { data, error } = await client.auth.getUser();
        if (error && error.name !== 'AuthSessionMissingError') throw error;
        await verifyUser(data.user ?? null);
      } catch (error) {
        if (silent) return;
        setStatus('error');
        setMessage(error instanceof Error ? error.message : 'Authentication could not be checked.');
      }
    },
    [mode, repository, verifyUser],
  );

  useEffect(() => {
    let active = true;
    const initialClient = repository?.getRealtimeClient?.();
    queueMicrotask(() => {
      if (!active) return;
      void (initialClient ? finishAdminGoogleSignIn(initialClient) : Promise.resolve(false))
        .then(() => checkSession())
        .catch((error: unknown) => {
          setStatus('signed-out');
          setMessage(
            error instanceof Error ? error.message : 'Google sign-in could not be completed.',
          );
        });
    });
    if (mode !== 'supabase' || !repository)
      return () => {
        active = false;
      };
    const client = repository.getRealtimeClient?.();
    if (!client)
      return () => {
        active = false;
      };
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      window.setTimeout(() => {
        if (active)
          void verifyUser(session?.user ?? null).catch(() => {
            setMessage(
              'Access could not be checked while offline. Your unfinished work is retained.',
            );
          });
      }, 0);
    });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void checkSession(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      data.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
      clearChannel();
    };
  }, [checkSession, clearChannel, mode, repository, verifyUser]);

  const signIn = useCallback(async (): Promise<void> => {
    const client = repository?.getRealtimeClient?.();
    if (!client) return;
    setStatus('checking');
    setMessage('Signing in securely...');
    try {
      await startAdminGoogleSignIn();
    } catch (error) {
      setStatus('signed-out');
      setMessage(error instanceof Error ? error.message : 'Google sign-in could not be started.');
      return;
    }
  }, [repository]);

  const signOut = useCallback(async (): Promise<void> => {
    verificationRef.current += 1;
    clearChannel();
    const client = repository?.getRealtimeClient?.();
    if (client) await client.auth.signOut({ scope: 'local' });
    setIdentity(null);
    setStatus(mode === 'demo' ? 'demo' : 'signed-out');
    setMessage(null);
  }, [clearChannel, mode, repository]);

  const retry = useCallback(async (): Promise<void> => {
    if (status !== 'forbidden') {
      await checkSession();
      return;
    }
    await signOut();
    setMessage('Sign in again to create a fresh administrator session.');
  }, [checkSession, signOut, status]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, identity, message, signIn, signOut, retry }),
    [identity, message, retry, signIn, signOut, status],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.status === 'authorized' || auth.status === 'demo') return children;

  const title =
    auth.status === 'checking'
      ? 'Checking administrator access'
      : auth.status === 'signed-out'
        ? 'Sign in to Bellframe Admin'
        : auth.status === 'misconfigured'
          ? 'Admin access is not configured'
          : 'Administrator access unavailable';
  return (
    <main className="auth-screen">
      <section className="auth-panel" aria-labelledby="auth-title" aria-live="polite">
        <div className="brand-lockup">
          <img className="brand-mark" src="/bellframe-icon.png" alt="" />
          <span>Bellframe</span>
        </div>
        <h1 id="auth-title">{title}</h1>
        <p>
          {auth.message ??
            (auth.status === 'checking'
              ? 'Verifying your Google account and live role...'
              : 'Continue with your Example Academy Google account.')}
        </p>
        {auth.status === 'signed-out' ? (
          <div className="auth-form">
            <button className="button primary" type="button" onClick={() => void auth.signIn()}>
              Continue with Google
            </button>
          </div>
        ) : null}
        {auth.status !== 'checking' &&
        auth.status !== 'misconfigured' &&
        auth.status !== 'signed-out' ? (
          <button className="button" type="button" onClick={() => void auth.retry()}>
            {auth.status === 'forbidden' ? 'Sign in again' : 'Check access again'}
          </button>
        ) : null}
        <p className="auth-footnote">
          Access requires a live Example Academy administrator role and is enforced again by Supabase
          RLS.
        </p>
      </section>
    </main>
  );
}
