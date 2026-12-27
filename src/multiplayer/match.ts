/**
 * Arkadaş maçı: ağdan ve ekrandan bağımsız. İki telefon aynı ayarla (seed) kurar, aynı hamleleri
 * uygular ve birebir aynı haritaya ulaşır. Sunucu haritayı hiç görmez.
 */
import type { DuelJoker, Exam, GameLength, GameState, JokerKind, Lang, Scene, Tactic } from '../types';
import { chooseBotCapital } from '../utils/botAI';
import { canSettle, markReport, mkFx, newMatchState, setCapital } from '../utils/engine';
import { BANNERS } from '../data/banners';
import { EXAMS } from '../data/questions/exam';
import { JOKERS } from '../config/gameBalance';
import { hash32, withRng, type Rng } from '../utils/rng';
import { botTakesOver, buy, decide, duelOf, giveAnswer, giveOrder, giveUp, run, useJoker, type Ctx, type Table } from '../utils/round';

/** Kurallar değişince artırılır; farklı sürümler aynı odaya giremez. */
export const PROTO = 8;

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
  | ['j', DuelJoker] // düelloda joker
  | ['q', 0 | 1, number] // cevabım doğru mu, süre ms. Hangi şıkkı seçtiğim bilerek gönderilmez.
  | ['r'] // saldırırken geri çekil (soruyu pas geç)
  | ['t'] // koltuk bota geçti
  | ['u']; // oyuncu geri döndü
export type Entry = [seat: number, ...move: Move];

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
  if (!p || seat >= m.cfg.banners.length) return false; // botlar adına hamle gönderilemez
  const id = p.id;

  if (mv[0] === 't' || mv[0] === 'u') {
    if (p.isBot === (mv[0] === 't')) return false;
    p.isBot = mv[0] === 't';
    p.botLevel = p.isBot ? 'medium' : undefined;
    if (!p.isBot) return true;
    if (g.phase === 'pickCapital') { if (g.currentPlayer === seat) nextCapital(m, c.lang); } else botTakesOver(m, id, c);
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

/** Başkentler koltuk sırasıyla seçilir; son insandan sonra botlar da seçer ve oyun başlar. */
function nextCapital(m: Match, lang: Lang) {
  const g = m.game;
  const waiting = g.players.findIndex((p) => !p.isBot && !p.capitalId);
  if (waiting >= 0) {
    g.currentPlayer = waiting;
    return;
  }
  for (const bot of g.players.filter((x) => !x.capitalId)) setCapital(g, bot.id, chooseBotCapital(g, bot), lang);
  g.phase = 'play';
  g.currentPlayer = 0;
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

/**
 * İki telefonun hamle listesini birleştirir. Herkes aynı anda hamle yaptığı için hamleler yolda kesişebilir:
 * uzun liste (eşitse küçük koltuğunki) esas alınır, ötekinde olup onda olmayan hamleler eklenir, hiçbiri kaybolmaz.
 */
export function mergeLogs(m: Match, seat: number, from: number, log: Entry[], lang: Lang): Match | null {
  const theirs = replay(m.cfg, log, lang);
  if (!theirs) return null;
  const useTheirs = log.length > m.log.length || (log.length === m.log.length && from < seat);
  const [base, other]: [Match, Entry[]] = useTheirs ? [theirs, m.log] : [{ ...m }, log];
  const of = (l: Entry[], s: number) => l.filter((e) => e[0] === s);
  const missing = m.cfg.banners.map((_, s) => {
    const [a, b] = [of(base.log, s), of(other, s)];
    return b.length > a.length && JSON.stringify(b.slice(0, a.length)) === JSON.stringify(a) ? b.slice(a.length) : [];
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
    at(m.duels).map((d) => [d.regionId, d.stage, d.question.id, !!d.result, d.battle!.rng.s, d.contest?.score ?? 0,
      Object.keys(d.sides!).sort().map((id) => [id, d.sides![id].answer, d.sides![id].removed, [...d.sides![id].used]])]),
    g.players.map((p) => [p.gold, p.alive, p.isBot, p.streak, JOKERS.map((k) => p.jokers[k]), p.retreats, p.conquests, p.restUntil ?? 0]),
  ]));
}
