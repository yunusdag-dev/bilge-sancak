import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import type { MatchRights } from '../services/types';

const h = vi.hoisted(() => ({ ad: 'earned' as 'earned' | 'closed' | 'none', ads: 0, extras: 0, asks: 0, down: false }));
const now = (): MatchRights => ({ enabled: true, left: h.extras, extra: 3 - h.extras, resetsIn: 3600 });
vi.mock('../ads', () => ({ showRewarded: async () => { h.ads++; return h.ad; } }));
vi.mock('../services', () => ({ backend: () => ({ rooms: {
  rights: async () => { h.asks++; return now(); },
  extra: async () => { if (h.down) throw new Error('offline'); h.extras++; return now(); },
} }) }));
const { QUOTA } = await import('../config/gameBalance');
const { openExtra, readRights, useQuota } = await import('./quota');

beforeEach(() => {
  Object.assign(h, { ad: 'earned', ads: 0, extras: 0, asks: 0, down: false });
  useQuota.setState({ rights: null, owed: false, busy: false, failed: false });
  QUOTA.enabled = true;
});

it('oyunda kapalı gelir; kapalıyken sunucuya da reklama da gidilmez', async () => {
  expect(readFileSync('src/config/gameBalance.ts', 'utf8')).toMatch(/QUOTA = \{ enabled: false/);
  QUOTA.enabled = false;
  await readRights();
  await openExtra();
  expect([h.asks, h.ads, h.extras]).toEqual([0, 0, 0]);
});
it('izleyen bir maç açar; yarıda kapatan açamaz', async () => {
  await openExtra();
  expect(useQuota.getState().rights?.left).toBe(1);
  h.ad = 'closed';
  await openExtra();
  expect(h.extras).toBe(1);
});
it('reklam yüklenemezse maç yine açılır', async () => {
  h.ad = 'none';
  await openExtra();
  expect(h.extras).toBe(1);
});
it('reklamdan sonra bağlantı koparsa ikinci kez reklam istenmez', async () => {
  h.down = true;
  await openExtra();
  expect(useQuota.getState()).toMatchObject({ owed: true, failed: true, busy: false });
  h.down = false;
  await openExtra();
  expect([h.ads, h.extras]).toEqual([1, 1]);
  expect(useQuota.getState()).toMatchObject({ owed: false, failed: false });
});
