import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
// Written for the full game (features that are off in the core), so `@hustle/content` is the full game here.
// Core tests ask for `coreContent` by name.
const full = fileURLToPath(new URL('../../packages/content/src/full.ts', import.meta.url));
export default defineConfig({ resolve: { alias: [{ find: /^@hustle\/content$/, replacement: full }] }, test: { include: ['test/**/*.test.ts'] } });
