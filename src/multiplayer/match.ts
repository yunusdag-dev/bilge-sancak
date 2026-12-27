/**
 * Arkadaş maçı: ağdan ve ekrandan bağımsız. İki telefon aynı ayarla (seed) kurar, aynı hamleleri
 * uygular ve birebir aynı haritaya ulaşır. Sunucu haritayı hiç görmez.
 */
import type { DuelJoker, DuelSide, DuelState, Exam, FxEvent, GameLength, GameState, JokerKind, Lang, Player, Tactic, Watch } from '../types';
import { botReply, botShop, chooseBotAction, chooseBotCapital } from '../utils/botAI';
import {
  advance, applyResult, build, canBuild, canSettle, computeResult, duelSeconds, markReport, mkFx, newMatchState, pName, pushLog, raid, setCapital, spendJoker,
} from '../utils/engine';
import { BANNERS } from '../data/banners';
import { EXAMS } from '../data/questions/exam';
import { JOKER_PRICES, TIME_JOKER_SECONDS } from '../config/gameBalance';
import { hash32, nextRandom, withRng, type Rng } from '../utils/rng';
import { openStage, resolveBotAttack, startAttack, watchStep, type AttackBase } from '../utils/turn';
import { t } from '../utils/i18n';

/** Kurallar değişince artırılır; farklı sürümler aynı odaya giremez. */
export const PROTO = 7;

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
  | ['a', string, 0 | 1] // saldır (1: mancınıkla)
  | ['b', string] // kale
  | ['p'] // pas
  | ['s', JokerKind] // joker satın al
  | ['x', Tactic] // gedik açıldıktan sonraki karar
  | ['j', DuelJoker] // düelloda joker
  | ['q', 0 | 1, number] // cevabım doğru mu, süre ms. Hangi şıkkı seçtiğim bilerek gönderilmez.
  | ['r'] // saldırırken geri çekil (soruyu pas geç)
  | ['t'] // koltuk bota geçti
  | ['u']; // oyuncu geri döndü
export type Entry = [seat: number, ...move: Move];

export interface Match {
  cfg: MatchConfig;
  game: GameState;
  duel: DuelState | null;
  pending: DuelState | null; // gedik açıldı, saldıran insanın taktik seçmesi bekleniyor
  rng: Rng;
  log: Entry[];
  reports: Record<number, GameState['report']>; // koltuk -> sınav karnesi. Haritaya yazılmaz: herkes yalnız kendininkini görür
}

export interface Step {
  fx: FxEvent | null;
  finished: DuelState | null; // sonucu belli olan düello (ekranda göstermek için)
  realm: { playerId: string; realmId: string } | null;
  watch: Omit<Watch, 'id'> | null; // başkasının sorusu: katılmayanların ekranında oynar
  before: GameState | null; // hamleden önceki harita
}
const nothing = (): Step => ({ fx: null, finished: null, realm: null, watch: null, before: null });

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
  return { cfg: { ...cfg, banners, bots }, game, duel: null, pending: null, rng, log: [], reports: {} };
}

export const botPending = (m: Match) => !m.duel && !m.pending && m.game.phase === 'play' && m.game.players[m.game.currentPlayer].isBot;

function open(m: Match, base: AttackBase): DuelState {
  const duel = openStage(m.game, base, m.cfg.qv);
  const sides: Record<string, DuelSide> = {};
  for (const id of [duel.attackerId, duel.defenderId]) {
    const p = m.game.players.find((x) => x.id === id);
    if (p && !p.isBot) sides[p.id] = { seconds: duelSeconds(m.game, p.id), removed: [], used: [], answer: null };
  }
  return { ...duel, sides };
}

/** Sıradaki botun tek hamlesi. */
export function stepBot(m: Match, lang: Lang): Step | null {
  if (!botPending(m)) return null;
  const before = m.game;
  const step = withRng(m.rng, () => {
    const g = (m.game = structuredClone(m.game));
    const bot = g.players[g.currentPlayer];
    botShop(g, bot);
    const act = chooseBotAction(g, bot);
    if (act.type === 'build' && canBuild(g, act.regionId)) return { ...nothing(), fx: build(g, act.regionId, lang) };
    const fought = act.type === 'attack' ? attack(m, bot, act.regionId, act.catapult, lang) : null;
    if (fought) return fought;
    pushLog(g, t(lang, 'log_pass', { a: pName(lang, bot) }));
    advance(g);
    return nothing();
  });
  return { ...step, before };
}

/** Kuşatmanın sıradaki sorusu. İki taraf da botsa (yerine bot geçen oyuncu dahil) kalanı hemen çözülür. */
function carryOn(m: Match, base: AttackBase, lang: Lang): Step {
  const owner = m.game.regions[base.regionId].owner;
  if (m.game.players.some((p) => !p.isBot && (p.id === base.attackerId || p.id === owner))) {
    m.duel = open(m, base);
    return nothing();
  }
  m.duel = null;
  return botWar(m.game, base, lang, m.cfg.qv);
}

function botWar(g: GameState, base: AttackBase, lang: Lang, qv: number): Step {
  const { fx, gained, steps } = resolveBotAttack(g, base, lang, qv);
  const { attackerId, regionId, fromId } = base;
  return { ...nothing(), fx, realm: gained ? { playerId: attackerId, realmId: gained } : null, watch: { attackerId, regionId, fromId, steps } };
}

function attack(m: Match, att: Player, regionId: string, catapult: boolean, lang: Lang): Step | null {
  const g = m.game;
  const base = startAttack(g, att.id, regionId, catapult);
  if (!base) return null;
  const owner = g.players.find((p) => p.id === g.regions[regionId].owner);
  if (!att.isBot || (owner && !owner.isBot)) {
    m.duel = open(m, base);
    return { ...nothing(), fx: mkFx(att.isBot ? 'defend' : 'attack', regionId, att.bannerId, base.fromId) };
  }
  return botWar(g, base, lang, m.cfg.qv);
}

/** Herkes cevapladıysa sonucu haritaya işler. */
function settle(m: Match, lang: Lang): Step {
  const duel = m.duel!;
  const sides = duel.sides!;
  if (Object.values(sides).some((s) => !s.answer)) return nothing();
  const g = m.game;
  const att = sides[duel.attackerId]?.answer ?? duel.botResult!;
  const def = duel.defenderId ? sides[duel.defenderId]?.answer ?? duel.botResult! : null;
  const result = computeResult(g, duel, att, def);
  const { fx, continues, gained } = applyResult(g, duel, result, lang);
  const finished = { ...duel, result };
  const { attackerId, regionId, fromId } = duel;
  const watch = { attackerId, regionId, fromId, steps: [watchStep(duel, 0, att.passed ? 'retreat' : !att.correct ? 'wrong' : result.attackerWins ? 'right' : 'late')] };
  m.duel = null;
  if (continues) {
    if (result.outcome === 'breached' && !g.players.find((p) => p.id === duel.attackerId)!.isBot) {
      m.pending = finished;
      return { ...nothing(), fx, finished, watch };
    }
    const rest = carryOn(m, { ...duel, stage: duel.stage + 1 }, lang);
    return { ...rest, fx: rest.fx ?? fx, finished, watch: { ...watch, steps: [...watch.steps, ...(rest.watch?.steps ?? [])] } };
  }
  advance(g);
  return { ...nothing(), fx, finished, realm: gained ? { playerId: duel.attackerId, realmId: gained } : null, watch };
}

function move(m: Match, seat: number, mv: Move, lang: Lang): Step | null {
  const g = (m.game = structuredClone(m.game));
  const p = g.players[seat];
  if (!p || seat >= m.cfg.banners.length) return null; // botlar adına hamle gönderilemez
  const id = p.id;

  if (mv[0] === 't' || mv[0] === 'u') {
    if (p.isBot === (mv[0] === 't')) return null;
    p.isBot = mv[0] === 't';
    p.botLevel = p.isBot ? 'medium' : undefined;
    const side = m.duel?.sides?.[id];
    if (mv[0] === 't' && side && !side.answer) {
      m.duel = { ...m.duel!, sides: { ...m.duel!.sides!, [id]: { ...side, answer: botReply(g, p, m.duel!.question) } } };
      return settle(m, lang);
    }
    if (mv[0] === 't' && m.pending?.attackerId === id) {
      const { pending } = m;
      m.pending = null;
      return carryOn(m, { ...pending, stage: pending.stage + 1, tactic: undefined }, lang);
    }
    if (mv[0] === 't' && g.phase === 'pickCapital' && g.currentPlayer === seat) return nextCapital(m, lang);
    return nothing();
  }
  if (p.isBot || g.phase === 'ended') return null;

  if (mv[0] === 'e') {
    // Ev sahibi başkentini seçmeden oyun başlayamaz; bu yüzden seçim ilk sorudan önce herkese ulaşmış olur
    if (seat !== (m.cfg.host ?? 0) || g.phase !== 'pickCapital' || g.exam || !EXAMS.includes(mv[1])) return null;
    g.exam = mv[1];
    return nothing();
  }

  if (mv[0] === 'j' || mv[0] === 'q' || mv[0] === 'r') {
    const duel = m.duel;
    const side = duel?.sides?.[id];
    if (!duel || !side || side.answer) return null;
    const put = (next: DuelSide, extra: Partial<DuelState> = {}) => {
      m.duel = { ...duel, ...extra, sides: { ...duel.sides!, [id]: next } };
    };
    if (mv[0] === 'q') {
      const timeMs = Math.max(0, Math.min(side.seconds * 1000, Number(mv[2]) || 0));
      put({ ...side, answer: { choice: null, timeMs, correct: mv[1] === 1 } });
      const mine = { exam: g.exam, report: m.reports[seat] };
      markReport(mine, duel.question, mv[1] === 1);
      m.reports = { ...m.reports, [seat]: mine.report };
      return settle(m, lang);
    }
    // Geri çekilme de bir cevaptır: savunanın yolda olan cevabıyla hangi sırada gelirse gelsin sonuç aynı kalır
    if (mv[0] === 'r') {
      if (duel.attackerId !== id || p.retreats <= 0) return null;
      put({ ...side, answer: { choice: null, timeMs: 0, correct: false, passed: true } });
      return settle(m, lang);
    }
    const kind = mv[1];
    const shared = Object.keys(duel.sides!).length > 1; // iki insan aynı soruyu görür: soru değiştirilemez
    if (!['fifty', 'time', 'swap', 'double'].includes(kind) || side.used.includes(kind) || (kind === 'swap' && shared)) return null;
    if (!spendJoker(g, id, kind)) return null;
    const next: DuelSide = { ...side, used: [...side.used, kind] };
    if (kind === 'time') next.seconds += TIME_JOKER_SECONDS;
    if (kind === 'fifty') {
      // Sırayla değil koltuk+soruya göre: iki telefona farklı sırada ulaşsa da aynı şıklar silinir
      const own = { s: hash32(`${m.cfg.seed}:${duel.question.id}:${seat}`) };
      const wrong = [0, 1, 2, 3].filter((i) => i !== duel.question.correctIndex);
      wrong.splice(Math.floor(nextRandom(own) * 3), 1);
      next.removed = wrong;
    }
    if (kind === 'swap') {
      const fresh = openStage(g, duel, m.cfg.qv);
      // Yerine bot cevaplayan oyuncu bu arada döndüyse de bu soruyu bot cevaplar; yoksa karşı taraf cevapsız kalır
      const away = g.players.find((x) => x.id !== id && (x.id === duel.attackerId || x.id === duel.defenderId));
      const botResult = fresh.botResult ?? (duel.botResult && away
        ? botReply(g, { ...away, botLevel: away.botLevel ?? 'medium' }, fresh.question, away.id === duel.attackerId ? duel.phase : null) : null);
      put({ ...next, seconds: duelSeconds(g, id), removed: [], used: next.used.filter((k) => k === 'swap' || k === 'double') },
        { question: fresh.question, botResult });
    } else put(next);
    return nothing();
  }

  if (mv[0] === 'x') {
    const { pending } = m;
    if (pending?.attackerId !== id || !['assault', 'elite', 'raid'].includes(mv[1])) return null;
    m.pending = null;
    if (mv[1] === 'raid') {
      const fx = raid(g, pending, lang);
      advance(g);
      return { ...nothing(), fx };
    }
    return carryOn(m, { ...pending, stage: pending.stage + 1, tactic: mv[1] }, lang);
  }

  if (g.currentPlayer !== seat || m.duel || m.pending) return null;
  if (mv[0] === 'c') {
    if (g.phase !== 'pickCapital' || !canSettle(g, id, mv[1])) return null;
    setCapital(g, id, mv[1], lang);
    const step = nextCapital(m, lang);
    return { ...step, fx: mkFx('capture', mv[1], p.bannerId) };
  }
  if (g.phase !== 'play') return null;
  if (mv[0] === 'b') return canBuild(g, mv[1]) ? { ...nothing(), fx: build(g, mv[1], lang) } : null;
  if (mv[0] === 'p') {
    pushLog(g, t(lang, 'log_pass', { a: pName(lang, p) }));
    advance(g);
    return nothing();
  }
  if (mv[0] === 's') {
    if (!(mv[1] in JOKER_PRICES) || p.gold < JOKER_PRICES[mv[1]]) return null;
    p.gold -= JOKER_PRICES[mv[1]];
    p.jokers[mv[1]] += 1;
    return nothing();
  }
  if (mv[0] === 'a') return attack(m, p, mv[1], !!mv[2], lang);
  return null;
}

/** Başkentler koltuk sırasıyla seçilir; son insandan sonra botlar da seçer ve oyun başlar. */
function nextCapital(m: Match, lang: Lang): Step {
  const g = m.game;
  const waiting = g.players.findIndex((p) => !p.isBot && !p.capitalId);
  if (waiting >= 0) {
    g.currentPlayer = waiting;
    return nothing();
  }
  for (const bot of g.players.filter((x) => !x.capitalId)) setCapital(g, bot.id, chooseBotCapital(g, bot), lang);
  g.phase = 'play';
  g.currentPlayer = 0;
  return nothing();
}

/**
 * Bir hamleyi uygular. Önce sırası gelmiş bot hamleleri oynatılır; böylece hangi telefonda olursa
 * olsun hamle aynı duruma uygulanır. Geçersiz hamlede null döner ve maç değişmez.
 */
export function applyMove(m: Match, seat: number, mv: Move, lang: Lang): Step | null {
  const before = { game: m.game, duel: m.duel, pending: m.pending, rng: m.rng.s };
  let bots: Step | null = null;
  while (botPending(m)) bots = stepBot(m, lang);
  const step = withRng(m.rng, () => move(m, seat, mv, lang));
  if (!step) {
    Object.assign(m, { game: before.game, duel: before.duel, pending: before.pending });
    m.rng.s = before.rng;
    return null;
  }
  m.log = [...m.log, [seat, ...mv] as Entry];
  return { ...step, fx: step.fx ?? bots?.fx ?? null, realm: step.realm ?? bots?.realm ?? null, before: before.game };
}

/** Kayıttan veya karşı telefondan gelen hamle listesinden maçı baştan kurar. Bozuksa null. */
export function replay(cfg: MatchConfig, log: Entry[], lang: Lang): Match | null {
  const m = createMatch(cfg);
  for (const [seat, ...mv] of log) if (!applyMove(m, seat, mv as Move, lang)) return null;
  return m;
}

/** İki telefonun aynı yerde olup olmadığını anlamak için kısa özet (dile bağlı günlük hariç). */
export function digest(m: Match): number {
  const g = m.game;
  return hash32(JSON.stringify([!!m.pending, g.exam ?? 0, g.round, g.currentPlayer, g.phase, g.regions, g.usedQuestionIds,
    g.players.map((p) => [p.gold, p.alive, p.isBot, p.streak, p.jokers, p.retreats])]));
}
