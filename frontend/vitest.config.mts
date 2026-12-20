import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    reporters: ['default', ['html', { outputDir: '../.cache/test-reports/frontend' }]],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts'],
      reportsDirectory: '../.cache/coverage/frontend',
      reporter: ['text', 'html', 'cobertura', 'json-summary'],
      reportOnFailure: true,
      thresholds: { branches: 65 },
    },
  },
});
