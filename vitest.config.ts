import { defineConfig } from 'vitest/config';

// Restringe a coleta de testes à pasta tests/ deste projeto.
export default defineConfig({
  test: {
    root: '.',
    include: ['tests/**/*.test.ts'],
  },
});