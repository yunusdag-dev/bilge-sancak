/** Denge değerlerinden türeyen küçük hesaplar. Sayıların kendisi config/gameBalance.ts içindedir. */
import type { Difficulty, Lang } from '../types';
import { DUEL_SECONDS, FORT_QUOTA, REWARDS, SPEED_BONUS_MAX, STREAK_MULTIPLIER } from '../config/gameBalance';

export function speedBonus(difficulty: Difficulty, timeMs: number, seconds = DUEL_SECONDS): number {
  const remaining = Math.max(0, seconds * 1000 - timeMs) / (seconds * 1000);
  return Math.round((REWARDS[difficulty] * SPEED_BONUS_MAX * remaining) / 5) * 5;
}

/** Üst üste doğru cevap / fetih serisi çarpanı. */
export const streakMultiplier = (streak: number): number => STREAK_MULTIPLIER.find(([n]) => streak >= n)?.[1] ?? 1;

/** Bu kadar bölgesi olan bir devlet aynı anda kaç kale tutabilir? */
export const fortLimit = (regions: number): number =>
  Math.min(FORT_QUOTA.max, FORT_QUOTA.base + Math.floor(regions / FORT_QUOTA.perRegions));

/** Bölge sayısına göre Orta Çağ Sancak Rütbesi. */
export function realmRank(regions: number, lang: Lang): string {
  if (regions >= 25) return lang === 'tr' ? 'İmparatorluk' : 'Empire';
  if (regions >= 12) return lang === 'tr' ? 'Krallık' : 'Kingdom';
  if (regions >= 5) return lang === 'tr' ? 'Dükalık' : 'Duchy';
  return lang === 'tr' ? 'Beylik' : 'Barony';
}
