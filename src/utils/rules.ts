import type { Difficulty, GameLength, JokerKind, Lang, SiegePhase } from '../types';

export const DUEL_SECONDS = 12;
export const EXTRA_TIME_PERK = 3; // Arabistan / Acem diyarı
export const TIME_JOKER_SECONDS = 8;
export const FORTRESS_COST = 200;
export const FORTRESS_DISCOUNT = 50; // indirimli diyar başına
export const FORTRESS_MIN = 50; // indirimler üst üste binse de kale bedavaya gelmez
export const CAPITAL_SHIELDS = 2;
export const GARRISON_SHIELDS = 2; // seçkin birlikle alınan bölge
export const RAID_GOLD = 150;
export const START_GOLD = 200;
export const INCOME_PER_REGION = 10;
export const CITY_INCOME = 20;
export const REALM_SCORE = 7; // tamamlanan diyarın bölgesi başına ek puan
export const JOKER_EVERY = 3; // diyar jokerleri kaç turda bir gelir
export const SPEED_BONUS_MAX = 0.5; // ödülün en fazla %50'si

export const ROUNDS: Record<GameLength, number> = { short: 15, normal: 30, long: 50 };
export const REWARDS: Record<Difficulty, number> = { easy: 100, medium: 150, hard: 250 };

export const JOKERS: JokerKind[] = ['fifty', 'time', 'swap', 'double', 'catapult'];
export const START_JOKERS: Record<JokerKind, number> = { fifty: 2, time: 1, swap: 1, double: 1, catapult: 0 };
export const JOKER_PRICES: Record<JokerKind, number> = { fifty: 150, time: 120, swap: 150, double: 180, catapult: 350 };

/** Gedik sorusu yarım öder: fetih iki soruya çıkınca altın iki katına çıkmasın. */
export const PHASE_PAY: Record<SiegePhase, number> = { fort: 1, breach: 0.5, storm: 1 };

export function speedBonus(difficulty: Difficulty, timeMs: number, seconds = DUEL_SECONDS): number {
  const remaining = Math.max(0, seconds * 1000 - timeMs) / (seconds * 1000);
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
  if (regions >= 25) return lang === 'tr' ? 'İmparatorluk' : 'Empire';
  if (regions >= 12) return lang === 'tr' ? 'Krallık' : 'Kingdom';
  if (regions >= 5) return lang === 'tr' ? 'Dükalık' : 'Duchy';
  return lang === 'tr' ? 'Beylik' : 'Barony';
}
