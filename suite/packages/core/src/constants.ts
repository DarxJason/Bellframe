export const SCHOOL_NAME = 'Example Academy';
export const SCHOOL_EMAIL_DOMAIN = 'school.example';
export const SCHOOL_TIMEZONE = 'America/New_York';
// Optional offset from the displayed minute.
export const SCHOOL_BELL_DELAY_MS = 0;
export const GOOGLE_OAUTH_CLIENT_ID =
  '000000000000-example.apps.googleusercontent.com';
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'] as const;

export const CURRENT_SCHEMA_VERSION = 1 as const;
export const CURRENT_USER_SETTINGS_SCHEMA_VERSION = 6 as const;
export const PERSONAL_PERIODS = ['1', '2', '3', '4', '5', '6', '7'] as const;
export const MAX_PERSONAL_PERIOD_NAME_LENGTH = 80;
export const DEFAULT_CACHE_STALE_AFTER_MS = 30 * 60 * 1000;
export const DEFAULT_CACHE_EXPIRED_AFTER_MS = 24 * 60 * 60 * 1000;
