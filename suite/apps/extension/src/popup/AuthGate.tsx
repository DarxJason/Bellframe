import { BellframeMark } from '@bellframe/ui';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { AUTH_MOCK_ENABLED } from '../config';
import type { AuthStatus } from '../auth/types';
import { SignInGlance, SignInShowcase } from './SignInShowcase';

const PRIVACY_POLICY_URL = 'https://admin.example.org/privacy.html';

export interface AuthGateProps {
  status: AuthStatus;
  onSignIn: (options?: { chooseAccount?: boolean }) => void;
  onRetry: () => void;
  theme?: string;
  visualStyle?: 'neo' | 'basic';
  reducedMotion?: boolean;
  /** Full-tab sign-in gets the split layout with an app preview. */
  fullscreen?: boolean;
  children: ReactNode;
}

export function AuthGate({
  status,
  onSignIn,
  onRetry,
  theme = 'light',
  visualStyle = 'neo',
  reducedMotion = false,
  fullscreen = false,
  children,
}: AuthGateProps) {
  if (status.state === 'authenticated') return children;

  if (status.state === 'checking') {
    return (
      <main
        className="bellframe-root auth-shell auth-shell--checking"
        data-theme={theme}
        data-visual-style={visualStyle}
        data-reduced-motion={reducedMotion ? 'true' : 'false'}
        aria-busy="true"
        aria-label="Checking your Bellframe account"
      >
        <div className="auth-card auth-card--checking">
          <BellframeMark className="auth-checking-mark" />
          <div className="auth-copy auth-copy--checking">
            <p>Checking your account…</p>
          </div>
          <span className="auth-loader" aria-hidden="true">
            <span />
          </span>
        </div>
      </main>
    );
  }

  const busy = status.state === 'signing-in';
  const message = status.state === 'signed-out' ? status.message : undefined;

  return (
    <main
      className={`bellframe-root signin${fullscreen ? ' signin--split' : ''}`}
      data-theme={fullscreen ? 'light' : theme}
      data-visual-style={visualStyle}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
    >
      <div className="signin__panel">
        <div className="signin__body">
          <BellframeMark className="signin__mark" />
          <h1>
            Your schedule, <span className="signin__highlight">right here.</span>
          </h1>
          <p className="signin__lede">
            {AUTH_MOCK_ENABLED
              ? 'Explore a fictional class schedule without a Google account.'
              : 'Sign in with your school Google account to see your classes and the countdown to your next bell.'}
          </p>
          <button
            className="signin__google"
            type="button"
            onClick={() => onSignIn({ chooseAccount: true })}
            disabled={busy}
            aria-busy={busy}
          >
            {!AUTH_MOCK_ENABLED && <GoogleMark />}
            <span>
              {AUTH_MOCK_ENABLED
                ? 'Open demo schedule'
                : busy
                  ? 'Opening Google…'
                  : 'Continue with Google'}
            </span>
            <ArrowRight className="signin__arrow" aria-hidden />
          </button>
          {message ? (
            <div className="signin__error">
              <p className="auth-error" role="alert">
                {message}
              </p>
              <button className="text-button" type="button" onClick={onRetry} disabled={busy}>
                Try again
              </button>
            </div>
          ) : null}
        </div>
        {AUTH_MOCK_ENABLED ? (
          <p className="signin__legal">Local demo · No sign-in required</p>
        ) : (
          <p className="signin__legal">
            Bellframe only sees your school email and name.
            <br className="signin__break" /> No Gmail or Drive access.{' '}
            <a href={PRIVACY_POLICY_URL} target="_blank" rel="noreferrer">
              Privacy policy
            </a>
          </p>
        )}
      </div>
      <SignInGlance />
      {fullscreen ? <SignInShowcase /> : null}
    </main>
  );
}

function GoogleMark() {
  return (
    <svg className="signin__google-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
