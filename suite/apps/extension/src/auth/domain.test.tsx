import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AuthGate } from '../popup/AuthGate';
import { hasExactDomain } from './domain';
import type { ExtensionSession } from './types';

const session: ExtensionSession = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: Date.now() + 60_000,
  tokenType: 'bearer',
  user: { email: 'student@school.example', emailVerified: true },
  lastAuthenticatedAt: Date.now(),
  isMock: false,
};

describe('exact school domain validation', () => {
  it.each([
    ['student@school.example', true],
    [' STAFF.MEMBER@SCHOOL.EXAMPLE ', true],
    ['student@gmail.com', false],
    ['student@school.example.example.com', false],
    ['student@exampleacademy-org.com', false],
    ['@school.example', false],
  ])('validates %s', (email, expected) => {
    expect(hasExactDomain(email, 'school.example')).toBe(expected);
  });
});

describe('AuthGate', () => {
  it('never renders protected schedule content while authentication is unresolved', () => {
    const { rerender } = render(
      <AuthGate status={{ state: 'checking' }} onSignIn={vi.fn()} onRetry={vi.fn()}>
        <p>Secret published schedule</p>
      </AuthGate>,
    );

    expect(screen.queryByText('Secret published schedule')).toBeNull();
    const checkingShell = screen.getByLabelText('Checking your Bellframe account');
    expect(checkingShell).toBeTruthy();
    expect(checkingShell.getAttribute('data-visual-style')).toBe('neo');
    expect(checkingShell.querySelector('.auth-card--checking')).toBeTruthy();
    expect(screen.getByText('Checking your account…', { exact: true })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Welcome to Bellframe' })).toBeNull();
    expect(checkingShell.querySelector('.auth-loader')).toBeTruthy();

    rerender(
      <AuthGate status={{ state: 'authenticated', session }} onSignIn={vi.fn()} onRetry={vi.fn()}>
        <p>Secret published schedule</p>
      </AuthGate>,
    );
    expect(screen.getByText('Secret published schedule')).toBeTruthy();
  });

  it('starts Google OAuth without rendering a client email field', () => {
    const onSignIn = vi.fn();
    render(
      <AuthGate status={{ state: 'signed-out' }} onSignIn={onSignIn} onRetry={vi.fn()}>
        <span />
      </AuthGate>,
    );
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(onSignIn).toHaveBeenCalledWith({ chooseAccount: true });
  });

  it('keeps the sign-in screen short with a privacy note and policy link', () => {
    const { container } = render(
      <AuthGate status={{ state: 'signed-out' }} onSignIn={vi.fn()} onRetry={vi.fn()}>
        <span />
      </AuthGate>,
    );

    expect(container.querySelector('details')).toBeNull();
    expect(container).toHaveTextContent('No Gmail or Drive access.');
    expect(within(container).getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      'https://admin.example.org/privacy.html',
    );
  });
});
