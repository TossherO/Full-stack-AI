import { defineConfig } from 'vitest/config';
import learnerConfig from './vitest.config.ts';

export default defineConfig({
  ...learnerConfig,
  test: {
    ...learnerConfig.test,
    include: ['tests/infrastructure/**/*.test.{ts,tsx}', 'tests/reference/**/*.test.{ts,tsx}'],
  },
});
