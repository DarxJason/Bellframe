// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { finishAdminGoogleSignIn } from './google-oauth';
import type { SupabaseSessionClient } from '../data/repository';

describe('administrator Google callback', () => {
  afterEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.unstubAllGlobals();
  });
  it('exchanges only the expected one-time code and PKCE proof', async () => {
    const state = 'bellframe_' + 'a'.repeat(43);
    localStorage.setItem(
      'bellframe.admin.google-flow.v1',
      JSON.stringify({ state, verifier: 'verifier', createdAt: Date.now() }),
    );
    window.history.replaceState({}, '', `/auth/google/callback?state=${state}&code=one-time`);
    const setSession = vi.fn().mockResolvedValue({ error: null });
    const fetchMock = vi
      .fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ session: { access_token: 'access', refresh_token: 'refresh' } }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    expect(
      await finishAdminGoogleSignIn({ auth: { setSession } } as unknown as SupabaseSessionClient),
    ).toBe(true);
    expect(setSession).toHaveBeenCalledWith({ access_token: 'access', refresh_token: 'refresh' });
    const requestBody = fetchMock.mock.calls[0]?.[1]?.body;
    if (typeof requestBody !== 'string') throw new Error('Expected Google exchange body.');
    const parsedBody: unknown = JSON.parse(requestBody);
    expect(parsedBody).toMatchObject({
      state,
      codeVerifier: 'verifier',
      redirectUri: 'https://admin.example.org/auth/google/callback',
    });
    expect(window.location.search).toBe('');
    expect(localStorage.getItem('bellframe.admin.google-flow.v1')).toBeNull();
  });
  it('rejects a state mismatch before contacting the backend', async () => {
    localStorage.setItem(
      'bellframe.admin.google-flow.v1',
      JSON.stringify({ state: 'expected', verifier: 'verifier', createdAt: Date.now() }),
    );
    window.history.replaceState({}, '', '/auth/google/callback?state=wrong&code=code');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(finishAdminGoogleSignIn({} as SupabaseSessionClient)).rejects.toThrow(
      'expired or was cancelled',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
