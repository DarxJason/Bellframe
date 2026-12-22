import { DemoAdminRepository } from './demoRepository';
import type { AdminRepository, RepositoryMode } from './repository';
import { resolveRepositoryMode } from './repository';
import { createSupabaseRepository } from './supabaseRepository';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const forceDevelopmentDemo =
  import.meta.env.DEV && import.meta.env.VITE_ADMIN_DEMO_MODE?.toLowerCase() === 'true';
export const repositoryMode: RepositoryMode = forceDevelopmentDemo
  ? 'demo'
  : resolveRepositoryMode({
      isProduction: import.meta.env.PROD,
      ...(supabaseUrl ? { supabaseUrl } : {}),
      ...(publishableKey ? { supabasePublishableKey: publishableKey } : {}),
    });

export const adminRepository: AdminRepository | null = forceDevelopmentDemo
  ? new DemoAdminRepository()
  : repositoryMode === 'supabase'
    ? createSupabaseRepository(supabaseUrl as string, publishableKey as string)
    : repositoryMode === 'demo'
      ? new DemoAdminRepository()
      : null;
