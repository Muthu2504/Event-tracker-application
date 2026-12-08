import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // `server-only` throws outside a React Server build; tests run server code directly.
      'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)),
    },
  },
  test: { include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'], hookTimeout: 60_000, testTimeout: 30_000 }, // the in-process Postgres is slow to start
});
