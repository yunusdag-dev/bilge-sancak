import type { Difficulty, GameState, Player, AnswerResult, Question } from '../types';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { attackableRegions, distance, duelSeconds, fortressCost, realmProgress, scoreOf, spendJoker } from './engine';
import { DUEL_SECONDS, JOKER_PRICES } from './rules';
import { random } from './rng';

const rnd = (a: number, b: number) => a + random() * (b - a);

const ACCURACY: Record<Difficulty, Record<Difficulty, number>> = {
  easy: { easy: 0.8, medium: 0.6, hard: 0.38 },
  medium: { easy: 0.93, medium: 0.74, hard: 0.52 },
  hard: { easy: 0.97, medium: 0.87, hard: 0.72 },
};
const EXTRA_SECOND_ACCURACY = 0.015;
/** Bot bölgeyi alacağı son soruda bu kadar saniye kısalmış gibi oynar (iki aşamalı fetihte oyuncunun şansı eskisi gibi kalsın). */
const STORM_SECONDS = 4;
const SPEED: Record<Difficulty, [number, number]> = {
  easy: [5, 10],
  medium: [3.3, 7.8],
  hard: [2.3, 5.8],
};

/** Botun "düşünme" gecikmesi (ms). Üçten fazla bot varsa tur uzamasın diye kısalır. */
export function thinkDelay(level: Difficulty, bots = 1): number {
  const [a, b] = { easy: [1700, 2800], medium: [1200, 2100], hard: [800, 1500] }[level];
  return rnd(a, b) * Math.min(1, 3 / bots);
}

/** Botun bir soruyu nasıl cevapladığını simüle eder. */
export function botAnswer(level: Difficulty, q: Question, extraSeconds = 0): AnswerResult {
  const correct = random() < Math.min(0.99, ACCURACY[level][q.difficulty] + extraSeconds * EXTRA_SECOND_ACCURACY);
  const [a, b] = SPEED[level];
  const timeMs = Math.min(DUEL_SECONDS * 1000 - 200, rnd(a, b) * 1000);
  if (correct) return { correct: true, timeMs, choice: q.correctIndex };
  const wrong = [0, 1, 2, 3].filter((i) => i !== q.correctIndex);
  return { correct: false, timeMs, choice: wrong[Math.floor(random() * 3)] };
}

/** Maçtaki botun cevabı: ek süre doğruluğunu artırır, yanlışta elindeki yardım jokerini harcar. */
export function botReply(g: GameState, bot: Player, q: Question, storming = false): AnswerResult {
  const level = bot.botLevel ?? 'medium';
  const extra = duelSeconds(g, bot.id) - DUEL_SECONDS - (storming ? STORM_SECONDS : 0);
  const first = botAnswer(level, q, extra);
  if (first.correct || !(spendJoker(g, bot.id, 'swap') || spendJoker(g, bot.id, 'fifty'))) return first;
  return botAnswer(level, q, extra);
}

export type BotAction =
  | { type: 'attack'; regionId: string; catapult: boolean }
  | { type: 'build'; regionId: string }
  | { type: 'pass' };

/** Botlar da pazardan alışveriş yapar: fiyat oyuncununkiyle aynıdır, elde tutulan sayı seviyeye bağlıdır. */
const STOCK: Record<Difficulty, { swap: number; catapult: number }> = {
  easy: { swap: 0, catapult: 0 },
  medium: { swap: 1, catapult: 1 },
  hard: { swap: 2, catapult: 1 },
};
export function botShop(g: GameState, bot: Player) {
  const level = bot.botLevel ?? 'medium';
  for (const kind of ['swap', 'catapult'] as const) {
    // Kale parası kenarda kalır; tur başına her jokerden en çok bir tane alınır
    if (bot.jokers[kind] >= STOCK[level][kind] || bot.gold < JOKER_PRICES[kind] + fortressCost(g, bot.id)) continue;
    bot.gold -= JOKER_PRICES[kind];
    bot.jokers[kind] += 1;
  }
}

/** Bot karar motoru: zorluk seviyesi arttıkça daha akıllı hedef/inşa seçimi. */
export function chooseBotAction(game: GameState, bot: Player): BotAction {
  const level = bot.botLevel ?? 'medium';
  const mine = Object.entries(game.regions).filter(([, s]) => s.owner === bot.id);

  // 0) Başkent tehdit altındaysa önce oraya kale (kolay botlar bunu düşünmez)
  const cap = bot.capitalId;
  if (level !== 'easy' && cap && !game.regions[cap].hasFortress && bot.gold >= fortressCost(game, bot.id)
    && REGION_MAP[cap].neighbors.some((n) => game.regions[n].owner && game.regions[n].owner !== bot.id)) {
    return { type: 'build', regionId: cap };
  }

  // 1) İnşa kararı
  const buildable = mine.filter(([, s]) => !s.hasFortress);
  const wantBuild = { easy: 0.12, medium: 0.2, hard: 0.28 }[level];
  if (bot.gold >= fortressCost(game, bot.id) && buildable.length > 0 && random() < wantBuild) {
    const border = (id: string) => REGION_MAP[id].neighbors.filter((n) => game.regions[n].owner !== bot.id).length;
    const scored = buildable
      .map(([id, s]) => ({ id, v: (s.isCapital ? 5 : 0) + border(id) + random() }))
      .sort((a, b) => b.v - a.v);
    const pick = level === 'easy' ? scored[Math.floor(random() * scored.length)] : scored[0];
    return { type: 'build', regionId: pick.id };
  }

  // 2) Saldırı kararı
  const targets = attackableRegions(game, bot.id);
  if (targets.length === 0) return { type: 'pass' };
  const attack = (regionId: string): BotAction => (
    { type: 'attack', regionId, catapult: game.regions[regionId].hasFortress && bot.jokers.catapult > 0 });
  if (level === 'easy' && random() < 0.35) return attack(targets[Math.floor(random() * targets.length)]);

  const leader = [...game.players].filter((p) => p.alive && p.id !== bot.id).sort((a, b) => scoreOf(game, b) - scoreOf(game, a))[0];
  const scored = targets.map((id) => {
    const s = game.regions[id];
    let v = 4 - s.shields * (level === 'hard' ? 1.2 : 0.8) + random() * 1.5;
    if (s.owner === null) v += 1.5; // tarafsız toprak kolay lokma
    if (s.isCapital) v += level === 'hard' ? 2.5 : 0.5;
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

/** Başlangıç başkenti: tarihî başkenti boşsa ve komşusunda başkent yoksa orası, değilse rakiplere en uzak bölge. */
export function chooseBotCapital(game: GameState, bot: Player): string {
  const { home } = getBanner(bot.bannerId);
  if (!game.regions[home].owner && !REGION_MAP[home].neighbors.some((n) => game.regions[n].isCapital)) return home;
  const caps = Object.entries(game.regions).filter(([, s]) => s.isCapital).map(([id]) => REGION_MAP[id]);
  const free = Object.entries(game.regions).filter(([, s]) => s.owner === null).map(([id]) => REGION_MAP[id]);
  const scored = free.map((r) => {
    const d = caps.length ? Math.min(...caps.map((c) => distance(c, r))) : 100;
    return { id: r.id, v: Math.min(d, 400) + r.neighbors.length * 12 + random() * 40 };
  });
  scored.sort((a, b) => b.v - a.v);
  return scored[0].id;
}
