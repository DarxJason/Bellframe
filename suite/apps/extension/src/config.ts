export const SCHOOL_NAME = import.meta.env.VITE_SCHOOL_NAME?.trim() || 'Example Academy';
export const SCHOOL_DOMAIN =
  import.meta.env.VITE_SCHOOL_EMAIL_DOMAIN?.trim().toLowerCase() || 'school.example';
export const SCHOOL_TIMEZONE = import.meta.env.VITE_SCHOOL_TIMEZONE?.trim() || 'America/New_York';

export const PRODUCTION_API_BASE_URL = 'https://api.example.org/functions/v1';

function normalizeApiBaseUrl(value: string | undefined): string {
  if (!value || value.startsWith('<')) return PRODUCTION_API_BASE_URL;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return PRODUCTION_API_BASE_URL;
    const normalized = url.toString().replace(/\/$/, '');
    if (import.meta.env.PROD && normalized !== PRODUCTION_API_BASE_URL) {
      throw new Error('The production extension API origin is not approved.');
    }
    return normalized;
  } catch {
    return PRODUCTION_API_BASE_URL;
  }
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
export const AUTH_MOCK_ENABLED =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_AUTH_MOCK?.toLowerCase() === 'true';
export const MOCK_USER_EMAIL =
  import.meta.env.VITE_MOCK_USER_EMAIL?.trim() || `student@${SCHOOL_DOMAIN}`;

export const SCHEDULE_ENDPOINT = '/extension-schedule';
export const OAUTH_ENDPOINTS = {
  start: '/oauth-bridge/bellframe/start',
  exchange: '/oauth-bridge/exchange',
  refresh: '/oauth-bridge/refresh',
  signout: '/oauth-bridge/signout',
} as const;

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
