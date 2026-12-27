/**
 * Arkadaş maçının canlı tarafı: oda, bağlantı, kopunca geri dönme. Tek oyunculu kayıttan
 * tamamen ayrıdır; bota karşı maç bu dosyaya hiç uğramaz.
 */
import { create } from 'zustand';
import type { Exam, FxEvent, GameLength, Lang, Scene, Tactic } from '../types';
import { backend } from '../services';
import { RoomError, type Packet, type RoomFailure, type RoomLink, type MatchPoints, type RoomView, type Profile } from '../services/types';
import { OPEN_ROOM } from '../config/gameBalance';
import { bankVersion } from '../data/questions';
import { BANNERS } from '../data/banners';
import { useGame } from '../store/useGame';
import { duelOf, forViewer, nextScene } from '../utils/round';
import { applyMove, createMatch, digest, mergeLogs, PROTO, replay, type Entry, type Match, type MatchConfig, type Move } from './match';

const SAVED = 'bilge-sancak-oda';
const PING_MS = 15_000;
const GAP_MS = 1500; // eksik görünen hamle yolda olabilir; tam listeyi istemeden önce bu kadar beklenir
const AWAY_MS = 60_000;
const IDLE_MS = 5 * 60_000;
const LOBBY_IDLE_MS = 15 * 60_000; // davet gönderip arkadaşını beklerken oda kapanmasın
const TOUCH_MS = 90_000; // sunucu 3 dakika sessiz kalanı maçı bırakmış sayar
/** Sonuç bildirimi ve onay beklemesi (ms). Rakip maçı bıraktıysa sunucu en geç 3-4 dakikada karar verir. */
const CONFIRM_MS = [0, 1500, 3000, 6000, 12_000, 25_000, 45_000, 60_000, 60_000, 60_000];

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
  scenes: Scene[]; // hesaplanmış ama ekranda henüz oynamamış olaylar, sırayla
  aside: Scene[]; // ben kendi sorumdayken biten başka savaşlar; benimki bitince oynar
  myChoice: number | null; // işaretlediğim şık; yalnızca bu telefonda durur
  fx: FxEvent | null;
  realmNotice: { playerId: string; realmId: string } | null;
  link: 'open' | 'lost';
  busy: boolean;
  error: NetError;
  startsAt: number | null; // açık oda bu anda kendiliğinden başlar
  setup: { length: GameLength; bots: number; exam: Exam | null }; // ev sahibinin seçimi
  hostExam: Exam | null; // lobide misafire gösterilen: ev sahibinin seçtiği sınav (null: genel)
  earned: MatchPoints | 'wait' | null; // biten maçın puanı
  create(profile: Profile, open: boolean): Promise<void>;
  quick(profile: Profile): Promise<void>;
  join(profile: Profile, code: string): Promise<void>;
  setBanner(profile: Profile): Promise<void>;
  setExam(exam: Exam | null): void;
  start(): Promise<void>;
  resume(): Promise<void>;
  leave(): void;
  suspend(): void; // ana menüye dön; maç kayıtlı kalır
  act(mv: Move): boolean;
  answer(choice: number | null, timeMs: number): void;
  nextScene(): void;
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
let autoTimer: ReturnType<typeof setTimeout> | null = null;
let early: [seat: number, n: number, mv: Move][] = []; // erken gelen hamleler: önce başkasınınki gelmeli
let gapTimer: ReturnType<typeof setTimeout> | null = null;
let pledge: Exam | null = null; // ev sahibi: bu maça bildireceğim sınav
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

  /** Sonucu bildirir (bağlantı koptuysa yineler), sonra puanın onaylanmasını bekler. */
  const confirm = async (roomId: string, winner: number) => {
    let sent = false;
    for (const wait of CONFIRM_MS) {
      await new Promise((done) => setTimeout(done, wait));
      if (sent && get().room?.id !== roomId) return; // oyuncu ekrandan çıktı
      try {
        if (!sent) { await backend().rooms.finish(roomId, winner); sent = true; }
        const earned = await backend().rooms.points(roomId);
        if (get().room?.id !== roomId) return;
        if (earned) return set({ earned });
      } catch { /* bir sonraki turda yeniden */ }
    }
    if (get().room?.id === roomId) set({ earned: null });
  };

  /** Açık odada ikinci oyuncu gelince geri sayım başlar. Ev sahibi başlatmazsa sıradaki oyuncu devralır. */
  const schedule = (room: RoomView) => {
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = null;
    if (!room.open || room.status !== 'lobby' || room.players.length < 2) return set({ startsAt: null });
    const ago = (room.joinedAgo ?? 0) * 1000;
    const at = Date.now() + OPEN_ROOM.autoStart * 1000 - ago;
    const old = get().startsAt;
    set({ startsAt: old && Math.abs(old - at) < 2000 ? old : at });
    const line = room.players.filter((p) => !p.host).findIndex((p) => p.me); // ev sahibi: -1
    const wait = (line < 0 ? OPEN_ROOM.autoStart : OPEN_ROOM.takeover + line * 4) * 1000 - ago;
    // Süresi çoktan geçmişse (oda verisi gecikmeli geldi) bir an bekleyip dener
    autoTimer = setTimeout(() => void get().start(), Math.max(500, wait));
  };

  /** Maç durumunu ekrana yansıtır. scenes null: maç listeden yeniden kuruldu, ara olaylar oynatılmaz. */
  const publish = (match: Match, scenes: Scene[] | null) => {
    const me = `p${get().seat}`;
    let queue: Scene[] = [];
    let aside: Scene[] = [];
    if (scenes) {
      const fresh = forViewer(scenes, me, match.game);
      const mine = (x: Scene) => x.kind === 'result' || x.kind === 'open';
      ({ aside } = get());
      if (duelOf(match, me) && !fresh.some(mine)) {
        aside = [...aside, ...fresh]; // başka bir savaş bitti; benim sorumu bölmesin
        queue = get().scenes;
      } else {
        const at = fresh.map((x) => x.kind).lastIndexOf('result') + 1;
        const free = !duelOf(match, me); // kendi savaşım bitti: beklettiklerim şimdi oynar
        const rest = fresh.slice(at);
        const before = rest[0]?.before ?? match.game;
        queue = [...get().scenes, ...fresh.slice(0, at), ...(free ? aside.map((x) => ({ ...x, before })) : []), ...rest];
        if (free) aside = [];
      }
    }
    set({ match: { ...match }, scenes: queue, aside });
    persist();
    if (match.game.phase === 'ended') {
      const winner = Number(match.game.winnerId?.slice(1) ?? 0);
      const room = get().room;
      if (room && room.status !== 'done') {
        set({ room: { ...room, status: 'done' }, earned: 'wait' });
        void confirm(room.id, winner);
      }
    }
  };

  const hosting = () => !!get().room?.players.find((p) => p.me)?.host;
  /** Lobide misafirler ne oynayacağını önceden görsün. */
  const tellKind = () => { if (hosting() && !get().match) send(['k', get().setup.exam]); };
  /** Sınav seçimini maça hamle olarak yazar. Bağlantı o an yoksa açılınca ya da başkentimden hemen önce yinelenir. */
  const declare = () => {
    const { match, link } = get();
    if (pledge && link === 'open' && match?.game.phase === 'pickCapital' && !match.game.exam) get().act(['e', pledge]);
  };

  const count = (m: Match, seat: number) => m.log.reduce((n, e) => n + (e[0] === seat ? 1 : 0), 0);

  /** Karşı taraftan gelen tam liste benimkiyle birleştirilir; onda eksik varsa birleşik liste geri yollanır. */
  const adopt = (from: number, log: Entry[]) => {
    const { match, seat } = get();
    if (!match || !Array.isArray(log)) return;
    const next = mergeLogs(match, seat, from, log, lang());
    if (!next) return;
    if (next.log.length > match.log.length || digest(next) !== digest(match)) { movedAt = Date.now(); publish(next, null); }
    if (next.log.length > log.length || (from > seat && digest(replay(next.cfg, log, lang())!) !== digest(next))) send(['l', next.log]);
    drain();
    comeBack();
  };

  /** Ben buradayken yerime bot geçtiyse (kısa kopma, arkaya alınan uygulama) yerimi geri alırım. */
  const comeBack = () => {
    const { match, seat, link } = get();
    if (link === 'open' && match && match.game.phase !== 'ended' && match.game.players[seat].isBot) get().act(['u']);
  };

  /** Bekleyen hamlelerden artık uygulanabilenleri uygular. Kalan varsa bir şey kaçırılmış olabilir: tam liste istenir. */
  const drain = () => {
    for (let moved = true; moved;) {
      moved = false;
      for (const x of early) {
        const { match } = get();
        if (!match) return;
        const [from, n, mv] = x;
        const have = count(match, from);
        const step = n === have ? applyMove(match, from, mv, lang()) : null;
        if (!step && n >= have) continue;
        early = early.filter((y) => y !== x); // uygulandı ya da zaten vardı
        moved = true;
        if (step) { movedAt = Date.now(); publish(match, step); }
        break;
      }
    }
    if (!early.length || gapTimer) return;
    const gen = generation;
    gapTimer = setTimeout(() => {
      gapTimer = null;
      if (gen !== generation || !early.length) return;
      early = [];
      send(['r']);
    }, GAP_MS);
  };

  const receive = (from: number, p: Packet) => {
    heard[from] = Date.now();
    const { match, room } = get();
    if (p[0] === 'i') {
      // Yaşam sinyali maçın özetini de taşır: ayrışan ya da geride kalan telefon kendini düzeltir
      const [, n, sum] = p;
      if (match && n !== undefined && (n > match.log.length || (n === match.log.length && from < get().seat && sum !== digest(match)))) send(['r']);
      return;
    }
    if (p[0] === 'u' || p[0] === 'g') {
      if (!match && room) void refresh(room.id);
      if (p[0] === 'u') tellKind();
      return;
    }
    if (p[0] === 'k') {
      if (!match) set({ hostExam: p[1] });
      return;
    }
    if (p[0] === 'r') {
      if (match) send(['l', match.log]);
      return;
    }
    if (p[0] === 'l') return adopt(from, p[1]);
    if (!match) return;
    const [, n, ...mv] = p;
    early.push([from, n, mv as Move]);
    drain();
  };

  /** Lobide oda listesini tazeler; maç başladıysa kurar. */
  const refresh = async (roomId: string) => {
    const gen = generation;
    try {
      const room = await backend().rooms.get(roomId);
      if (gen !== generation) return;
      if (!room) return fail('closed');
      const seat = room.players.find((p) => p.me)!.seat;
      const became = !hosting() && !!room.players.find((p) => p.me)!.host; // ev sahibi çıktı, sıra bana geçti
      const moved = seat !== get().seat; // aradan biri çıktı, koltuklar kaydı: kendi kanalıma yeniden bağlanmalıyım
      set({ room, seat });
      schedule(room);
      if (became) tellKind();
      if (room.status === 'playing' && !get().match && room.seed) {
        const match = createMatch({
          seed: Number(room.seed), banners: room.players.map((p) => p.banner), bots: room.bots, length: room.length, qv: room.qv,
          host: Math.max(0, room.players.findIndex((p) => p.host)),
        });
        pledge = hosting() ? get().setup.exam : null;
        movedAt = Date.now();
        heard = Object.fromEntries(room.players.map((p) => [p.seat, Date.now()]));
        set({ match, scenes: [], aside: [], fx: null, realmNotice: null, earned: null });
        persist();
        if (moved) await reconnect(room);
        declare();
        send(['r']); // ev sahibinin ilk hamlesi ben maçı kurmadan gelmiş olabilir
      }
    } catch { /* bir sonraki turda yeniden denenir */ }
  };

  const stop = () => {
    generation++;
    if (timer) clearInterval(timer);
    if (autoTimer) clearTimeout(autoTimer);
    if (gapTimer) clearTimeout(gapTimer);
    timer = autoTimer = gapTimer = null;
    early = [];
    conn?.close();
    conn = null;
  };

  const fail = (error: NetError) => {
    stop();
    forget();
    set({ room: null, match: null, scenes: [], aside: [], busy: false, startsAt: null, error });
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
    if (now - sentAt > PING_MS) send(match ? ['i', match.log.length, digest(match)] : ['i']);
    if (now - movedAt > (match ? IDLE_MS : LOBBY_IDLE_MS) && match?.game.phase !== 'ended') return fail('idle');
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
    schedule(room);
    link.onPacket(receive);
    link.onStatus((s) => {
      set({ link: s });
      if (s !== 'open') return;
      send(['u']);
      if (get().match) send(['r']);
      declare();
      tellKind();
    });
    timer = setInterval(tick, 5000);
  };

  /** Koltuğum değişti: yeni kanala bağlan, internet yoksa oyuncu maçtan çıkana dek yinele. */
  const reconnect = async (room: RoomView) => {
    try { await open(room); } catch {
      const gen = generation;
      setTimeout(() => { if (gen === generation) void reconnect(room); }, 3000);
    }
  };

  /** Oda kurma ve katılma ortak akışı. */
  const enter = async (profile: Profile, get_: () => Promise<RoomView>) => {
    if (get().busy) return;
    set({ busy: true, error: null, match: null, scenes: [], aside: [], hostExam: null });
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
    room: null, seat: 0, match: null, scenes: [], aside: [], myChoice: null, fx: null, realmNotice: null, link: 'lost', busy: false, error: null,
    startsAt: null, setup: { length: 'normal', bots: 1, exam: null }, hostExam: null, earned: null,

    create: (profile, open) => enter(profile, () => {
      const length = open ? 'short' as const : get().setup.length; // tanımadığın biriyle ilk maç kısa olsun; ev sahibi değiştirebilir
      set({ setup: { ...get().setup, length } });
      return backend().rooms.create({ length, proto: PROTO, qv: bankVersion(), open });
    }),
    quick: (profile) => enter(profile, async () => {
      const room = await backend().rooms.quick({ proto: PROTO, qv: bankVersion() });
      set({ setup: { length: room.length, bots: room.bots, exam: null } }); // rastgele rakiple varsayılan: genel
      return room;
    }),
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
    setExam(exam) {
      set({ setup: { ...get().setup, exam } });
      tellKind();
    },
    async start() {
      const room = get().room;
      if (!room || room.status !== 'lobby' || get().match || get().busy) return;
      const host = room.players.find((p) => p.me)?.host;
      const { length, bots } = host ? get().setup : room;
      set({ busy: true });
      try {
        await backend().rooms.start(room.id, { length, bots: Math.min(bots, BANNERS.length - room.players.length) });
        send(['g']);
        await refresh(room.id);
      } catch (e) {
        // Başkası benden önce başlatmış olabilir: gerçek durumu sunucudan al
        if (host) set({ error: e instanceof RoomError ? e.reason : 'offline' });
        await refresh(room.id);
      }
      set({ busy: false });
    },
    async resume() {
      const saved = savedMatch();
      if (!saved || get().busy) return;
      pledge = null; // yarım kalan maçın türü hamle listesinde yazılı
      set({ busy: true, error: null });
      try {
        const room = await backend().rooms.join(saved.code, { proto: PROTO, qv: saved.cfg.qv });
        const match = replay(saved.cfg, saved.log, lang());
        if (room.id !== saved.roomId || !match) return fail('notFound');
        set({ match, scenes: [], aside: [], fx: null, realmNotice: null });
        await open(room);
        // Yokken yerime bot geçtiyse geri al (karşıdaki liste gelince de yinelenir)
        setTimeout(comeBack, 2000);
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
      set({ room: null, match: null, scenes: [], aside: [], fx: null, realmNotice: null, busy: false, startsAt: null, earned: null, error: null });
    },
    suspend() {
      stop();
      set({ room: null, match: null, scenes: [], aside: [], fx: null, realmNotice: null, busy: false, startsAt: null, earned: null, error: null });
    },
    act(mv) {
      if (mv[0] === 'c') declare();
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
      const { match, seat } = get();
      const q = match && duelOf(match, `p${seat}`)?.question;
      if (!q) return;
      const kept = get().myChoice;
      set({ myChoice: choice });
      if (!get().act(['q', choice === q.correctIndex ? 1 : 0, Math.round(timeMs)])) set({ myChoice: kept });
    },
    nextScene: () => set(nextScene(get())),
    closeDuel(tactic = 'assault') {
      const { match, seat } = get();
      // Gediği ben açtıysam karar hamle olarak gider; bağlantı yoksa ekran açık kalır, tekrar denenir
      if (match && duelOf(match, `p${seat}`)?.result && !get().act(['x', tactic])) return;
      if (get().scenes[0]?.kind === 'result') set(nextScene(get()));
    },
    clearFx: () => set({ fx: null }),
    clearRealmNotice: () => set({ realmNotice: null }),
  };
});
