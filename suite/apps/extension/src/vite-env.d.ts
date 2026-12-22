/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_ENABLE_AUTH_MOCK?: string;
  readonly VITE_MOCK_USER_EMAIL?: string;
  readonly VITE_SCHOOL_EMAIL_DOMAIN?: string;
  readonly VITE_SCHOOL_NAME?: string;
  readonly VITE_SCHOOL_TIMEZONE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module 'virtual:bellframe-schedule.css';
declare module 'virtual:bellframe-widgets.css';
declare module 'virtual:bellframe-personalization.css';
declare module 'virtual:bellframe-settings.css';
