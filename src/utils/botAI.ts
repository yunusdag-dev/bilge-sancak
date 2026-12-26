import type { Difficulty, GameState, Player, AnswerResult, Question } from '../types';
import { REGION_MAP } from '../data/regions';
import { attackableRegions, fortressCost, realmProgress } from './engine';
import { DUEL_SECONDS } from './rules';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

const ACCURACY: Record<Difficulty, Record<Difficulty, number>> = {
  easy: { easy: 0.75, medium: 0.5, hard: 0.28 },
  medium: { easy: 0.92, medium: 0.7, hard: 0.45 },
  hard: { easy: 0.98, medium: 0.88, hard: 0.7 },
};
const SPEED: Record<Difficulty, [number, number]> = {
  easy: [6.5, 11.5],
  medium: [4, 8.5],
  hard: [2.5, 6],
};

/** Botun "düşünme" gecikmesi (ms). */
export function thinkDelay(level: Difficulty): number {
  const [a, b] = { easy: [1700, 2800], medium: [1200, 2100], hard: [800, 1500] }[level];
  return rnd(a, b);
}

/** Botun bir soruyu nasıl cevapladığını simüle eder. */
export function botAnswer(level: Difficulty, q: Question): AnswerResult {
  const correct = Math.random() < ACCURACY[level][q.difficulty];
  const [a, b] = SPEED[level];
  const timeMs = Math.min(DUEL_SECONDS * 1000 - 200, rnd(a, b) * 1000);
  if (correct) return { correct: true, timeMs, choice: q.correctIndex };
  const wrong = [0, 1, 2, 3].filter((i) => i !== q.correctIndex);
  return { correct: false, timeMs, choice: wrong[Math.floor(Math.random() * 3)] };
}

export type BotAction =
  | { type: 'attack'; regionId: string }
  | { type: 'build'; regionId: string }
  | { type: 'pass' };

/** Bot karar motoru: zorluk seviyesi arttıkça daha akıllı hedef/inşa seçimi. */
export function chooseBotAction(game: GameState, bot: Player): BotAction {
  const level = bot.botLevel ?? 'medium';
  const mine = Object.entries(game.regions).filter(([, s]) => s.owner === bot.id);

  // 1) İnşa kararı
  const buildable = mine.filter(([, s]) => !s.hasFortress);
  const wantBuild = { easy: 0.12, medium: 0.2, hard: 0.28 }[level];
  if (bot.gold >= fortressCost(game, bot.id) && buildable.length > 0 && Math.random() < wantBuild) {
    const border = (id: string) => REGION_MAP[id].neighbors.filter((n) => game.regions[n].owner !== bot.id).length;
    const scored = buildable
      .map(([id, s]) => ({ id, v: (s.isCapital ? 5 : 0) + border(id) + Math.random() }))
      .sort((a, b) => b.v - a.v);
    const pick = level === 'easy' ? scored[Math.floor(Math.random() * scored.length)] : scored[0];
    return { type: 'build', regionId: pick.id };
  }

  // 2) Saldırı kararı
  const targets = attackableRegions(game, bot.id);
  if (targets.length === 0) return { type: 'pass' };
  if (level === 'easy') return { type: 'attack', regionId: targets[Math.floor(Math.random() * targets.length)] };

  const scored = targets.map((id) => {
    const s = game.regions[id];
    let v = 4 - s.shields * (level === 'hard' ? 1.2 : 0.8) + Math.random() * 1.5;
    if (s.owner === null) v += 1.5; // tarafsız toprak kolay lokma
    if (s.isCapital) v += level === 'hard' ? 2.5 : 0.5;
    if (s.owner && game.players.find((p) => p.id === s.owner && !p.isBot)) v += level === 'hard' ? 1 : 0;
    if (s.hasFortress) v -= 1.5;
    // Tamamlanmaya yakın diyarlar daha değerli
    const { owned, total } = realmProgress(game, bot.id, REGION_MAP[id].realm);
    v += (owned / total) * (level === 'hard' ? 3 : 1.5) + (owned === total - 1 ? 1.5 : 0);
    return { id, v };
  });
  scored.sort((a, b) => b.v - a.v);
  return { type: 'attack', regionId: scored[0].id };
}

/** Başlangıç başkenti seçimi: rakip başkentlere en uzak (tarafsız) bölge. */
export function chooseBotCapital(game: GameState): string {
  const caps = Object.entries(game.regions).filter(([, s]) => s.isCapital).map(([id]) => REGION_MAP[id]);
  const free = Object.entries(game.regions).filter(([, s]) => s.owner === null).map(([id]) => REGION_MAP[id]);
  const scored = free.map((r) => {
    const d = caps.length ? Math.min(...caps.map((c) => Math.hypot(c.cx - r.cx, c.cy - r.cy))) : 100;
    return { id: r.id, v: Math.min(d, 400) + r.neighbors.length * 12 + Math.random() * 40 };
  });
  scored.sort((a, b) => b.v - a.v);
  return scored[0].id;
}
