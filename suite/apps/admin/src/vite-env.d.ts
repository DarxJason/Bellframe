/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_ENABLE_AUTH_MOCK?: string;
  readonly VITE_MOCK_USER_EMAIL?: string;
  readonly VITE_ADMIN_DEMO_MODE?: string;
  readonly VITE_SCHOOL_NAME?: string;
  readonly VITE_SCHOOL_TIMEZONE?: string;
  readonly VITE_SCHOOL_EMAIL_DOMAIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
