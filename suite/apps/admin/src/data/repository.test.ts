import { describe, expect, it } from 'vitest';
import { canManageAdmin, hasExactEmailDomain, resolveRepositoryMode } from './repository';

describe('admin access guards', () => {
  it('never falls back to demo mode in a misconfigured production build', () => {
    expect(resolveRepositoryMode({ isProduction: true })).toBe('misconfigured');
    expect(resolveRepositoryMode({ isProduction: false })).toBe('demo');
  });

  it('uses Supabase only when both public values are configured', () => {
    expect(
      resolveRepositoryMode({
        isProduction: true,
        supabaseUrl: 'https://api.example.org',
        supabasePublishableKey: 'sb_publishable_test',
      }),
    ).toBe('supabase');
    expect(
      resolveRepositoryMode({ isProduction: false, supabaseUrl: 'https://example.supabase.co' }),
    ).toBe('demo');
    expect(
      resolveRepositoryMode({
        isProduction: false,
        supabaseUrl: 'https://<SUPABASE_PROJECT_REF>.supabase.co',
        supabasePublishableKey: '<SUPABASE_PUBLISHABLE_KEY>',
      }),
    ).toBe('demo');
  });

  it('rejects unapproved production origins and privileged client keys', () => {
    expect(
      resolveRepositoryMode({
        isProduction: true,
        supabaseUrl: 'https://attacker.invalid',
        supabasePublishableKey: 'sb_publishable_test',
      }),
    ).toBe('misconfigured');
    expect(
      resolveRepositoryMode({
        isProduction: true,
        supabaseUrl: 'http://api.example.org',
        supabasePublishableKey: 'sb_publishable_test',
      }),
    ).toBe('misconfigured');
    expect(
      resolveRepositoryMode({
        isProduction: true,
        supabaseUrl: 'https://api.example.org',
        supabasePublishableKey: 'sb_secret_dummy_not_real',
      }),
    ).toBe('misconfigured');
  });

  it('requires an exact school email domain', () => {
    expect(hasExactEmailDomain(' ADMIN@SCHOOL.EXAMPLE ', 'school.example')).toBe(true);
    expect(hasExactEmailDomain('admin@school.example.example.com', 'school.example')).toBe(false);
    expect(hasExactEmailDomain('admin@exampleacademy-org.com', 'school.example')).toBe(false);
    expect(hasExactEmailDomain('admin@gmail.com', 'school.example')).toBe(false);
    expect(hasExactEmailDomain(undefined, 'school.example')).toBe(false);
  });

  it('accepts only live administrator roles', () => {
    expect(canManageAdmin('admin')).toBe(true);
    expect(canManageAdmin('super_admin')).toBe(false);
    expect(canManageAdmin('staff')).toBe(false);
    expect(canManageAdmin(null)).toBe(false);
  });
});
