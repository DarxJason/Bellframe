import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

import { isPublicSupabaseKey, PRODUCTION_SUPABASE_URL } from './src/data/repository';

export default defineConfig(({ mode, command }) => {
  const demo = mode === 'demo' && command === 'serve';
  if (mode === 'demo' && !demo) throw new Error('Demo mode is development-only.');
  const envDir = fileURLToPath(new URL('../..', import.meta.url));
  const env: Record<string, string> = demo ? {} : loadEnv(mode, envDir, 'VITE_');
  if (mode === 'production') {
    if (env.VITE_SUPABASE_URL !== PRODUCTION_SUPABASE_URL) {
      throw new Error(`VITE_SUPABASE_URL must be ${PRODUCTION_SUPABASE_URL} for production.`);
    }
    if (!isPublicSupabaseKey(env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
      throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a public Supabase credential.');
    }
  }

  return {
    // A local demo must ignore any operator settings, including inherited VITE_* values.
    envDir: demo ? false : envDir,
    envPrefix: demo ? [] : 'VITE_',
    define: demo ? { 'import.meta.env.VITE_ADMIN_DEMO_MODE': JSON.stringify('true') } : {},
    plugins: [react()],
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    build: {
      outDir: '../../dist/admin',
      emptyOutDir: true,
      sourcemap: false,
    },
    test: {
      environment: 'node',
      coverage: {
        reporter: ['text', 'html'],
      },
    },
  };
});
