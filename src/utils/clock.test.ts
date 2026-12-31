import { beforeEach, expect, it, vi } from 'vitest';
import { reopenClock, startedAt } from './clock';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
beforeEach(() => { mem.clear(); reopenClock(); });

it('süre uygulama kapanıp açılınca da işler', () => {
  expect(startedAt('soru', 1000)).toBe(1000);
  expect(startedAt('soru', 9000)).toBe(1000);
  reopenClock();
  expect(startedAt('soru', 50_000)).toBe(1000);
  expect(startedAt('yeni', 50_000)).toBe(50_000);
});
it('saat geri alınırsa ya da kayıt bozuksa oyun bozulmaz, süre baştan başlar', () => {
  startedAt('soru', 90_000);
  expect(startedAt('soru', 5000)).toBe(5000);
  for (const bad of ['{', '5', '[null,[1,2],["x","y"]]']) { mem.set('bilge-sancak-sure', bad); reopenClock(); expect(startedAt('x', 7)).toBe(7); }
});
it('eski kayıtlar birikmez', () => {
  for (let i = 0; i < 50; i++) startedAt(`s${i}`, i);
  expect(JSON.parse(mem.get('bilge-sancak-sure')!)).toHaveLength(6);
});
