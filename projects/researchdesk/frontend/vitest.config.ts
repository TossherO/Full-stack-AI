import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/learner/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    testTimeout: 5000,
  },
});
