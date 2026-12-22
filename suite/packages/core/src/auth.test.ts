import { describe, expect, it } from 'vitest';

import {
  canRevealSchedule,
  hasAllowedEmailDomain,
  isAuthSessionValid,
  isRoleAuthorized,
  validateOceanPrepIdentityClaims,
  type GoogleIdentityClaims,
} from './auth';
import { GOOGLE_OAUTH_CLIENT_ID } from './constants';
import type { AuthSession } from './contracts';

const now = 1_800_000_000;
const validClaims: GoogleIdentityClaims = {
  sub: 'google-subject-123',
  email: 'student@school.example',
  email_verified: true,
  iss: 'https://accounts.google.com',
  aud: GOOGLE_OAUTH_CLIENT_ID,
  exp: now + 3600,
  iat: now - 10,
  hd: 'school.example',
};

const validate = (overrides: Partial<GoogleIdentityClaims> = {}) =>
  validateOceanPrepIdentityClaims(
    { ...validClaims, ...overrides },
    { nowSeconds: now, clockSkewSeconds: 0 },
  );

describe('Example Academy identity validation', () => {
  it.each([
    'student@school.example',
    'teacher@SCHOOL.EXAMPLE',
    '  staff.member@school.example  ',
  ])('accepts exact verified school address %s', (email) => {
    expect(validate({ email, hd: ' SCHOOL.EXAMPLE ' }).valid).toBe(true);
    expect(hasAllowedEmailDomain(email)).toBe(true);
  });

  it.each([
    'student@gmail.com',
    'student@school.example.example.com',
    'student@exampleacademy-org.com',
    'student@otherschool.example',
    '@school.example',
    'one@two@school.example',
  ])('rejects non-exact address %s', (email) => {
    const result = validate({ email });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.code).toBe('wrong-email-domain');
  });

  it('rejects a missing email', () => {
    const claims = Object.fromEntries(
      Object.entries(validClaims).filter(([key]) => key !== 'email'),
    );
    const result = validateOceanPrepIdentityClaims(claims, { nowSeconds: now });
    expect(result).toMatchObject({ valid: false, code: 'missing-email' });
  });

  it('rejects an unverified email', () => {
    expect(validate({ email_verified: false })).toMatchObject({
      valid: false,
      code: 'unverified-email',
    });
  });

  it('rejects an expired token', () => {
    expect(validate({ exp: now })).toMatchObject({ valid: false, code: 'expired' });
  });

  it('rejects the wrong audience and issuer', () => {
    expect(validate({ aud: 'other-client' })).toMatchObject({
      valid: false,
      code: 'invalid-audience',
    });
    expect(validate({ iss: 'https://evil.example' })).toMatchObject({
      valid: false,
      code: 'invalid-issuer',
    });
  });

  it('requires azp for a multi-audience token', () => {
    expect(validate({ aud: [GOOGLE_OAUTH_CLIENT_ID, 'other'] })).toMatchObject({
      valid: false,
      code: 'invalid-audience',
    });
    expect(
      validate({ aud: [GOOGLE_OAUTH_CLIENT_ID, 'other'], azp: GOOGLE_OAUTH_CLIENT_ID }).valid,
    ).toBe(true);
  });

  it('requires and exactly validates the Workspace hosted-domain claim', () => {
    const claims = Object.fromEntries(Object.entries(validClaims).filter(([key]) => key !== 'hd'));
    expect(validateOceanPrepIdentityClaims(claims, { nowSeconds: now })).toMatchObject({
      valid: false,
      code: 'missing-hosted-domain',
    });
    expect(validate({ hd: 'school.example.example.com' })).toMatchObject({
      valid: false,
      code: 'wrong-hosted-domain',
    });
  });

  it('checks issue time and nonce when supplied', () => {
    expect(validate({ iat: now + 61 })).toMatchObject({
      valid: false,
      code: 'issued-in-future',
    });
    expect(
      validateOceanPrepIdentityClaims(validClaims, {
        nowSeconds: now,
        expectedNonce: 'expected',
      }),
    ).toMatchObject({ valid: false, code: 'nonce-mismatch' });
  });

  it('normalizes the accepted email', () => {
    const result = validate({ email: ' Student@SCHOOL.EXAMPLE ' });
    expect(result.valid && result.normalizedEmail).toBe('student@school.example');
  });
});

describe('session visibility and authorization', () => {
  const session: AuthSession = {
    schemaVersion: 1,
    account: {
      subject: 'sub',
      email: 'student@school.example',
      role: 'student',
      verifiedAt: 1000,
    },
    expiresAt: 2000,
    lastAuthenticatedAt: 1000,
  };

  it('treats a session as invalid at its exact expiry', () => {
    expect(isAuthSessionValid(session, 1999)).toBe(true);
    expect(isAuthSessionValid(session, 2000)).toBe(false);
    expect(isAuthSessionValid(null, 1000)).toBe(false);
  });

  it('hides schedules for every unresolved or failed authentication state', () => {
    expect(canRevealSchedule('checking')).toBe(false);
    expect(canRevealSchedule('signed-out')).toBe(false);
    expect(canRevealSchedule('forbidden')).toBe(false);
    expect(canRevealSchedule('authenticated')).toBe(true);
  });

  it('allows everyone to read published data but only admins to mutate', () => {
    expect(isRoleAuthorized('student', 'read-published-schedule')).toBe(true);
    expect(isRoleAuthorized('student', 'edit-draft')).toBe(false);
    expect(isRoleAuthorized('staff', 'publish-schedule')).toBe(false);
    expect(isRoleAuthorized('admin', 'edit-draft')).toBe(true);
    expect(isRoleAuthorized('admin', 'publish-schedule')).toBe(true);
    expect(isRoleAuthorized('admin', 'manage-roles')).toBe(true);
  });
});
