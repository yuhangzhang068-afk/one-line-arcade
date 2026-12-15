import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      include: ['src/core/**/*.ts'],
      exclude: ['src/core/ai/**'],
      thresholds: { 'src/core/**/*.ts': { statements: 75, branches: 70, functions: 75, lines: 75 } },
    },
  },
});
