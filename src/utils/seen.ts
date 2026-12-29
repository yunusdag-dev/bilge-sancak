/**
 * Oyuncuya sorulmuş sorular: düello, yolculuk, sınav ve çevrimiçi maçların ortak listesi, eskiden yeniye.
 * Yeni maç bu listeyle başlar; bir zorluğun bütün soruları sorulmadan hiçbiri tekrar gelmez (data/questions).
 */
import type { DuelState, Exam, GameState } from '../types';
import { examQuestions } from '../data/questions/exam';
import { levelOf } from '../data/questions/journey';

/** Listeyi birleştirir; aynı soru iki yerdeyse yeni yeri geçerlidir. */
export const joinSeen = (...lists: unknown[]): string[] => {
  const all = lists.flatMap((l) => (Array.isArray(l) ? l : [])).filter((x): x is string => typeof x === 'string');
  return [...new Set(all.reverse())].reverse();
};

/** Bu türden bir maçın havuzunda olup daha önce sorulmuş sorular. */
export function recall(seen: string[], exam?: Exam | null): string[] {
  if (!exam) return seen.filter((id) => levelOf(id));
  const pool = new Set(examQuestions(exam).map((q) => q.id));
  return seen.filter((id) => pool.has(id));
}

/** Ekrandaki soru, savaş bitmeden de sorulmuş sayılır: oyuncu maçı tam o anda bırakabilir. */
export const askedNow = (duel: DuelState | null | undefined): string[] => (duel && !duel.pick ? [duel.question.id] : []);

/** Maçın hamlesinden sonraki liste: yeni sorulanlar sona eklenir, havuzu dolup yeniden karışıma girenler düşer. */
export function remember(seen: string[], prev: string[], next: string[], now: string[] = []): string[] {
  const [had, has] = [new Set(prev), new Set(next)];
  const added = [...next.filter((id) => !had.has(id)), ...now.filter((id) => !has.has(id))];
  const dropped = prev.filter((id) => !has.has(id));
  if (!added.length && !dropped.length) return seen;
  const gone = new Set([...added, ...dropped]);
  return [...seen.filter((id) => !gone.has(id)), ...added];
}

/** Kenarda bekleyen maç dönünce, bu arada başka maçlarda sorulanları da bilir. */
export function refresh(game: GameState, duel: DuelState | null, seen: string[]): { game: GameState; duel: DuelState | null } {
  const used = recall(seen, game.exam);
  const renew = <T extends { used: string[] }>(b: T): T => (b.used.length ? { ...b, used } : b);
  return {
    game: { ...game, usedQuestionIds: used, ...(game.battles ? { battles: game.battles.map(renew) } : {}), ...(game.done ? { done: game.done.map(renew) } : {}) },
    duel: duel?.battle ? { ...duel, battle: { ...duel.battle, used } } : duel,
  };
}
