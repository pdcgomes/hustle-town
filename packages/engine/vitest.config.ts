import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
// Most of these tests cover the full game (features that are off in the core), so `@hustle/content` is the full game here.
// `test/core.test.ts` asks for the core by name.
const full = fileURLToPath(new URL('../content/src/full.ts', import.meta.url));
export default defineConfig({ resolve: { alias: [{ find: /^@hustle\/content$/, replacement: full }] }, test: { include: ['test/**/*.test.ts'] } });
