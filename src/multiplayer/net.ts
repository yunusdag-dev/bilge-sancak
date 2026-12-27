/**
 * Arkadaş maçının canlı tarafı: oda, bağlantı, kopunca geri dönme. Tek oyunculu kayıttan
 * tamamen ayrıdır; bota karşı maç bu dosyaya hiç uğramaz.
 */
import { create } from 'zustand';
import type { DuelState, FxEvent, GameLength, Lang, PendingWatch, Tactic } from '../types';
import { backend } from '../services';
import { RoomError, type Packet, type RoomFailure, type RoomLink, type RoomView, type Profile } from '../services/types';
import { bankVersion } from '../data/questions';
import { BANNERS } from '../data/banners';
import { useGame } from '../store/useGame';
import { applyMove, createMatch, digest, PROTO, replay, stepBot, type Entry, type Match, type MatchConfig, type Move, type Step } from './match';

const SAVED = 'bilge-sancak-oda';
const PING_MS = 15_000;
const AWAY_MS = 60_000;
const IDLE_MS = 5 * 60_000;
const TOUCH_MS = 2 * 60_000;

export interface Saved { code: string; roomId: string; seat: number; cfg: MatchConfig; log: Entry[]; proto?: number }
export const savedMatch = (): Saved | null => {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Saved | null;
    return s?.proto === PROTO ? s : null; // eski kurallarla oynanan maç yeniden kurulamaz
  } catch { return null; }
};
const forget = () => localStorage.removeItem(SAVED);

export type NetError = RoomFailure | 'closed' | 'idle' | null;

interface NetStore {
  room: RoomView | null;
  seat: number;
  match: Match | null;
  shown: DuelState | null; // biten düellonun sonucu, oyuncu "Devam" diyene dek
  myChoice: number | null; // işaretlediğim şık; yalnızca bu telefonda durur
  watch: PendingWatch | null; // başkasının sorusu ekranda oynuyor
  fx: FxEvent | null;
  realmNotice: { playerId: string; realmId: string } | null;
  link: 'open' | 'lost';
  busy: boolean;
  error: NetError;
  create(profile: Profile, length: GameLength): Promise<void>;
  join(profile: Profile, code: string): Promise<void>;
  setBanner(profile: Profile): Promise<void>;
  start(length: GameLength, bots: number): Promise<void>;
  resume(): Promise<void>;
  leave(): void;
  suspend(): void; // ana menüye dön; maç kayıtlı kalır
  act(mv: Move): boolean;
  answer(choice: number | null, timeMs: number): void;
  endWatch(): void;
  stepBot(): void;
  closeDuel(tactic?: Tactic): void;
  clearFx(): void;
  clearRealmNotice(): void;
}

let conn: RoomLink | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let heard: Record<number, number> = {};
let sentAt = 0;
let movedAt = 0;
let touchedAt = 0;
let lastTick = 0;
let watchId = 1;
let generation = 0; // ayrıldıktan sonra geç gelen cevaplar yok sayılır

const lang = (): Lang => useGame.getState().lang;

export const useNet = create<NetStore>()((set, get) => {
  const send = (p: Packet) => { sentAt = Date.now(); conn?.send(p); };

  const persist = () => {
    const { room, seat, match } = get();
    if (!room || !match) return;
    if (match.game.phase === 'ended') return forget();
    localStorage.setItem(SAVED, JSON.stringify({ code: room.code, roomId: room.id, seat, cfg: match.cfg, log: match.log, proto: PROTO } satisfies Saved));
  };

  /** Maç durumunu ekrana yansıtır; sonuçlanan düello benimse gösterilir. */
  const publish = (match: Match, step: Step | null) => {
    const me = `p${get().seat}`;
    const finished = step?.finished?.sides?.[me] ? step.finished : null;
    // Katılmadığım savaş önce ekranda oynar; harita ve ses sonuç açıklanınca güncellenir
    const watch = step?.watch && step.before && !finished
      ? { ...step.watch, id: watchId++, before: step.before, fx: step.fx, realm: step.realm } : null;
    set({
      match: { ...match }, watch,
      ...(finished ? { shown: finished } : {}),
      ...(!watch && step?.fx ? { fx: step.fx } : {}),
      ...(!watch && step?.realm ? { realmNotice: step.realm } : {}),
    });
    persist();
    if (match.game.phase === 'ended') {
      const winner = Number(match.game.winnerId?.slice(1) ?? 0);
      const room = get().room;
      if (room && room.status !== 'done') {
        set({ room: { ...room, status: 'done' } });
        void backend().rooms.finish(room.id, winner).catch(() => {});
      }
    }
  };

  const count = (m: Match, seat: number) => m.log.reduce((n, e) => n + (e[0] === seat ? 1 : 0), 0);

  /** Karşı taraftan gelen tam liste: daha uzunsa benimsenir, kısaysa benimki yollanır. */
  const adopt = (from: number, log: Entry[]) => {
    const { match } = get();
    if (!match || !Array.isArray(log)) return;
    if (log.length < match.log.length) return send(['l', match.log]);
    const next = replay(match.cfg, log, lang());
    if (!next) return;
    // Eşit uzunlukta ayrışma olursa 0. koltuğun (ev sahibi) listesi esas alınır
    if (log.length === match.log.length && (from !== 0 || digest(next) === digest(match))) return;
    set({ shown: null });
    publish(next, null);
  };

  const receive = (from: number, p: Packet) => {
    heard[from] = Date.now();
    const { match, room } = get();
    if (p[0] === 'i') return;
    if (p[0] === 'u' || p[0] === 'g') {
      if (!match && room) void refresh(room.id);
      return;
    }
    if (p[0] === 'r') {
      if (match) send(['l', match.log]);
      return;
    }
    if (p[0] === 'l') return adopt(from, p[1]);
    if (!match) return;
    const [, n, ...mv] = p;
    const have = count(match, from);
    if (n < have) return; // yinelenen
    const step = n === have ? applyMove(match, from, mv as Move, lang()) : null;
    if (!step) return send(['r']); // bir şey kaçırılmış
    movedAt = Date.now();
    publish(match, step);
  };

  /** Lobide oda listesini tazeler; maç başladıysa kurar. */
  const refresh = async (roomId: string) => {
    const gen = generation;
    try {
      const room = await backend().rooms.get(roomId);
      if (gen !== generation) return;
      if (!room) return fail('closed');
      set({ room, seat: room.players.find((p) => p.me)!.seat });
      if (room.status === 'playing' && !get().match && room.seed) {
        const match = createMatch({
          seed: Number(room.seed), banners: room.players.map((p) => p.banner), bots: room.bots, length: room.length, qv: room.qv,
        });
        movedAt = Date.now();
        heard = Object.fromEntries(room.players.map((p) => [p.seat, Date.now()]));
        set({ match, shown: null, watch: null, fx: null, realmNotice: null });
        persist();
      }
    } catch { /* bir sonraki turda yeniden denenir */ }
  };

  const stop = () => {
    generation++;
    if (timer) clearInterval(timer);
    timer = null;
    conn?.close();
    conn = null;
  };

  const fail = (error: NetError) => {
    stop();
    forget();
    set({ room: null, match: null, shown: null, watch: null, busy: false, error });
  };

  /** 5 saniyede bir: yaşam sinyali, kopan oyuncu, boşta kalan oda. */
  const tick = () => {
    const now = Date.now();
    const slept = now - lastTick > 20_000; // uygulama arkaya alınmıştı; kimseyi haksız yere düşürme
    lastTick = now;
    const { room, match, seat, link } = get();
    if (!room || document.hidden) return;
    if (slept) {
      heard = Object.fromEntries(room.players.map((p) => [p.seat, now]));
      if (match) send(['r']);
      return;
    }
    if (now - sentAt > PING_MS) send(['i']);
    if (now - movedAt > IDLE_MS && match?.game.phase !== 'ended') return fail('idle');
    if (!match) return void refresh(room.id);
    if (match.game.phase === 'ended') return;
    if (now - touchedAt > TOUCH_MS) {
      touchedAt = now;
      void backend().rooms.touch(room.id).catch(() => {});
    }
    if (link !== 'open') return;
    // Sessiz koltuğun yerine bot: kararı yalnızca hâlâ bağlı en küçük koltuk verir
    const alive = match.cfg.banners.map((_, i) => i).filter((i) => i === seat || now - (heard[i] ?? 0) < AWAY_MS);
    if (alive[0] !== seat) return;
    const away = match.game.players.findIndex((p, i) => i < match.cfg.banners.length && !p.isBot && p.alive && !alive.includes(i));
    if (away < 0) return;
    const step = applyMove(match, away, ['t'], lang());
    if (step) {
      publish(match, step);
      send(['l', match.log]);
    }
  };

  const open = async (room: RoomView) => {
    stop();
    const gen = generation;
    const link = await backend().rooms.connect(room);
    if (gen !== generation) return link.close();
    conn = link;
    set({ room, seat: room.players.find((p) => p.me)!.seat, busy: false, error: null, link: 'lost' });
    heard = Object.fromEntries(room.players.map((p) => [p.seat, Date.now()]));
    movedAt = lastTick = touchedAt = Date.now();
    link.onPacket(receive);
    link.onStatus((s) => {
      set({ link: s });
      if (s !== 'open') return;
      send(['u']);
      if (get().match) send(['r']);
    });
    timer = setInterval(tick, 5000);
  };

  /** Oda kurma ve katılma ortak akışı. */
  const enter = async (profile: Profile, get_: () => Promise<RoomView>) => {
    if (get().busy) return;
    set({ busy: true, error: null, match: null, shown: null, watch: null });
    try {
      await backend().rooms.setProfile(profile);
      let room = await get_();
      // Seçtiğim sancak doluysa boştaki ilkini al; lobide herkes farklı görünsün
      const me = room.players.find((p) => p.me)!;
      if (room.status === 'lobby' && room.players.some((p) => !p.me && p.banner === me.banner)) {
        const banner = BANNERS.find((b) => !room.players.some((p) => p.banner === b.id))!.id;
        await backend().rooms.setProfile({ ...profile, banner });
        room = (await backend().rooms.get(room.id)) ?? room;
      }
      await open(room);
    } catch (e) {
      stop();
      set({ busy: false, room: null, error: e instanceof RoomError ? e.reason : 'offline' });
    }
  };

  return {
    room: null, seat: 0, match: null, shown: null, myChoice: null, watch: null, fx: null, realmNotice: null, link: 'lost', busy: false, error: null,

    create: (profile, length) => enter(profile, () => backend().rooms.create({ length, proto: PROTO, qv: bankVersion() })),
    join: (profile, code) => enter(profile, () => backend().rooms.join(code, { proto: PROTO, qv: bankVersion() })),
    async setBanner(profile) {
      const room = get().room;
      if (!room) return;
      try {
        await backend().rooms.setProfile(profile);
        send(['u']);
        await refresh(room.id);
      } catch { set({ error: 'offline' }); }
    },
    async start(length, bots) {
      const room = get().room;
      if (!room || get().busy) return;
      set({ busy: true });
      try {
        await backend().rooms.start(room.id, { length, bots });
        send(['g']);
        await refresh(room.id);
      } catch (e) { set({ error: e instanceof RoomError ? e.reason : 'offline' }); }
      set({ busy: false });
    },
    async resume() {
      const saved = savedMatch();
      if (!saved || get().busy) return;
      set({ busy: true, error: null });
      try {
        const room = await backend().rooms.join(saved.code, { proto: PROTO, qv: saved.cfg.qv });
        const match = replay(saved.cfg, saved.log, lang());
        if (room.id !== saved.roomId || !match) return fail('notFound');
        set({ match, shown: null, watch: null, fx: null, realmNotice: null });
        await open(room);
        // Yokken yerime bot geçtiyse geri al (karşıdaki liste gelince de yinelenir)
        setTimeout(() => {
          const m = get().match;
          if (m && m.game.players[saved.seat].isBot) get().act(['u']);
        }, 2000);
      } catch (e) {
        const reason = e instanceof RoomError ? e.reason : 'offline';
        if (reason === 'notFound') return fail('notFound');
        set({ busy: false, error: reason });
      }
    },
    leave() {
      const room = get().room;
      if (room) void backend().rooms.leave(room.id).catch(() => {});
      send(['u']);
      stop();
      forget();
      set({ room: null, match: null, shown: null, watch: null, fx: null, realmNotice: null, busy: false, error: null });
    },
    suspend() {
      stop();
      set({ room: null, match: null, shown: null, watch: null, fx: null, realmNotice: null, busy: false, error: null });
    },
    act(mv) {
      const { match, seat, link } = get();
      if (!match || link !== 'open') return false;
      const n = count(match, seat);
      const step = applyMove(match, seat, mv, lang());
      if (!step) return false;
      movedAt = Date.now();
      send(['m', n, ...mv]);
      publish(match, step);
      return true;
    },
    answer(choice, timeMs) {
      const q = get().match?.duel?.question;
      if (!q) return;
      const kept = get().myChoice;
      set({ myChoice: choice });
      if (!get().act(['q', choice === q.correctIndex ? 1 : 0, Math.round(timeMs)])) set({ myChoice: kept });
    },
    endWatch() {
      const { watch } = get();
      if (watch) set({ watch: null, ...(watch.fx ? { fx: watch.fx } : {}), ...(watch.realm ? { realmNotice: watch.realm } : {}) });
    },
    stepBot() {
      const { match } = get();
      if (!match || get().watch) return;
      const step = stepBot(match, lang());
      if (step) publish(match, step);
    },
    closeDuel(tactic = 'assault') {
      const { match, seat } = get();
      // Gediği ben açtıysam karar hamle olarak gider; bağlantı yoksa ekran açık kalır, tekrar denenir
      if (match?.pending?.attackerId === `p${seat}` && !get().act(['x', tactic])) return;
      set({ shown: null });
    },
    clearFx: () => set({ fx: null }),
    clearRealmNotice: () => set({ realmNotice: null }),
  };
});
