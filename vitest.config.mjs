import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test files are CommonJS like the rest of the app, and vitest cannot be
    // require()d, so describe/it/expect are provided as globals.
    globals: true,
    include: ['tests/**/*.test.js'],
  },
});
