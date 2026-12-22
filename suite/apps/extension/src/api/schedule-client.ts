import { PublishedWeekSchema, type PublishedWeek } from '@bellframe/core';
import { SCHEDULE_ENDPOINT, apiUrl } from '../config';
import { AuthError, getUsableSession, refreshSession } from '../auth/oauth';
import type { ExtensionSession } from '../auth/types';

export class ScheduleRequestError extends Error {
  constructor(
    message: string,
    readonly kind: 'auth' | 'forbidden' | 'network' | 'server' | 'invalid-response',
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ScheduleRequestError';
  }
}

export type ScheduleFetchResult =
  | { status: 'not-modified'; etag?: string; session: ExtensionSession }
  | { status: 'modified'; data: PublishedWeek; etag?: string; session: ExtensionSession };

function scheduleUrl(weekStart: string): string {
  const url = new URL(apiUrl(SCHEDULE_ENDPOINT));
  url.searchParams.set('week', weekStart);
  url.searchParams.set('divisions', '1');
  return url.toString();
}

async function request(
  weekStart: string,
  session: ExtensionSession,
  etag?: string,
): Promise<Response> {
  // The device-local public cache still needs the signed-in user's token; the endpoint is not anonymous.
  const accessToken = session.isPublic
    ? (await getUsableSession())?.accessToken
    : session.accessToken;
  if (!accessToken) {
    throw new ScheduleRequestError('Sign in again to refresh the schedule.', 'auth', 401);
  }
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    };
    if (etag) headers['If-None-Match'] = etag;
    return await fetch(scheduleUrl(weekStart), {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new ScheduleRequestError('Bellframe could not reach the schedule service.', 'network');
  }
}

export async function fetchPublishedWeek(
  weekStart: string,
  initialSession: ExtensionSession,
  etag?: string,
): Promise<ScheduleFetchResult> {
  let session = initialSession;
  let response = await request(weekStart, session, etag);

  if (response.status === 401 && !session.isMock && !session.isPublic) {
    try {
      session = await refreshSession(session);
    } catch (error) {
      if (error instanceof AuthError && error.code === 'network') {
        throw new ScheduleRequestError(
          'Bellframe could not refresh your session while offline.',
          'network',
        );
      }
      throw new ScheduleRequestError('Your Bellframe session has expired.', 'auth', 401);
    }
    response = await request(weekStart, session, etag);
  }

  if (response.status === 304) {
    const responseEtag = response.headers.get('ETag') ?? etag;
    return {
      status: 'not-modified',
      ...(responseEtag ? { etag: responseEtag } : {}),
      session,
    };
  }
  if (response.status === 401) {
    throw new ScheduleRequestError('Your Bellframe session has expired.', 'auth', response.status);
  }
  if (response.status === 403) {
    throw new ScheduleRequestError(
      'This account does not have access to Bellframe.',
      'forbidden',
      403,
    );
  }
  if (!response.ok) {
    throw new ScheduleRequestError(
      response.status === 404
        ? 'No schedule has been published for this week yet.'
        : `The schedule service returned an error (${response.status}).`,
      'server',
      response.status,
    );
  }

  const payload = (await response.json().catch(() => null)) as unknown;
  const parsed = PublishedWeekSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ScheduleRequestError(
      'The schedule service returned data Bellframe could not verify.',
      'invalid-response',
    );
  }

  const responseEtag = response.headers.get('ETag') ?? undefined;
  return {
    status: 'modified',
    data: parsed.data,
    ...(responseEtag ? { etag: responseEtag } : {}),
    session,
  };
}
