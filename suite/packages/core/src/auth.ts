import { z } from 'zod';

import { GOOGLE_ISSUERS, GOOGLE_OAUTH_CLIENT_ID, SCHOOL_EMAIL_DOMAIN } from './constants';
import type { AuthSession, AuthStatus, BellframeRole } from './contracts';

export const GoogleIdentityClaimsSchema = z
  .object({
    sub: z.string().min(1),
    email: z.string().optional(),
    email_verified: z.boolean().optional(),
    iss: z.string(),
    aud: z.union([z.string(), z.array(z.string()).min(1)]),
    azp: z.string().optional(),
    exp: z.number().int(),
    iat: z.number().int().optional(),
    hd: z.string().optional(),
    nonce: z.string().optional(),
    name: z.string().optional(),
    picture: z.string().optional(),
  })
  .passthrough();
export type GoogleIdentityClaims = z.infer<typeof GoogleIdentityClaimsSchema>;

export type IdentityClaimErrorCode =
  | 'malformed-claims'
  | 'invalid-issuer'
  | 'invalid-audience'
  | 'expired'
  | 'issued-in-future'
  | 'missing-email'
  | 'unverified-email'
  | 'wrong-email-domain'
  | 'missing-hosted-domain'
  | 'wrong-hosted-domain'
  | 'nonce-mismatch';

export type IdentityClaimValidation =
  | { valid: true; claims: GoogleIdentityClaims; normalizedEmail: string }
  | { valid: false; code: IdentityClaimErrorCode; message: string };

export function hasAllowedEmailDomain(email: string, allowedDomain = SCHOOL_EMAIL_DOMAIN): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedDomain = allowedDomain.trim().toLowerCase();
  const parts = normalizedEmail.split('@');
  return parts.length === 2 && Boolean(parts[0]) && parts[1] === normalizedDomain;
}

export type ValidateIdentityClaimOptions = {
  nowSeconds?: number;
  expectedAudience?: string;
  allowedDomain?: string;
  expectedNonce?: string;
  clockSkewSeconds?: number;
  requireHostedDomain?: boolean;
};

/**
 * Validates authorization-relevant Google claim values. Call this only after a
 * trusted OIDC library has verified the token signature against Google's JWKS.
 */
export function validateOceanPrepIdentityClaims(
  input: unknown,
  options: ValidateIdentityClaimOptions = {},
): IdentityClaimValidation {
  const parsed = GoogleIdentityClaimsSchema.safeParse(input);
  if (!parsed.success) {
    return { valid: false, code: 'malformed-claims', message: 'Identity claims are malformed.' };
  }
  const claims = parsed.data;
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const audience = options.expectedAudience ?? GOOGLE_OAUTH_CLIENT_ID;
  const domain = (options.allowedDomain ?? SCHOOL_EMAIL_DOMAIN).trim().toLowerCase();
  const skew = options.clockSkewSeconds ?? 60;

  if (!(GOOGLE_ISSUERS as readonly string[]).includes(claims.iss)) {
    return { valid: false, code: 'invalid-issuer', message: 'Identity token issuer is invalid.' };
  }
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(audience) || (audiences.length > 1 && claims.azp !== audience)) {
    return {
      valid: false,
      code: 'invalid-audience',
      message: 'Identity token audience is invalid.',
    };
  }
  if (claims.exp <= now - skew) {
    return { valid: false, code: 'expired', message: 'Identity token has expired.' };
  }
  if (claims.iat !== undefined && claims.iat > now + skew) {
    return {
      valid: false,
      code: 'issued-in-future',
      message: 'Identity token issue time is invalid.',
    };
  }
  if (!claims.email || claims.email.trim().length === 0) {
    return { valid: false, code: 'missing-email', message: 'Verified email is missing.' };
  }
  if (claims.email_verified !== true) {
    return { valid: false, code: 'unverified-email', message: 'Google email is not verified.' };
  }
  if (!hasAllowedEmailDomain(claims.email, domain)) {
    return {
      valid: false,
      code: 'wrong-email-domain',
      message: `A verified @${domain} account is required.`,
    };
  }
  if ((options.requireHostedDomain ?? true) && !claims.hd) {
    return {
      valid: false,
      code: 'missing-hosted-domain',
      message: 'Google Workspace hosted-domain claim is missing.',
    };
  }
  if (claims.hd !== undefined && claims.hd.trim().toLowerCase() !== domain) {
    return {
      valid: false,
      code: 'wrong-hosted-domain',
      message: 'Google Workspace hosted-domain claim does not match Example Academy.',
    };
  }
  if (options.expectedNonce !== undefined && claims.nonce !== options.expectedNonce) {
    return { valid: false, code: 'nonce-mismatch', message: 'Identity nonce does not match.' };
  }
  return { valid: true, claims, normalizedEmail: claims.email.trim().toLowerCase() };
}

export function isAuthSessionValid(session: AuthSession | null, nowMs = Date.now()): boolean {
  return session !== null && session.expiresAt > nowMs;
}

export function canRevealSchedule(status: AuthStatus): boolean {
  return status === 'authenticated';
}

export type AdminAction =
  'read-published-schedule' | 'edit-draft' | 'publish-schedule' | 'manage-roles';

export function isRoleAuthorized(role: BellframeRole, action: AdminAction): boolean {
  if (action === 'read-published-schedule') return true;
  return role === 'admin';
}
