import { createDemoPublishedWeek } from '@bellframe/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ExtensionSession } from '../auth/types';
import { fetchPublishedWeek } from './schedule-client';

const session: ExtensionSession = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: 2_000_000_000_000,
  tokenType: 'bearer',
  user: { email: 'student@school.example', emailVerified: true },
  lastAuthenticatedAt: 1,
  isMock: false,
};

describe('authenticated schedule client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends bearer + ETag headers and handles 304 without parsing a body', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 304, headers: { ETag: '"week-v2"' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchPublishedWeek('2026-08-17', session, '"week-v1"');
    expect(result).toMatchObject({ status: 'not-modified', etag: '"week-v2"' });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer access',
      'If-None-Match': '"week-v1"',
    });
  });

  it('accepts only a schema-valid published response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(createDemoPublishedWeek('2026-08-17')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await expect(fetchPublishedWeek('2026-08-17', session)).resolves.toMatchObject({
      status: 'modified',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ version: 'malformed' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await expect(fetchPublishedWeek('2026-08-17', session)).rejects.toMatchObject({
      kind: 'invalid-response',
    });
  });
});
