import { SCHOOL_DOMAIN } from '../config';
import type { ExtensionSession } from './types';

/** Device-local cache identity for the school schedule; requests still carry the signed-in token. */
export function createPublicSession(now = Date.now()): ExtensionSession {
  return {
    accessToken: 'public-schedule-access',
    refreshToken: 'public-schedule-refresh',
    expiresAt: now + 24 * 60 * 60 * 1000,
    tokenType: 'bearer',
    user: { email: `public@${SCHOOL_DOMAIN}`, emailVerified: true },
    lastAuthenticatedAt: now,
    isMock: false,
    isPublic: true,
  };
}
