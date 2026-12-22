import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

import { isPublicSupabaseKey, PRODUCTION_SUPABASE_URL } from './src/data/repository';

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('../..', import.meta.url));
  const env = loadEnv(mode, envDir, 'VITE_');
  if (mode === 'production') {
    if (env.VITE_SUPABASE_URL !== PRODUCTION_SUPABASE_URL) {
      throw new Error(`VITE_SUPABASE_URL must be ${PRODUCTION_SUPABASE_URL} for production.`);
    }
    if (!isPublicSupabaseKey(env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
      throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a public Supabase credential.');
    }
  }

  return {
    envDir,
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
