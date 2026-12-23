import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

function buildId(): string {
  let sha = 'nogit';
  try {
    sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || sha;
  } catch { /* not a git checkout */ }
  return `${sha} ${new Date().toISOString().slice(0, 16).replace('T', ' ')}Z`;
}

// Tests: `full` covers screens of features that are off in the core (their code is still here); `core` is the game as players get it.
const full = fileURLToPath(new URL('../../packages/content/src/full.ts', import.meta.url));
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  define: { __BUILD_ID__: JSON.stringify(buildId()) },
  build: { target: 'es2022', assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 4000 },
  test: {
    environment: 'jsdom', testTimeout: 60_000,
    projects: [
      { extends: true, resolve: { alias: [{ find: /^@hustle\/content$/, replacement: full }] }, test: { name: 'full', include: ['test/*.test.{ts,tsx}'] } },
      { extends: true, test: { name: 'core', include: ['test/core/*.test.{ts,tsx}'] } },
    ],
  },
});
