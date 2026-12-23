import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
// `full`: the full game (features that are off in the core). `core`: the game as players get it.
const full = fileURLToPath(new URL('../content/src/full.ts', import.meta.url));
export default defineConfig({
  test: {
    testTimeout: 120_000,
    projects: [
      { extends: true, resolve: { alias: [{ find: /^@hustle\/content$/, replacement: full }] }, test: { name: 'full', include: ['test/*.test.ts'] } },
      { extends: true, test: { name: 'core', include: ['test/core/*.test.ts'] } },
    ],
  },
});
