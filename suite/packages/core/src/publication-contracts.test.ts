import { describe, expect, it } from 'vitest';

import { PublishRequestSchema, PublishResultSchema } from './contracts';

describe('publication contracts', () => {
  const idempotencyKey = '10000000-0000-4000-8000-000000000008';

  it('matches the database change-summary boundary', () => {
    expect(
      PublishRequestSchema.safeParse({ idempotencyKey, changeSummary: 'a'.repeat(500) }).success,
    ).toBe(true);
    expect(
      PublishRequestSchema.safeParse({ idempotencyKey, changeSummary: 'a'.repeat(501) }).success,
    ).toBe(false);
  });

  it('accepts the database publish result with a string version and required publisher', () => {
    expect(
      PublishResultSchema.parse({
        version: '3',
        publishedAt: '2026-07-14T20:30:00.000Z',
        publishedBy: '10000000-0000-4000-8000-000000000009',
      }),
    ).toEqual({
      version: '3',
      publishedAt: '2026-07-14T20:30:00.000Z',
      publishedBy: '10000000-0000-4000-8000-000000000009',
    });
  });

  it('rejects numeric versions and results without a publisher', () => {
    const result = {
      version: '3',
      publishedAt: '2026-07-14T20:30:00.000Z',
      publishedBy: '10000000-0000-4000-8000-000000000009',
    };

    expect(PublishResultSchema.safeParse({ ...result, version: 3 }).success).toBe(false);
    const withoutPublisher = { version: result.version, publishedAt: result.publishedAt };
    expect(PublishResultSchema.safeParse(withoutPublisher).success).toBe(false);
  });
});
