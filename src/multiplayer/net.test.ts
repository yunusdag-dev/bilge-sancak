/** Oda akışı uçtan uca: her oyuncu kendi modül kopyasıyla, ortak bir sahte depoda oynar. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Channel } from '../services/local';

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  vi.stubGlobal('document', { hidden: false });
  return { mem, users: 0, hub: new Map<string, Set<{ onmessage: ((e: { data: unknown }) => void) | null }>>() };
});
const services = async () => {
  const { localBackend } = await import('../services/local');
  const channel = (name: string): Channel => {
    const all = h.hub.get(name) ?? h.hub.set(name, new Set()).get(name)!;
    const me: Channel = {
      onmessage: null,
      postMessage: (m) => { const data = structuredClone(m); for (const c of [...all]) if (c !== me) queueMicrotask(() => c.onmessage?.({ data })); },
      close: () => void all.delete(me),
    };
    all.add(me);
    return me;
  };
  const b = localBackend(`oyuncu${h.users++}`, undefined, channel);
  return { backend: () => b };
};

const client = async () => { vi.resetModules(); vi.doMock('../services', services); return (await import('./net')).useNet; };
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const me = (name: string) => ({ name, banner: 'ottoman' });

beforeEach(() => { h.mem.clear(); h.hub.clear(); vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

it('rastgele arama bekleyen odayı bulur, sancakları ayırır ve maç kendiliğinden başlar', async () => {
  const [a, b] = [await client(), await client()];
  await a.getState().quick(me('Ali'));
  expect(a.getState().room).toMatchObject({ open: true, length: 'short' });
  expect(a.getState().startsAt).toBeNull(); // tek başına geri sayım yok
  await b.getState().quick(me('Can'));
  await wait(100);
  expect(b.getState().room!.id).toBe(a.getState().room!.id);
  expect(new Set(a.getState().room!.players.map((p) => p.banner)).size).toBe(2);
  expect(a.getState().startsAt).not.toBeNull();
  await wait(21_000);
  expect(a.getState().match!.cfg).toEqual(b.getState().match!.cfg);
  a.getState().leave(); b.getState().leave();
});

it('davetli odaya rastgele arayan giremez, kodu bilen girer; geri sayım işlemez', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  await b.getState().quick(me('Can'));
  expect(b.getState().room!.id).not.toBe(a.getState().room!.id);
  await c.getState().join(me('Ece'), a.getState().room!.code);
  await wait(60_000);
  expect(a.getState().room!.players).toHaveLength(2);
  expect(a.getState().match).toBeNull();
  for (const x of [a, b, c]) x.getState().leave();
});

it('ortadaki oyuncu çıkınca koltuklar kayar ve hamleler yine herkese ulaşır', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  const code = a.getState().room!.code;
  await b.getState().join(me('Can'), code);
  await c.getState().join(me('Ece'), code);
  await wait(100);
  expect(c.getState().seat).toBe(2);
  b.getState().leave();
  await wait(100);
  a.setState({ setup: { length: 'short', bots: 0, exam: null } });
  await a.getState().start();
  await wait(3000);
  expect(c.getState().seat).toBe(1);
  expect(c.getState().link).toBe('open');
  const free = Object.keys(a.getState().match!.game.regions);
  const [first, second] = a.getState().match!.game.currentPlayer === 0 ? [a, c] : [c, a];
  expect(free.some((id) => first.getState().act(['c', id] as never))).toBe(true);
  await wait(100);
  expect(second.getState().match!.log).toEqual(first.getState().match!.log);
  a.getState().leave(); c.getState().leave();
});

it('ev sahibi çıkınca oda kapanmaz; açık odada maçı sıradaki oyuncu başlatır', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), true);
  await b.getState().quick(me('Can'));
  await c.getState().quick(me('Ece'));
  a.getState().leave();
  await wait(6000);
  expect(b.getState().room!.players.map((p) => [p.name, p.host])).toEqual([['Can', true], ['Ece', false]]);
  await wait(40_000);
  expect(b.getState().match).not.toBeNull();
  expect(c.getState().match!.cfg).toEqual(b.getState().match!.cfg);
  b.getState().leave(); c.getState().leave();
});

it('ev sahibi sınav seçince arkadaşı lobide görür ve maç iki telefonda da o sınavla açılır', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  a.getState().setExam('ayt'); // kimse yokken seçildi
  await b.getState().join(me('Can'), a.getState().room!.code);
  await wait(200);
  expect(b.getState().hostExam).toBe('ayt');
  a.getState().setExam('kpss');
  await wait(50);
  expect(b.getState().hostExam).toBe('kpss');
  await c.getState().join(me('Ece'), a.getState().room!.code); // sonradan gelen de görür
  await wait(200);
  expect(c.getState().hostExam).toBe('kpss');
  await a.getState().start();
  await wait(3000);
  for (const x of [a, b, c]) {
    expect(x.getState().match!.game.exam).toBe('kpss');
    expect(x.getState().match!.log).toEqual([[0, 'e', 'kpss']]);
  }
  for (const x of [a, b, c]) x.getState().leave();
});

it('seçim anında bağlantı yoksa ev sahibinin başkent hamlesiyle birlikte yine gider', async () => {
  const [a, b] = [await client(), await client()];
  await a.getState().create(me('Ali'), false);
  await b.getState().join(me('Can'), a.getState().room!.code);
  a.getState().setExam('tyt');
  await wait(100);
  a.setState({ link: 'lost' });
  await a.getState().start();
  await wait(100);
  expect(a.getState().match!.game.exam).toBeUndefined();
  a.setState({ link: 'open' });
  const free = Object.keys(a.getState().match!.game.regions);
  expect(free.some((id) => a.getState().act(['c', id] as never))).toBe(true);
  await wait(100);
  expect(b.getState().match!.game.exam).toBe('tyt');
  expect(b.getState().match!.log).toEqual(a.getState().match!.log);
  a.getState().leave(); b.getState().leave();
});

it('ev sahibi çıkınca yeni ev sahibinin seçimi geçer; genel seçilirse maç geneldir', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  const code = a.getState().room!.code;
  a.getState().setExam('ayt');
  await b.getState().join(me('Can'), code);
  await c.getState().join(me('Ece'), code);
  await wait(200);
  expect(c.getState().hostExam).toBe('ayt');
  a.getState().leave();
  await wait(6000);
  expect(c.getState().hostExam).toBeNull();
  await b.getState().start();
  await wait(3000);
  for (const x of [b, c]) expect(x.getState().match!.game.exam).toBeUndefined();
  b.getState().leave(); c.getState().leave();
});
