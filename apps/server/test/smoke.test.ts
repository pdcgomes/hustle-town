import { SELF } from 'cloudflare:test';
import { expect, it } from 'vitest';
it('creates a room and probes it', async () => {
  const r = await SELF.fetch('http://localhost/api/room', { method: 'POST', body: '{}' });
  expect(r.status).toBe(200);
  const { code } = (await r.json()) as { code: string };
  const s = await SELF.fetch(`http://localhost/api/room/${code}`);
  expect(s.status).toBe(200);
  expect((await SELF.fetch('http://localhost/api/room/ZZZZZ')).status).toBe(404);
});
