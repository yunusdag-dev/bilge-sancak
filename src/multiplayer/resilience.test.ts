/** Yavaş ya da cevapsız sunucu, yarıda vazgeçen oyuncu, hata ekranından dönüş. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Backend } from '../services/types';
import type { Channel } from '../services/local';

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  vi.stubGlobal('document', { hidden: false });
  return { mem, users: 0, hub: new Map<string, Set<Channel>>() };
});
const lag = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });
const client = async () => {
  vi.resetModules();
  const { localBackend } = await import('../services/local');
  const b: Backend = localBackend(`kisi${h.users++}`, undefined, (name) => {
    const all = h.hub.get(name) ?? h.hub.set(name, new Set()).get(name)!;
    const me: Channel = { onmessage: null, postMessage: (m) => { for (const c of [...all]) if (c !== me) queueMicrotask(() => c.onmessage?.({ data: structuredClone(m) })); }, close: () => void all.delete(me) };
    all.add(me);
    return me;
  });
  vi.doMock('../services', () => ({ backend: () => b }));
  const { useNet, savedMatch } = await import('./net');
  return { b, net: useNet, savedMatch };
};
/** Bir sunucu çağrısını yavaşlatır; iş sunucuda biter, cevap sonra gelir. */
const slow = <K extends 'quick' | 'get' | 'join' | 'create'>(b: Backend, k: K, ms: () => number) => {
  const real = b.rooms[k] as (...a: unknown[]) => Promise<unknown>;
  (b.rooms as unknown as Record<string, unknown>)[k] = async (...a: unknown[]) => { const r = await real(...a); await lag(ms()); return r; };
};
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const me = (name: string) => ({ name, banner: 'ottoman' });

beforeEach(() => { h.mem.clear(); h.hub.clear(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.stubGlobal('document', { hidden: false }); vi.stubGlobal('localStorage', { getItem: (k: string) => h.mem.get(k) ?? null, setItem: (k: string, v: string) => void h.mem.set(k, v), removeItem: (k: string) => void h.mem.delete(k) }); });

it('oda aranırken geri çıkan oyuncu sonradan odaya düşmez, sunucuda da koltuğu kalmaz', async () => {
  const [a, b] = [await client(), await client()];
  slow(a.b, 'quick', () => 5000);
  const leave = vi.spyOn(a.b.rooms, 'leave');
  void a.net.getState().quick(me('Ali'));
  await wait(1000);
  expect(a.net.getState().busy).toBe(true);
  a.net.getState().suspend();
  expect(a.net.getState().busy).toBe(false);
  await wait(10_000);
  expect(a.net.getState()).toMatchObject({ room: null, busy: false, error: null });
  expect(leave).toHaveBeenCalledTimes(1);
  await b.net.getState().quick(me('Can'));
  expect(b.net.getState().room!.players).toHaveLength(1); // terk edilmiş odaya denk gelmedi
  b.net.getState().leave();
});

it('vazgeçip hemen yeniden arayan oyuncu yeni odasında kalır; eski denemenin toplanması onu düşürmez', async () => {
  const a = await client();
  slow(a.b, 'quick', () => 3000);
  void a.net.getState().quick(me('Ali'));
  await wait(500);
  a.net.getState().suspend();
  void a.net.getState().quick(me('Ali'));
  await wait(12_000);
  const { room, busy } = a.net.getState();
  expect(busy).toBe(false);
  expect(room).not.toBeNull();
  expect((await a.b.rooms.get(room!.id))!.players.filter((p) => p.me)).toHaveLength(1);
  a.net.getState().leave();
});

it('yavaş gelen eski oda bilgisi yenisinin üstüne yazılmaz', async () => {
  const [a, b] = [await client(), await client()];
  await a.net.getState().create(me('Ali'), false);
  let delays = [6000];
  slow(a.b, 'get', () => delays.shift() ?? 0);
  await wait(5000); // yoklama: tek kişilik oda okundu, cevabı 6 saniye yolda
  await b.net.getState().join(me('Can'), a.net.getState().room!.code);
  await wait(1000);
  expect(a.net.getState().room!.players).toHaveLength(2);
  delays = [];
  for (let i = 0; i < 12; i++) { await wait(500); expect(a.net.getState().room!.players).toHaveLength(2); }
  a.net.getState().leave(); b.net.getState().leave();
});

it('maça dönüş beklenirken menüye geçen oyuncunun kaydı silinmez', async () => {
  const [a, b] = [await client(), await client()];
  await a.net.getState().quick(me('Ali'));
  await b.net.getState().quick(me('Can'));
  await wait(25_000);
  expect(a.net.getState().match).not.toBeNull();
  a.net.getState().suspend();
  const saved = a.savedMatch();
  slow(a.b, 'join', () => 4000);
  void a.net.getState().resume();
  await wait(500);
  a.net.getState().suspend();
  await wait(10_000);
  expect(a.net.getState()).toMatchObject({ room: null, match: null, busy: false });
  expect(a.savedMatch()?.roomId ?? saved?.roomId).toBe(saved!.roomId);
  void a.net.getState().resume();
  await wait(10_000);
  expect(a.net.getState().match).not.toBeNull();
  a.net.getState().leave(); b.net.getState().leave();
});

it('cevap vermeyen sunucu süre dolunca "ulaşılamadı" olur, istek iptal edilir', async () => {
  const { within, REQUEST_MS, TASK_MS } = await import('../services/within');
  const { RoomError } = await import('../services/types');
  const result = within(new Promise<number>(() => {})).catch((e: unknown) => e);
  await wait(TASK_MS + 1);
  expect(await result).toBeInstanceOf(RoomError);
  expect(await result).toMatchObject({ reason: 'offline' });
  await expect(within(Promise.resolve(7))).resolves.toBe(7);
  expect(vi.getTimerCount()).toBe(0);

  let signal: AbortSignal | undefined;
  vi.stubGlobal('fetch', (_: unknown, init: RequestInit) => new Promise((_ok, no) => { signal = init.signal!; signal.addEventListener('abort', () => no(new Error('iptal'))); }));
  const { timedFetch } = await import('../services/supabase/client');
  const call = timedFetch('https://ornek.test').catch((e: unknown) => e);
  await wait(REQUEST_MS + 1);
  expect(signal!.aborted).toBe(true);
  expect(await call).toBeInstanceOf(Error);
  expect(vi.getTimerCount()).toBe(0);
});

it('arkadaş maçında çöken ekrandan dönüş: maç kayıtlı kalır, bota karşı sefer silinmez', async () => {
  const [a, b] = [await client(), await client()];
  const { useGame } = await import('../store/useGame');
  const { ErrorBoundary } = await import('../components/ErrorBoundary'); // b oyuncusunun modülleri
  useGame.getState().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'easy', length: 'short' });
  const campaign = useGame.getState().game;
  await a.net.getState().quick(me('Ali'));
  await b.net.getState().quick(me('Can'));
  await wait(25_000);
  const screen = new ErrorBoundary({ children: null });
  screen.setState = () => {};
  screen.recover(false);
  expect(b.net.getState()).toMatchObject({ room: null, match: null });
  expect(b.savedMatch()).not.toBeNull();
  void b.net.getState().resume();
  await wait(5000);
  expect(b.net.getState().match).not.toBeNull();
  screen.recover(true);
  expect(b.net.getState().match).toBeNull();
  expect(b.savedMatch()).toBeNull();
  expect(useGame.getState().game).toEqual(campaign);
  screen.recover(true); // çevrimiçi değilken: bozuk sefer silinir
  expect(useGame.getState().game).toBeNull();
  a.net.getState().leave();
});

it('hata kaydı kısa kalır, yinelenen hatayı tek satırda sayar, site adresi taşımaz', async () => {
  vi.stubGlobal('navigator', { userAgent: 'telefon' });
  const { noteError, errorReport } = await import('../utils/errors');
  const e = new Error('bozuk');
  e.stack = 'Error: bozuk\n    at f (https://localhost/assets/a.js:1:2)';
  for (let i = 0; i < 3; i++) noteError(e);
  for (let i = 0; i < 20; i++) noteError(`tek ${i}`);
  noteError(e);
  const text = errorReport();
  expect(text.split('\n[')).toHaveLength(11);
  expect(text).toContain('assets/a.js:1:2');
  expect(text).not.toContain('localhost');
});
