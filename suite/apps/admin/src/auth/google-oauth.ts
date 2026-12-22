import { PRODUCTION_SUPABASE_URL, type SupabaseSessionClient } from '../data/repository';

const API = `${PRODUCTION_SUPABASE_URL}/functions/v1/oauth-bridge/admin`;
const CALLBACK = 'https://admin.example.org/auth/google/callback';
const FLOW_KEY = 'bellframe.admin.google-flow.v1';

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null)
    throw new Error('Invalid Google sign-in response.');
  return value as Record<string, unknown>;
}

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Google sign-in could not be completed. Try again.');
  const payload: unknown = await response.json();
  return record(payload);
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function startAdminGoogleSignIn(): Promise<void> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(64)));
  const challenge = base64Url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
  );
  const result = await post('start', {
    redirectUri: CALLBACK,
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
    prompt: 'select_account',
  });
  if (typeof result.authorizationUrl !== 'string')
    throw new Error('Invalid Google authorization URL.');
  const authorization = new URL(result.authorizationUrl);
  if (
    authorization.origin !== 'https://accounts.google.com' ||
    authorization.searchParams.get('redirect_uri') !== 'https://www.example.org/auth/callback/' ||
    typeof result.state !== 'string' ||
    !/^bellframe_[A-Za-z0-9_-]{43}$/.test(result.state)
  ) {
    throw new Error('The Google sign-in response was invalid.');
  }
  // localStorage, not sessionStorage: Google may return in a new tab or window of this browser.
  localStorage.setItem(
    FLOW_KEY,
    JSON.stringify({ verifier, state: result.state, createdAt: Date.now() }),
  );
  window.location.assign(authorization.toString());
}

export async function finishAdminGoogleSignIn(client: SupabaseSessionClient): Promise<boolean> {
  if (window.location.pathname !== '/auth/google/callback') return false;
  const query = new URLSearchParams(window.location.search);
  const stored = localStorage.getItem(FLOW_KEY);
  localStorage.removeItem(FLOW_KEY);
  window.history.replaceState({}, document.title, '/');
  if (!stored) throw new Error('Start Google sign-in again from this browser.');
  const rawFlow: unknown = JSON.parse(stored);
  const flow = record(rawFlow);
  if (
    typeof flow.state !== 'string' ||
    typeof flow.verifier !== 'string' ||
    typeof flow.createdAt !== 'number' ||
    query.get('state') !== flow.state ||
    !flow.verifier ||
    Date.now() - flow.createdAt > 600_000 ||
    query.has('error') ||
    !query.get('code')
  )
    throw new Error('Google sign-in expired or was cancelled. Try again.');
  const result = await post('exchange', {
    code: query.get('code'),
    state: flow.state,
    codeVerifier: flow.verifier,
    redirectUri: CALLBACK,
  });
  const session = record(result.session);
  if (
    typeof session.access_token !== 'string' ||
    typeof session.refresh_token !== 'string' ||
    !session.access_token ||
    !session.refresh_token
  )
    throw new Error('Invalid Google session.');
  const { error } = await client.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  if (error) throw new Error('Google sign-in could not restore your session.');
  return true;
}
