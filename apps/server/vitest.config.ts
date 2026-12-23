import { fileURLToPath } from 'node:url';
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Rooms play the core game, as players get it. Deals only exist in the full game, so that file runs against it (`vitest run --mode full`).
const full = fileURLToPath(new URL('../../packages/content/src/full.ts', import.meta.url));
export default defineConfig(({ mode }) => ({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.test.toml' } })],
  ...(mode === 'full' ? { resolve: { alias: [{ find: /^@hustle\/content$/, replacement: full }] } } : {}),
  test: { include: mode === 'full' ? ['test/social.test.ts'] : ['test/game.test.ts', 'test/smoke.test.ts'], testTimeout: 120_000 },
}));
