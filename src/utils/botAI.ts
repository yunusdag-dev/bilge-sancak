import type { Difficulty, Field, GameState, Lang, Order, Player, AnswerResult, Question, SiegePhase, Subject } from '../types';
import { SUBJECT_CATEGORY, examOf } from '../data/questions/exam';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { attackableRegions, canBuild, distance, expertCategory, fortressCost, headStart, historicSeats, isStrategic, perkOf, realmProgress, resting, scoreOf, setCapital, settleBlocks, siegeRing, spendJoker } from './engine';
import {
  BOT_ACCURACY, BOT_ANSWER_SECONDS, BOT_BUILD_CHANCE, BOT_DECIDE_FULL_SPEED, BOT_DECIDE_MS, BOT_EXTRA_SECOND_ACCURACY, BOT_RETREAT_CHANCE,
  BOT_CONTEST_SECONDS, BOT_EXAM_READ_SECONDS, BOT_PICK_EXPERT, BOT_RAID_KNOWS, BOT_SIEGE, BOT_STOCK, BOT_STORM_SECONDS, DUEL_SECONDS, DUEL_WAIT, JOKER_PRICES, JOURNEY_LEVELS, WATCH,
} from '../config/gameBalance';
import { random } from './rng';

const rnd = (a: number, b: number) => a + random() * (b - a);

/** Botun "düşünme" gecikmesi (ms). Çok bot varsa tur uzamasın diye kısalır. */
export function thinkDelay(level: Difficulty, bots = 1): number {
  const [a, b] = BOT_DECIDE_MS[level];
  return rnd(a, b) * Math.min(1, BOT_DECIDE_FULL_SPEED / bots);
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Rakibin sorusu ekranımda kaç ms "düşünülüyor" görünsün? */
export const watchDelay = (timeMs: number, rivals: number) =>
  clamp(timeMs * WATCH.speed * Math.min(1, WATCH.fullRivals / rivals), WATCH.minMs, WATCH.maxMs);

/** Ben cevapladıktan sonra botun cevabı kaç ms sonra gelsin? */
export const duelWait = (myMs: number, botMs: number) => clamp(botMs - myMs, DUEL_WAIT.minMs, DUEL_WAIT.maxMs);

/** Botun bir soruyu nasıl cevapladığını simüle eder. */
export function botAnswer(level: Difficulty, q: Question, extraSeconds = 0, knows = BOT_ACCURACY[level]): AnswerResult {
  const correct = random() < Math.min(0.99, knows[q.difficulty] + extraSeconds * BOT_EXTRA_SECOND_ACCURACY);
  const [a, b] = BOT_ANSWER_SECONDS[level];
  const timeMs = Math.min(DUEL_SECONDS * 1000 - 200, rnd(a, b) * 1000);
  if (correct) return { correct: true, timeMs, choice: q.correctIndex };
  const wrong = [0, 1, 2, 3].filter((i) => i !== q.correctIndex);
  return { correct: false, timeMs, choice: wrong[Math.floor(random() * 3)] };
}

/**
 * Maçtaki botun cevabı: ek süre doğruluğunu artırır, yanlışta elindeki yardım jokerini harcar.
 * attacking: bot saldırıyorsa kuşatmanın aşaması; o zaman bilemeyeceği soruda geri de çekilebilir. open: saldırdığı yeri koruyan yok. thrifty: soru yalnız altın için, jokerini harcamaz.
 */
export function botReply(g: GameState, bot: Player, q: Question, attacking: SiegePhase | null = null, open = false, thrifty = false): AnswerResult {
  const level = bot.botLevel ?? 'medium';
  const extra = headStart(g, bot.id) - (attacking === 'storm' ? BOT_STORM_SECONDS : 0);
  // Yolculukta botun bilgisi bölümle artar (p0 oyuncudur; denge ölçümünde onu da bot oynatır)
  const base = g.chapter && bot.id !== 'p0' ? JOURNEY_LEVELS[g.chapter].knows : BOT_ACCURACY[level];
  const dim = open ? BOT_RAID_KNOWS[level] : 1;
  const knows = { easy: base.easy * dim, medium: base.medium * dim, hard: base.hard * dim };
  let reply = botAnswer(level, q, extra, knows);
  if (!reply.correct && !thrifty && (spendJoker(g, bot.id, 'swap') || spendJoker(g, bot.id, 'fifty'))) reply = botAnswer(level, q, extra, knows);
  const atStake = attacking === 'storm' || attacking === 'keep' || bot.streak >= 2;
  if (!reply.correct && attacking && attacking !== 'contest' && atStake && bot.retreats > 0 && random() < BOT_RETREAT_CHANCE[level]) {
    return { correct: false, timeMs: reply.timeMs, choice: null, passed: true };
  }
  // Yarışta süre sonucu belirler: bot da soruyu bir insan gibi okur
  if (attacking === 'contest') {
    const [a, b] = BOT_CONTEST_SECONDS[level];
    return { ...reply, timeMs: rnd(a, b) * 1000 + (examOf(g.exam) ? BOT_EXAM_READ_SECONDS * 1000 : 0) };
  }
  return reply;
}

/** Botun seçtiği soru alanı: çoğunlukla devletinin uzman olduğu alan, yoksa rastgele. */
export function botField(g: GameState, bot: Player, options: Field[]): Field {
  const expert = expertCategory(perkOf(bot), g.exam);
  const own = options.filter((f) => (SUBJECT_CATEGORY[f as Subject] ?? f) === expert);
  const from = own.length && random() < BOT_PICK_EXPERT[bot.botLevel ?? 'medium'] ? own : options;
  return from[Math.floor(random() * from.length)];
}

/** Botlar da pazardan alışveriş yapar. */
export function botShop(g: GameState, bot: Player) {
  const level = bot.botLevel ?? 'medium';
  for (const kind of ['swap', 'catapult'] as const) {
    // Kale parası kenarda kalır; tur başına her jokerden en çok bir tane alınır
    if (bot.jokers[kind] >= BOT_STOCK[level][kind] || bot.gold < JOKER_PRICES[kind] + fortressCost(g, bot.id)) continue;
    bot.gold -= JOKER_PRICES[kind];
    bot.jokers[kind] += 1;
  }
}

/** Bot karar motoru: zorluk seviyesi arttıkça daha akıllı hedef/inşa seçimi. */
export function chooseBotAction(game: GameState, bot: Player): Order {
  const level = bot.botLevel ?? 'medium';
  const buildable = Object.keys(game.regions).filter((id) => canBuild(game, bot.id, id)); // para ve kale hakkı dahil

  // 0) Başkent tehdit altındaysa önce oraya kale (kolay botlar bunu düşünmez)
  const cap = bot.capitalId;
  if (level !== 'easy' && cap && buildable.includes(cap)
    && REGION_MAP[cap].neighbors.some((n) => game.regions[n].owner && game.regions[n].owner !== bot.id)) {
    return { type: 'build', regionId: cap };
  }

  // 1) İnşa kararı
  if (buildable.length > 0 && (resting(game, bot) || random() < BOT_BUILD_CHANCE[level])) {
    const border = (id: string) => REGION_MAP[id].neighbors.filter((n) => game.regions[n].owner !== bot.id).length;
    const scored = buildable
      .map((id) => ({ id, v: (game.regions[id].isCapital ? 5 : 0) + (isStrategic(game, bot.id, id) ? 4 : 0) + border(id) + random() }))
      .sort((a, b) => b.v - a.v);
    const pick = level === 'easy' ? scored[Math.floor(random() * scored.length)] : scored[0];
    return { type: 'build', regionId: pick.id };
  }

  // 2) Saldırı kararı
  const targets = attackableRegions(game, bot.id);
  if (targets.length === 0) return { type: 'pass' };
  const attack = (regionId: string): Order => (
    { type: 'attack', regionId, catapult: game.regions[regionId].hasFortress && bot.jokers.catapult > 0 });
  if (level === 'easy' && random() < 0.35) return attack(targets[Math.floor(random() * targets.length)]);

  const leader = [...game.players].filter((p) => p.alive && p.id !== bot.id).sort((a, b) => scoreOf(game, b) - scoreOf(game, a))[0];
  const siege = BOT_SIEGE[level];
  const siegeOpen = (id: string) => { const { have, need } = siegeRing(game, bot.id, id); return have < need; };
  const scored = targets.map((id) => {
    const s = game.regions[id];
    let v = 4 - s.shields * (level === 'hard' ? 1.2 : 0.8) + random() * 1.5;
    if (s.owner === null) v += 1.5; // tarafsız toprak kolay lokma
    if (s.isCapital) v += siege.crown;
    if (cap && s.owner && REGION_MAP[cap].neighbors.includes(id)) v += siege.relief; // başkentimin çevresini aç
    if (REGION_MAP[id].neighbors.some((n) => n !== cap && game.regions[n].isCapital && siegeOpen(n))) v += siege.ring; // rakip başkenti sar
    if (s.owner === leader?.id) v += level === 'hard' ? 1.2 : 0.6; // öne geçeni durdur
    if (s.isCapital && s.owner && s.shields === 1) v += level === 'hard' ? 2 : 1.5; // düşmek üzere olan başkent
    if (s.hasFortress && !bot.jokers.catapult) v -= 1.5;
    if (s.breach === bot.id) v += 2.5; // gedik açık: tek soru kaldı
    // Tamamlanmaya yakın diyarlar daha değerli
    const { owned, total } = realmProgress(game, bot.id, REGION_MAP[id].realm);
    v += (owned / total) * (level === 'hard' ? 3 : 1.5) + (owned === total - 1 ? 1.5 : 0);
    return { id, v };
  });
  scored.sort((a, b) => b.v - a.v);
  return attack(scored[0].id);
}

/** Önerilen başkent: tarihî başkenti, o olmuyorsa kendi başka bir toprağı, o da olmuyorsa rakiplere en uzak uygun bölge. */
export function chooseBotCapital(game: GameState, bot: Player): string {
  const blocks = settleBlocks(game, bot.id);
  const own = historicSeats(game, bot).find((id) => blocks[id] === null);
  if (own) return own;
  const caps = Object.entries(game.regions).filter(([, s]) => s.isCapital).map(([id]) => REGION_MAP[id]);
  const scored = Object.keys(blocks).filter((id) => blocks[id] === null).map((id) => REGION_MAP[id]).map((r) => {
    const d = caps.length ? Math.min(...caps.map((c) => distance(c, r))) : 100;
    return { id: r.id, v: Math.min(d, 400) + r.neighbors.length * 12 + random() * 40 };
  });
  scored.sort((a, b) => b.v - a.v);
  return scored[0].id;
}

/**
 * Başkenti olmayanlar, yerleşme sırasıyla: önce insanlar, sonra botlar. Toprağı az olan bot önce yerleşir;
 * çok topraklı devletin (Habsburg) tarihî başkenti tutulmuşsa gideceği başka bir toprağı vardır.
 */
export const toSettle = (g: GameState): Player[] => g.players.filter((p) => !p.capitalId)
  .sort((a, b) => +a.isBot - +b.isBot || (a.isBot ? getBanner(a.bannerId).lands.length - getBanner(b.bannerId).lands.length : 0));

/** Kalan herkes önerilen yerine yerleşir ve maç başlar. */
export function settleRest(g: GameState, lang: Lang) {
  for (const p of toSettle(g)) setCapital(g, p.id, chooseBotCapital(g, p), lang);
  g.phase = 'play';
  g.currentPlayer = 0;
}
