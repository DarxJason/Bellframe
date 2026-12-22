import { z } from 'zod';

import {
  API_BASE_URL,
  AUTH_MOCK_ENABLED,
  MOCK_USER_EMAIL,
  OAUTH_ENDPOINTS,
  SCHOOL_DOMAIN,
  apiUrl,
} from '../config';
import { hasExactDomain } from './domain';
import { isSameAuthSession, withAuthSessionLock } from './auth-lock';
import {
  clearSession,
  readPersistedRefreshToken,
  readSession,
  writeSession,
} from './session-storage';
import type { ExtensionSession } from './types';

export { createPublicSession } from './public-session';

const bridgeUserSchema = z
  .object({
    email: z.string().email(),
    email_verified: z.boolean(),
  })
  .passthrough();

const bridgeResponseSchema = z
  .object({
    session: z
      .object({
        access_token: z.string().min(1).max(8192),
        refresh_token: z.string().min(1).max(8192),
        expires_at: z.number().finite().optional(),
        expires_in: z.number().finite().positive().optional(),
        token_type: z.string().optional(),
      })
      .passthrough(),
    user: bridgeUserSchema,
  })
  .passthrough();

const startResponseSchema = z.object({
  // Never open Chrome's trusted sign-in window on anything but Google.
  authorizationUrl: z
    .string()
    .url()
    .refine((value) => new URL(value).origin === 'https://accounts.google.com'),
  state: z.string().min(20).max(256),
});

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'configuration'
      | 'cancelled'
      | 'network'
      | 'invalid-response'
      | 'invalid-domain'
      | 'unverified-email'
      | 'expired-session',
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function createPkceVerifier(): string {
  const bytes = new Uint8Array(64);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

export async function createPkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

async function postJson(path: string, body: unknown, accessToken?: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AuthError('Bellframe could not reach the sign-in service.', 'network');
  }

  const payload = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const serverCode =
      typeof payload === 'object' && payload !== null && 'error' in payload
        ? String(payload.error)
        : '';
    const message =
      serverCode === 'access_denied' || response.status === 403
        ? `Sign in with a verified Example Academy Google account (@${SCHOOL_DOMAIN}).`
        : serverCode === 'invalid_grant' || response.status === 401
          ? 'Your Google session has expired. Sign in again to continue.'
          : serverCode === 'rate_limit_exceeded'
            ? 'Too many sign-in attempts were made. Wait a few minutes and try again.'
            : `Sign-in failed (${response.status}).`;
    throw new AuthError(
      message,
      response.status === 401
        ? 'expired-session'
        : response.status === 403
          ? 'invalid-domain'
          : 'network',
    );
  }
  return payload;
}

function normalizeExpiresAt(expiresAt: number | undefined, expiresIn: number | undefined): number {
  if (expiresAt !== undefined) return expiresAt > 10_000_000_000 ? expiresAt : expiresAt * 1000;
  return Date.now() + (expiresIn ?? 3600) * 1000;
}

function normalizeBridgeSession(
  payload: unknown,
  lastAuthenticatedAt = Date.now(),
): ExtensionSession {
  const parsed = bridgeResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AuthError('The sign-in service returned an invalid session.', 'invalid-response');
  }

  const email = parsed.data.user.email.trim().toLowerCase();
  if (!parsed.data.user.email_verified) {
    throw new AuthError('Google did not provide a verified email address.', 'unverified-email');
  }
  if (!hasExactDomain(email, SCHOOL_DOMAIN)) {
    throw new AuthError(`Sign in with an @${SCHOOL_DOMAIN} account.`, 'invalid-domain');
  }

  return {
    accessToken: parsed.data.session.access_token,
    refreshToken: parsed.data.session.refresh_token,
    expiresAt: normalizeExpiresAt(parsed.data.session.expires_at, parsed.data.session.expires_in),
    tokenType: 'bearer',
    user: { email, emailVerified: true },
    lastAuthenticatedAt,
    isMock: false,
  };
}

function getRedirectUrl(): string {
  if (!globalThis.chrome?.identity?.getRedirectURL) {
    throw new AuthError(
      'Chrome Identity is unavailable. Load Bellframe as an extension.',
      'configuration',
    );
  }
  return chrome.identity.getRedirectURL('oauth2');
}

function launchWebAuthFlow(url: string): Promise<string> {
  if (!globalThis.chrome?.identity?.launchWebAuthFlow) {
    throw new AuthError(
      'Chrome Identity is unavailable. Load Bellframe as an extension.',
      'configuration',
    );
  }

  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url, interactive: true }, (redirectedTo) => {
      const lastError = globalThis.chrome?.runtime?.lastError;
      if (lastError || !redirectedTo) {
        reject(new AuthError(lastError?.message || 'Sign-in was cancelled.', 'cancelled'));
        return;
      }
      resolve(redirectedTo);
    });
  });
}

export function parseOAuthCallback(
  callbackUrl: string,
  redirectUri: string,
  expectedState: string,
): { code: string; state: string } {
  let callback: URL;
  let expected: URL;
  try {
    callback = new URL(callbackUrl);
    expected = new URL(redirectUri);
  } catch {
    throw new AuthError('Google returned an invalid sign-in response.', 'invalid-response');
  }
  if (callback.origin !== expected.origin || callback.pathname !== expected.pathname) {
    throw new AuthError('Google returned to an unexpected address.', 'invalid-response');
  }

  const error =
    callback.searchParams.get('error_description') ?? callback.searchParams.get('error');
  if (error) throw new AuthError(error, 'cancelled');

  const code = callback.searchParams.get('code');
  const state = callback.searchParams.get('state');
  if (!code || !state || state !== expectedState) {
    throw new AuthError('The sign-in response could not be verified.', 'invalid-response');
  }
  return { code, state };
}

export async function signIn(options: { chooseAccount?: boolean } = {}): Promise<ExtensionSession> {
  if (AUTH_MOCK_ENABLED) {
    if (!hasExactDomain(MOCK_USER_EMAIL, SCHOOL_DOMAIN)) {
      throw new AuthError(
        'The configured mock user is outside the school domain.',
        'invalid-domain',
      );
    }
    const now = Date.now();
    const mockSession: ExtensionSession = {
      accessToken: 'development-mock-access-token',
      refreshToken: 'development-mock-refresh-token',
      expiresAt: now + 60 * 60 * 1000,
      tokenType: 'bearer',
      user: { email: MOCK_USER_EMAIL.toLowerCase(), emailVerified: true },
      lastAuthenticatedAt: now,
      isMock: true,
    };
    await withAuthSessionLock(() => writeSession(mockSession));
    return mockSession;
  }

  if (API_BASE_URL.includes('<')) {
    throw new AuthError('Set VITE_API_BASE_URL before signing in.', 'configuration');
  }

  const redirectUri = getRedirectUrl();
  const codeVerifier = createPkceVerifier();
  const codeChallenge = await createPkceChallenge(codeVerifier);
  const startPayload = await postJson(OAUTH_ENDPOINTS.start, {
    redirectUri,
    codeChallenge,
    codeChallengeMethod: 'S256',
    ...(options.chooseAccount ? { prompt: 'select_account' } : {}),
  });
  const start = startResponseSchema.safeParse(startPayload);
  if (!start.success) {
    throw new AuthError(
      'The sign-in service returned an invalid authorization URL.',
      'invalid-response',
    );
  }

  const callbackUrl = await launchWebAuthFlow(start.data.authorizationUrl);
  const callback = parseOAuthCallback(callbackUrl, redirectUri, start.data.state);
  const exchangePayload = await postJson(OAUTH_ENDPOINTS.exchange, {
    code: callback.code,
    state: callback.state,
    redirectUri,
    codeVerifier,
  });
  const session = normalizeBridgeSession(exchangePayload);
  await withAuthSessionLock(() => writeSession(session));
  return session;
}

let refreshInFlight: Promise<ExtensionSession> | null = null;
let signOutInFlight: Promise<void> | null = null;

async function clearProtectedState(): Promise<void> {
  // Authentication never owns the device's settings, class names, or public schedule cache.
  await clearSession();
}

async function refreshWithToken(
  refreshToken: string,
  currentSession: ExtensionSession | null = null,
): Promise<ExtensionSession> {
  const payload = await postJson(OAUTH_ENDPOINTS.refresh, { refreshToken });
  const refreshed = normalizeBridgeSession(payload, currentSession?.lastAuthenticatedAt);
  if (
    currentSession &&
    refreshed.user.email.trim().toLowerCase() !== currentSession.user.email.trim().toLowerCase()
  ) {
    throw new AuthError('The Google account changed during session refresh.', 'expired-session');
  }
  return refreshed;
}

async function restoreFromPersistedRefreshToken(refreshToken: string): Promise<ExtensionSession> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = withAuthSessionLock(async () => {
    // Another popup/background context may have restored the session while we
    // were waiting for the lock. Reuse it instead of rotating twice.
    const active = await readSession();
    if (active) return active;
    const currentCredential = await readPersistedRefreshToken();
    if (!currentCredential || currentCredential.refreshToken !== refreshToken) {
      throw new AuthError('This session is no longer active.', 'expired-session');
    }
    const restored = await refreshWithToken(refreshToken);
    await writeSession(restored, { preserveProtectedState: true });
    return restored;
  }).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export async function refreshSession(session: ExtensionSession): Promise<ExtensionSession> {
  if (session.isMock || session.isPublic) return session;
  if (signOutInFlight) {
    throw new AuthError('This session is signing out.', 'expired-session');
  }
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = withAuthSessionLock(async () => {
    const currentSession = await readSession();
    if (!isSameAuthSession(currentSession, session)) {
      if (
        currentSession &&
        currentSession.user.email.trim().toLowerCase() === session.user.email.trim().toLowerCase()
      ) {
        // Another popup/worker context rotated the same account while this
        // request waited for the cross-context lock. Reuse that newer session.
        return currentSession;
      }
      throw new AuthError('This session is no longer active.', 'expired-session');
    }
    try {
      const refreshed = await refreshWithToken(session.refreshToken, session);
      if (!isSameAuthSession(await readSession(), currentSession)) {
        throw new AuthError('This session is no longer active.', 'expired-session');
      }
      await writeSession(refreshed);
      return refreshed;
    } catch (error) {
      if (error instanceof AuthError && error.code !== 'network') {
        await clearProtectedState();
      }
      throw error;
    }
  }).finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

/** Returns the active in-memory/session-area session without a freshness window. */
export async function getLocallyTrustedSession(
  _now = Date.now(),
): Promise<ExtensionSession | null> {
  void _now;
  const session = await readSession();
  if (!session) return null;
  if (session.isPublic) {
    await clearSession();
    return null;
  }
  if (
    !hasExactDomain(session.user.email, SCHOOL_DOMAIN) ||
    (session.isMock && !AUTH_MOCK_ENABLED)
  ) {
    await clearProtectedState();
    return null;
  }
  return session;
}

/**
 * Restores a session after a browser/service-worker restart. The persisted
 * refresh token is never treated as an identity assertion; the OAuth bridge
 * must rotate it and return a freshly verified Google identity first.
 */
export async function getUsableSession(now = Date.now()): Promise<ExtensionSession | null> {
  const active = await getLocallyTrustedSession();
  if (active) {
    if (active.expiresAt > now + 60_000) return active;
    try {
      return await refreshSession(active);
    } catch (error) {
      // Keep the refresh credential for retry, but never unlock with an expired bearer.
      if (error instanceof AuthError && error.code === 'network') return null;
      return null;
    }
  }

  const persisted = await readPersistedRefreshToken();
  if (!persisted) return null;
  try {
    return await restoreFromPersistedRefreshToken(persisted.refreshToken);
  } catch (error) {
    if (error instanceof AuthError && error.code !== 'network') {
      await clearProtectedState();
    }
    return null;
  }
}

export async function signOut(session: ExtensionSession | null): Promise<void> {
  if (signOutInFlight) return signOutInFlight;

  signOutInFlight = (async () => {
    const currentSession = await withAuthSessionLock(async () => {
      const latest = (await readSession()) ?? session;
      await clearProtectedState();
      return latest;
    });
    try {
      if (currentSession && !currentSession.isMock && !currentSession.isPublic) {
        await postJson(
          OAUTH_ENDPOINTS.signout,
          { refreshToken: currentSession.refreshToken },
          currentSession.accessToken,
        );
      }
    } catch {
      // Sign-out is local-first. A sleeping/offline server must not keep the
      // protected UI available after the local credentials were cleared.
    }
  })().finally(() => {
    signOutInFlight = null;
  });

  return signOutInFlight;
}

export function createMockSession(): ExtensionSession | null {
  if (!AUTH_MOCK_ENABLED || !hasExactDomain(MOCK_USER_EMAIL, SCHOOL_DOMAIN)) return null;
  const now = Date.now();
  return {
    accessToken: 'development-mock-access-token',
    refreshToken: 'development-mock-refresh-token',
    expiresAt: now + 60 * 60 * 1000,
    tokenType: 'bearer',
    user: { email: MOCK_USER_EMAIL.toLowerCase(), emailVerified: true },
    lastAuthenticatedAt: now,
    isMock: true,
  };
}
