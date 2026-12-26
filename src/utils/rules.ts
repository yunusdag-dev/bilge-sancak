import type { Difficulty, Lang } from '../types';

export const DUEL_SECONDS = 12;
export const FORTRESS_COST = 200;
export const CAPITAL_SHIELDS = 3;
export const MAX_ROUNDS = 12;
export const START_GOLD = 100;
export const INCOME_PER_REGION = 15;
export const JOKERS_PER_PLAYER = 3;
export const SPEED_BONUS_MAX = 0.5; // ödülün en fazla %50'si

export const REWARDS: Record<Difficulty, number> = { easy: 100, medium: 150, hard: 250 };

export function speedBonus(difficulty: Difficulty, timeMs: number): number {
  const remaining = Math.max(0, DUEL_SECONDS * 1000 - timeMs) / (DUEL_SECONDS * 1000);
  return Math.round((REWARDS[difficulty] * SPEED_BONUS_MAX * remaining) / 5) * 5;
}

/** Üst üste doğru cevap / fetih serisi çarpanı. */
export function streakMultiplier(streak: number): number {
  if (streak >= 4) return 1.5;
  if (streak === 3) return 1.3;
  if (streak === 2) return 1.15;
  return 1;
}

/** Bölge sayısına göre Orta Çağ Sancak Rütbesi. */
export function realmRank(regions: number, lang: Lang): string {
  if (regions >= 10) return lang === 'tr' ? 'İmparatorluk' : 'Empire';
  if (regions >= 6) return lang === 'tr' ? 'Krallık' : 'Kingdom';
  if (regions >= 3) return lang === 'tr' ? 'Dükalık' : 'Duchy';
  return lang === 'tr' ? 'Beylik' : 'Barony';
}
