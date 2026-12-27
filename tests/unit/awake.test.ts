import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { keepAwake } from '../../server/src/awake.ts';

it('visits its own address until stopped, and survives an error', async () => {
  const seen: string[] = [];
  const server = createServer((req, res) => { seen.push(req.url!); if (seen.length === 1) req.socket.destroy(); else res.end('ok'); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const stop = keepAwake(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, 40);
  await expect.poll(() => seen.length).toBeGreaterThan(2);
  stop(); await new Promise((r) => setTimeout(r, 60));
  const count = seen.length; await new Promise((r) => setTimeout(r, 150));
  expect(seen.length).toBe(count); expect(new Set(seen)).toEqual(new Set(['/api/live']));
  server.close();
});
