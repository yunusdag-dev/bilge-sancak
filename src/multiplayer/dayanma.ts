/**
 * Yalnızca testler: gerçek telefonların başına gelenleri taklit eden düzenek. Her telefon kendi modül kopyasıyla
 * ve ekranın gerçek temposuyla oynar; paket gecikir, kaybolur, bağlantı kopar, uygulama arkaya alınır ya da kapanır.
 */
import { AsyncLocalStorage, AsyncResource } from 'node:async_hooks';
import { vi } from 'vitest';
import type { Backend, Packet } from '../services/types';
import type { Match } from './match';
import { randomMove } from './testkit';

export interface Phone {
  name: string;
  hidden: boolean; // uygulama arkada: ekran ve sayaçlar durur
  cut: boolean; // internet yok
  mem: Map<string, string>;
  backlog: (() => void)[];
  net: typeof import('./net')['useNet'];
  mods: { match: typeof import('./match'); round: typeof import('../utils/round') };
  ui: { key: string; at: number; act: number };
  status: ((s: 'open' | 'lost') => void) | null;
  busyMs: number; // ekranda yapacak işi olmadan, bir insanı beklediği süre
  worst: number;
  waitKey?: string;
  worstOn: string;
}
interface Wire { phone: Phone; seat: number; room: string; hear: (seat: number, p: Packet) => void; shut: boolean }

export const cur = new AsyncLocalStorage<Phone>();
export const world = { loss: 0, lag: [30, 250] as [number, number], wires: [] as Wire[], users: 0, sent: 0 };
const shared = new Map<string, string>(); // sunucudaki odalar
const real = { set: globalThis.setTimeout, every: globalThis.setInterval };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Sahte saatin üstüne: her sayaç kurulduğu telefonun sayılır, o telefon arkadaysa bekler. */
export function install() {
  vi.useFakeTimers();
  real.set = globalThis.setTimeout; real.every = globalThis.setInterval;
  const own = (fn: () => void) => {
    const phone = cur.getStore();
    const run = AsyncResource.bind(fn);
    if (!phone) return run;
    return () => { if (phone.hidden) { if (!phone.backlog.includes(run)) phone.backlog.push(run); } else run(); };
  };
  vi.stubGlobal('setTimeout', (fn: () => void, ms?: number) => real.set(own(fn), ms));
  vi.stubGlobal('setInterval', (fn: () => void, ms?: number) => real.every(own(fn), ms));
  vi.stubGlobal('document', { get hidden() { return !!cur.getStore()?.hidden; }, addEventListener: () => {}, removeEventListener: () => {}, documentElement: {} });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (cur.getStore()?.mem ?? shared).get(k) ?? null,
    setItem: (k: string, v: string) => void (cur.getStore()?.mem ?? shared).set(k, v),
    removeItem: (k: string) => void (cur.getStore()?.mem ?? shared).delete(k),
  });
}
export const reset = () => { shared.clear(); world.wires = []; world.loss = 0; world.sent = 0; };

export async function phone(name: string): Promise<Phone> {
  const p = { name, hidden: false, cut: false, mem: new Map(), backlog: [], ui: { key: '', at: 0, act: 0 }, status: null, busyMs: 0, worst: 0, worstOn: '' } as unknown as Phone;
  await cur.run(p, async () => {
    vi.resetModules();
    const { localBackend } = await import('../services/local');
    const b: Backend = localBackend(`${name}${world.users++}`, { get: (k) => shared.get(k) ?? null, set: (k, v) => void shared.set(k, v) }, () => ({ postMessage() {}, onmessage: null, close() {} }));
    for (const k of Object.keys(b.rooms) as (keyof Backend['rooms'])[]) {
      if (k === 'connect') continue;
      const f = b.rooms[k] as (...a: unknown[]) => Promise<unknown>;
      (b.rooms as unknown as Record<string, unknown>)[k] = async (...a: unknown[]) => {
        await new Promise<void>((ok) => { setTimeout(ok, rand(60, 400)); });
        if (p.cut) throw new (await import('../services/types')).RoomError('offline');
        return f(...a);
      };
    }
    b.rooms.connect = async (room) => {
      const wire: Wire = { phone: p, seat: room.players.find((x) => x.me)!.seat, room: room.id, hear: () => {}, shut: false };
      world.wires.push(wire);
      return {
        send: (packet) => {
          if (p.cut || wire.shut) return;
          world.sent++;
          const data = JSON.stringify(packet);
          for (const w of world.wires) {
            if (w === wire || w.room !== wire.room || w.seat === wire.seat || Math.random() < world.loss) continue;
            real.set(() => { if (!w.shut && !w.phone.cut) deliver(w, wire.seat, data); }, rand(...world.lag));
          }
        },
        onPacket: (fn) => { wire.hear = fn; },
        onStatus: (fn) => { p.status = fn; setTimeout(() => { if (!wire.shut && !p.cut) fn('open'); }, rand(100, 900)); },
        close: () => { wire.shut = true; world.wires = world.wires.filter((w) => w !== wire); if (p.status) p.status = null; },
      };
    };
    vi.doMock('../services', () => ({ backend: () => b }));
    p.net = (await import('./net')).useNet;
    p.mods = { match: await import('./match'), round: await import('../utils/round') };
  });
  return p;
}
const deliver = (w: Wire, seat: number, data: string) => {
  const go = () => cur.run(w.phone, () => { if (!w.shut) w.hear(seat, JSON.parse(data)); });
  if (w.phone.hidden) w.phone.backlog.push(go); else go();
};
export const as = <T,>(p: Phone, fn: () => T): T => cur.run(p, fn);

/** Uygulamayı arkaya alır: gerçek telefonda olduğu gibi önce haber verilir, sonra her şey durur. */
export function hide(p: Phone) { as(p, () => (p.net.getState() as { away?(): void }).away?.()); p.hidden = true; }
/** Geri döner; soketi bu arada ölmüşse bekleyen paketler kaybolmuş, bağlantı yeniden kurulmuştur. */
export function show(p: Phone, dead: boolean) {
  p.hidden = false;
  const queue = p.backlog.splice(0);
  as(p, () => {
    if (dead) p.status?.('lost');
    for (const f of queue) f();
    (p.net.getState() as { back?(): void }).back?.();
    if (dead) setTimeout(() => { if (!p.cut) p.status?.('open'); }, rand(300, 2500));
  });
}
/** İnterneti keser; oyun bunu ancak birkaç saniye sonra anlar. */
export function cut(p: Phone) { p.cut = true; real.set(() => { if (p.cut) as(p, () => p.status?.('lost')); }, rand(500, 12_000)); }
export function mend(p: Phone) { p.cut = false; real.set(() => { if (!p.cut) as(p, () => { p.status?.('lost'); p.status?.('open'); }); }, rand(300, 3000)); }

/** Ekranın yaptığı işler, gerçek sürelerine yakın (ms). Oyuncu bazen dalgındır: süresinin dolmasını bekler. */
export function play(p: Phone, dt: number, idle = 0.05) {
  if (p.hidden) return;
  as(p, () => {
    const s = p.net.getState();
    const { match: m, seat, scenes } = s;
    if (!m) return;
    const now = Date.now();
    const { duelOf, canOrder } = p.mods.round;
    const { askedKey } = p.mods.match;
    const me = `p${seat}`;
    const once = (key: string, wait: number, fn: () => void) => {
      if (p.ui.key !== key) p.ui = { key, at: now, act: now + wait };
      else if (now >= p.ui.act) { fn(); p.ui.act = now + 1500; }
    };
    const waitsFor = (what: string | null) => {
      if (!what || s.link !== 'open' || m.game.phase === 'ended') { p.busyMs = 0; return; }
      const at = `${what}${p.mods.match.digest(m)}`;
      if (p.waitKey !== at) { p.waitKey = at; p.busyMs = 0; } // maç ilerledi: bekleyiş baştan sayılır
      p.busyMs += dt;
      if (p.busyMs > p.worst) { p.worst = p.busyMs; p.worstOn = what; }
    };
    const scene = scenes[0];
    if (scene) {
      waitsFor(null);
      const long = scene.kind === 'reveal' ? 3000 : scene.kind === 'result' ? rand(4000, 10_000) : scene.kind === 'watch' ? 4000 : 2500;
      return once(`s${scene.id}`, long, () => (scene.kind === 'result' ? s.closeDuel() : s.nextScene()));
    }
    if (m.game.phase === 'ended') return waitsFor(null);
    if (m.game.players[seat].isBot) { waitsFor(null); return once('bot', rand(1000, 6000), () => s.wake()); }
    const lazy = Math.random() < idle;
    if (m.game.phase === 'pickCapital') {
      if (m.game.currentPlayer !== seat) return waitsFor('başkent');
      waitsFor(null);
      return once('c', lazy ? 60_000 : rand(2000, 15_000), () => { if (lazy) s.timeUp(); else s.act(randomMove(m, seat)); });
    }
    const duel = duelOf(m, me);
    if (duel?.result) { waitsFor(null); return once(`x${m.game.round}${duel.regionId}${duel.stage}`, rand(1000, 9000), () => s.closeDuel()); }
    if (duel?.pick) {
      if (duel.pick.by !== me) return waitsFor('alan seçimi');
      waitsFor(null);
      return once(`f${m.game.round}-${m.game.volley!.n}`, rand(1000, 8000), () => { s.act(['f', '']); });
    }
    if (duel) {
      if (duel.sides![me].answer) return waitsFor('cevap');
      const key = askedKey(m)!;
      if (s.opened !== key) { s.arrive(); return waitsFor('soru açılışı'); }
      waitsFor(null);
      return once(`q${key}`, lazy ? 30_000 : rand(2500, 22_000), () => { const st = p.net.getState(); st.answer(now - p.ui.at >= 30_000 || Math.random() < 0.3 ? null : duel.question.correctIndex, Math.min(30_000, now - p.ui.at)); });
    }
    if (canOrder(m.game, me)) {
      waitsFor(null);
      const late = Object.keys(m.game.orders).length > 0;
      return once(`o${m.game.round}`, lazy ? 60_000 : rand(1500, 20_000), () => { if (now - p.ui.at >= 60_000 && late) s.timeUp(); else for (let i = 0; i < 9; i++) if (s.act(randomMove(m, seat))) break; });
    }
    waitsFor(m.game.battles ? 'başkasının sorusu' : 'emir');
  });
}
export const digestOf = (p: Phone, m: Match) => p.mods.match.digest(m);
