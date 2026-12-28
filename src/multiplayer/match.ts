/**
 * Arkadaş maçı: ağdan ve ekrandan bağımsız. İki telefon aynı ayarla (seed) kurar, aynı hamleleri
 * uygular ve birebir aynı haritaya ulaşır. Sunucu haritayı hiç görmez.
 */
import type { DuelJoker, Exam, Field, GameLength, GameState, JokerKind, Lang, Scene, Tactic } from '../types';
import { chooseBotCapital, settleRest } from '../utils/botAI';
import { canSettle, markReport, mkFx, newMatchState, setCapital } from '../utils/engine';
import { BANNERS } from '../data/banners';
import { REGIONS } from '../data/regions';
import { EXAMS, SUBJECT_CATEGORY } from '../data/questions/exam';
import { CATEGORIES } from '../data/questions';
import { JOKERS, ORDER_SECONDS, PICK_SECONDS, RESULT_SECONDS, TAKEOVER } from '../config/gameBalance';
import { hash32, withRng, type Rng } from '../utils/rng';
import { botTakesOver, buy, canOrder, decide, duelOf, giveAnswer, giveOrder, giveUp, pickField, run, useJoker, type Ctx, type Table } from '../utils/round';

/** Kurallar değişince artırılır; farklı sürümler aynı odaya giremez. */
export const PROTO = 13;

export interface MatchConfig {
  seed: number;
  banners: string[]; // insanların sancağı, koltuk sırasıyla
  bots: number;
  length: GameLength;
  qv: number; // ortak soru paketi sürümü
  host?: number; // soru türünü seçebilen koltuk
}

export type Move =
  | ['e', Exam] // ev sahibi: sınav modu. Yalnızca başkent seçilirken; hangi başkent hamlesinden önce geldiği sonucu değiştirmez.
  | ['c', string] // başkent
  | ['a', string, 0 | 1] // emir: saldır (1: mancınıkla)
  | ['b', string] // emir: kale
  | ['p'] // emir: pas
  | ['s', JokerKind] // joker satın al
  | ['x', Tactic] // gedik açıldıktan sonraki karar
  | ['f', Field | ''] // sıradaki sorunun alanı; boşsa süre doldu, alanı oyun belirler
  | ['j', DuelJoker] // düelloda joker
  | ['q', 0 | 1, number] // cevabım doğru mu, süre ms. Hangi şıkkı seçtiğim bilerek gönderilmez.
  | ['r'] // saldırırken geri çekil (soruyu pas geç)
  | ['t'] // koltuk bota geçti
  | ['u']; // oyuncu geri döndü
export type Entry = [seat: number, ...move: Move];

const oneOf = (xs: readonly unknown[]) => (x: unknown) => xs.includes(x);
const region = oneOf(REGIONS.map((r) => r.id));
const ARGS: Record<Move[0], ((x: unknown) => boolean)[]> = {
  e: [oneOf(EXAMS)], c: [region], a: [region, oneOf([0, 1])], b: [region], p: [], s: [oneOf(JOKERS)],
  f: [oneOf(['', ...CATEGORIES, ...Object.keys(SUBJECT_CATEGORY)])],
  x: [oneOf(['assault', 'elite', 'raid'])], j: [oneOf(['fifty', 'time', 'swap', 'double'])], q: [oneOf([0, 1]), Number.isFinite], r: [], t: [], u: [],
};
/** Ağdan gelen veri gerçekten bir hamle mi? Buradan geçmeyen hiçbir şey motora ulaşmaz. */
export function isMove(mv: unknown): mv is Move {
  if (!Array.isArray(mv) || !Object.keys(ARGS).includes(mv[0])) return false;
  const args = ARGS[mv[0] as Move[0]];
  return mv.length === args.length + 1 && args.every((ok, i) => ok(mv[i + 1]));
}
const MAX_LOG = 5000; // en uzun maç bunun çok altında kalır
export const isLog = (log: unknown, seats: number): log is Entry[] =>
  Array.isArray(log) && log.length <= MAX_LOG && log.every((e) => Array.isArray(e) && Number.isInteger(e[0]) && e[0] >= 0 && e[0] < seats && isMove(e.slice(1)));

export interface Match extends Table {
  cfg: MatchConfig;
  rng: Rng;
  log: Entry[];
  reports: Record<number, GameState['report']>; // koltuk -> sınav karnesi. Haritaya yazılmaz: herkes yalnız kendininkini görür
}

/** Aynı sancağı iki kişi seçtiyse sonrakine boştaki ilk sancak verilir. */
export function uniqueBanners(wanted: string[]): string[] {
  const out: string[] = [];
  for (const b of wanted) {
    const free = BANNERS.filter((x) => !out.includes(x.id) && !wanted.includes(x.id));
    out.push(BANNERS.some((x) => x.id === b) && !out.includes(b) ? b : free[0].id);
  }
  return out;
}

export function createMatch(cfg: MatchConfig): Match {
  const rng = { s: hash32(String(cfg.seed)) };
  const banners = uniqueBanners(cfg.banners);
  const bots = Math.max(0, Math.min(cfg.bots, BANNERS.length - banners.length));
  const game = withRng(rng, () => newMatchState(banners, bots, 'medium', cfg.length));
  return { cfg: { ...cfg, banners, bots }, game, duels: [], rng, log: [], reports: {} };
}

function move(m: Match, seat: number, mv: Move, c: Ctx): boolean {
  const g = m.game;
  const p = g.players[seat];
  if (!p || seat >= m.cfg.banners.length || !isMove(mv)) return false; // botlar adına hamle gönderilemez
  const id = p.id;

  if (mv[0] === 't' || mv[0] === 'u') {
    if (p.isBot === (mv[0] === 't')) return false;
    if (mv[0] === 'u' && takeovers(m, seat) >= TAKEOVER.max) return false;
    p.isBot = mv[0] === 't';
    p.botLevel = p.isBot ? 'medium' : undefined;
    if (!p.isBot) return true;
    if (g.phase !== 'pickCapital') botTakesOver(m, id, c);
    else if (g.currentPlayer === seat) {
      setCapital(g, id, chooseBotCapital(g, p), c.lang); // hemen seçilir: dönüp yeniden bekletemez
      nextCapital(m, c.lang);
    }
    return true;
  }
  if (p.isBot || g.phase === 'ended') return false;

  switch (mv[0]) {
    case 'e':
      // Ev sahibi başkentini seçmeden oyun başlayamaz; bu yüzden seçim ilk sorudan önce herkese ulaşmış olur
      if (seat !== (m.cfg.host ?? 0) || g.phase !== 'pickCapital' || g.exam || !EXAMS.includes(mv[1])) return false;
      g.exam = mv[1];
      return true;
    case 'c': {
      if (g.currentPlayer !== seat || g.phase !== 'pickCapital' || !canSettle(g, id, mv[1])) return false;
      const before = structuredClone(g);
      setCapital(g, id, mv[1], c.lang);
      nextCapital(m, c.lang);
      c.scenes.push({ id: -m.log.length - 1, kind: 'fx', before, fx: mkFx('capture', mv[1], p.bannerId), realm: null });
      return true;
    }
    case 'a': return giveOrder(m, id, { type: 'attack', regionId: mv[1], catapult: !!mv[2] });
    case 'b': return giveOrder(m, id, { type: 'build', regionId: mv[1] });
    case 'p': return giveOrder(m, id, { type: 'pass' });
    case 's': return buy(m, id, mv[1]);
    case 'x': return decide(m, id, mv[1], c);
    case 'f': return pickField(m, id, mv[1] || null, c);
    case 'j': return useJoker(m, id, mv[1], c);
    case 'r': return giveUp(m, id, c);
    case 'q': {
      const question = duelOf(m, id)?.question;
      if (!question || !giveAnswer(m, id, { correct: mv[1] === 1, timeMs: mv[2], choice: null }, c)) return false;
      const mine = { exam: g.exam, report: m.reports[seat] };
      markReport(mine, question, mv[1] === 1);
      m.reports = { ...m.reports, [seat]: mine.report };
      return true;
    }
  }
}

/** Bu koltuğa kaç kez bot geçti? */
export const takeovers = (m: Match, seat: number) => m.log.filter((e) => e[0] === seat && e[1] === 't').length;

/** Maç şu an bu koltuğu mu bekliyor? key beklenen işi tanır (değişince süre baştan başlar), seconds o işin olağan süresidir. */
export function waitingFor(m: Match, seat: number): { key: string; seconds: number } | null {
  const g = m.game;
  const p = g.players[seat];
  if (!p || p.isBot || g.phase === 'ended') return null;
  if (g.phase === 'pickCapital') return g.currentPlayer === seat ? { key: 'c', seconds: ORDER_SECONDS } : null;
  const duel = duelOf(m, p.id);
  if (duel?.result) return { key: `x${g.round}-${duel.regionId}-${duel.stage}`, seconds: RESULT_SECONDS };
  if (duel?.pick) return duel.pick.by === p.id ? { key: `f${g.round}-${duel.regionId}-${duel.stage}`, seconds: PICK_SECONDS } : null;
  if (duel) {
    const side = duel.sides![p.id];
    return side.answer ? null : { key: `q${g.round}-${duel.regionId}-${duel.stage}-${duel.question.id}`, seconds: side.seconds };
  }
  // Kimse emir vermediyse kimse beklemiyordur: süre ilk emirle başlar
  return canOrder(g, p.id) && Object.keys(g.orders).length ? { key: `o${g.round}`, seconds: ORDER_SECONDS } : null;
}

/** Başkentler koltuk sırasıyla seçilir; son insandan sonra botlar da seçer ve oyun başlar. */
function nextCapital(m: Match, lang: Lang) {
  const g = m.game;
  const waiting = g.players.findIndex((p) => !p.isBot && !p.capitalId);
  if (waiting >= 0) {
    g.currentPlayer = waiting;
    return;
  }
  settleRest(g, lang);
}

/**
 * Bir hamleyi uygular ve maçı bir insana iş düşene dek ilerletir. Ekranda oynayacak sahneleri döner.
 * Geçersiz hamlede null döner ve maç değişmez.
 */
export function applyMove(m: Match, seat: number, mv: Move, lang: Lang): Scene[] | null {
  const next: Match = { ...m, ...structuredClone({ game: m.game, duels: m.duels, rng: m.rng }) };
  const c: Ctx = { lang, qv: m.cfg.qv, scenes: [] };
  const ok = withRng(next.rng, () => {
    if (!move(next, seat, mv, c)) return false;
    run(next, c);
    return true;
  });
  if (!ok) return null;
  Object.assign(m, next, { log: [...m.log, [seat, ...mv] as Entry] });
  return c.scenes;
}

/** Kayıttan veya karşı telefondan gelen hamle listesinden maçı baştan kurar. Bozuksa null. */
export function replay(cfg: MatchConfig, log: Entry[], lang: Lang): Match | null {
  const m = createMatch(cfg);
  for (const [seat, ...mv] of log) if (!applyMove(m, seat, mv as Move, lang)) return null;
  return m;
}

/** gone: bu koltuğun sustuğunu ya da oyaladığını kendim gördüm. told: her koltuğun kendi hattından bildirdiği kendi hamleleri. */
export interface Trust { gone(seat: number): boolean; told: Record<number, Entry[]> }

const of = (l: Entry[], s: number) => l.filter((e) => e[0] === s);
const same = (a: Entry | undefined, b: Entry) => !!a && JSON.stringify(a) === JSON.stringify(b);

/**
 * Gelen listenin baştan kaç hamlesine güvenilir? Bir oyuncunun hamlesi yalnızca kendi hattından geçerlidir:
 *   - Bendeki hamle değiştirilemez; benim adıma hamle eklenemez.
 *   - Başkasının yeni hamlesi, ancak o da aynısını bildirdiyse ya da ben onun sustuğunu gördüysem kabul edilir.
 *   - Koltuğun bota geçmesi, ancak oyuncunun sustuğunu ben de gördüysem kabul edilir (kendi koltuğum dahil).
 */
export function trusted(m: Match, seat: number, from: number, log: Entry[], { gone, told }: Trust): number {
  const mine = m.cfg.banners.map((_, s) => of(m.log, s));
  const at = mine.map(() => 0);
  const split = mine.map(() => false); // bot geçişi ile hamle yolda kesişti: bu koltukta liste bendekinden ayrıldı
  for (const [i, e] of log.entries()) {
    const s = e[0];
    const k = at[s]++;
    if (!split[s] && same(mine[s][k], e)) continue;
    const bot = e[1] === 't';
    if (!split[s] && k < mine[s].length) {
      const crossed = bot ? gone(s) : mine[s][k][1] === 't' && k === mine[s].length - 1;
      if (!crossed) return i;
      split[s] = true;
    }
    const vouched = s === from || gone(s) || same(told[s]?.[k], e);
    if (!vouched || (s === seat && !bot)) return i;
  }
  return log.length;
}

/**
 * İki telefonun hamle listesini birleştirir. Herkes aynı anda hamle yaptığı için hamleler yolda kesişebilir:
 * uzun liste (eşitse küçük koltuğunki) esas alınır, ötekinde olup onda olmayan hamleler eklenir, hiçbiri kaybolmaz.
 * Gelen listenin yalnızca güvenilir kısmı kullanılır.
 */
export function mergeLogs(m: Match, seat: number, from: number, log: Entry[], lang: Lang, trust: Trust): Match | null {
  const safe = trusted(m, seat, from, log, trust);
  const theirs = replay(m.cfg, log.slice(0, safe), lang);
  if (!theirs) return null;
  const useTheirs = safe > m.log.length || (safe === log.length && safe === m.log.length && from < seat);
  const [base, other]: [Match, Entry[]] = useTheirs ? [theirs, m.log] : [{ ...m }, log.slice(0, safe)];
  const missing = m.cfg.banners.map((_, s) => {
    const a = of(base.log, s);
    const tails = [of(other, s), s === seat ? [] : trust.told[s] ?? []].map((b) => (b.length > a.length && a.every((e, k) => same(b[k], e)) ? b.slice(a.length) : []));
    return tails[1].length > tails[0].length ? tails[1] : tails[0];
  });
  // Biri ötekinin hamlesini bekliyor olabilir: hiçbiri uygulanamayana dek dolaş
  for (let moved = true; moved;) {
    moved = false;
    for (const q of missing) {
      while (q.length && applyMove(base, q[0][0], q[0].slice(1) as unknown as Move, lang)) { q.shift(); moved = true; }
    }
  }
  return base;
}

/** İki telefonun aynı yerde olup olmadığını anlamak için kısa özet (dile bağlı günlük hariç). */
export function digest(m: Match): number {
  const g = m.game;
  const at = <T extends { regionId: string }>(xs: T[]) => [...xs].sort((a, b) => (a.regionId < b.regionId ? -1 : 1));
  return hash32(JSON.stringify([
    m.rng.s, g.exam ?? 0, g.round, g.currentPlayer, g.phase, g.usedQuestionIds, g.winnerId,
    Object.keys(g.orders).sort().map((id) => [id, g.orders[id]]),
    Object.keys(g.regions).map((id) => { const r = g.regions[id]; return [r.owner, r.shields, r.hasFortress, r.isCapital, r.breach ?? null]; }),
    g.battles && at(g.battles).map((b) => [b.regionId, b.attackers.map((a) => a.id), b.rng.s]),
    at(m.duels).map((d) => [d.regionId, d.stage, d.question.id, !!d.result, d.battle!.rng.s, d.contest?.score ?? 0, d.pick?.by ?? 0, d.battle!.fields ?? 0,
      Object.keys(d.sides!).sort().map((id) => [id, d.sides![id].answer, d.sides![id].removed, [...d.sides![id].used]])]),
    g.players.map((p) => [p.gold, p.alive, p.isBot, p.streak, JOKERS.map((k) => p.jokers[k]), p.retreats, p.conquests, p.restUntil ?? 0]),
  ]));
}
