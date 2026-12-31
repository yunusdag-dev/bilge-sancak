/**
 * Oyuncuya sorulmuş sorular: düello, yolculuk, sınav ve çevrimiçi maçların ortak listesi, eskiden yeniye.
 * Yeni maç bu listeyle başlar; bir zorluğun bütün soruları sorulmadan hiçbiri tekrar gelmez (data/questions).
 */
import type { DuelState, GameState, Kind, Question } from '../types';
import { examOf, examQuestions } from '../data/questions/exam';
import { questionsAt } from '../data/questions';
import { youngQuestions } from '../data/questions/genc';
import { levelOf } from '../data/questions/journey';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Listeyi birleştirir; aynı soru iki yerdeyse yeni yeri geçerlidir. */
export const joinSeen = (...lists: unknown[]): string[] => {
  const all = lists.flatMap((l) => (Array.isArray(l) ? l : [])).filter((x): x is string => typeof x === 'string');
  return [...new Set(all.reverse())].reverse();
};

/** Bu türden bir maçın havuzunda olup daha önce sorulmuş sorular. */
export function recall(seen: string[], kind?: Kind | null): string[] {
  if (!kind) return seen.filter((id) => levelOf(id));
  const pool = new Set(bankOf(kind).map((q) => q.id));
  return seen.filter((id) => pool.has(id));
}

/** Çevrimiçi maçta bu türün soruları, her telefonda aynı sırayla. */
export const bankOf = (kind?: Kind | null, qv?: number): Question[] => {
  const exam = examOf(kind);
  return exam ? examQuestions(exam, qv) : kind ? youngQuestions() : questionsAt(qv);
};

/** Daha önce gördüğüm soruların haritası: her soru bir bit, altısı bir harf. 1750 soru 300 harf tutar. */
export function seenMask(seen: string[], bank: Question[]): string {
  const had = new Set(seen);
  let out = '';
  for (let i = 0; i < bank.length; i += 6) {
    let n = 0;
    for (let k = 0; k < 6; k++) if (bank[i + k] && had.has(bank[i + k].id)) n |= 1 << k;
    out += LETTERS[n];
  }
  return out;
}

/** Haritadaki soruların kimlikleri. */
export const unmask = (mask: string, bank: Question[]): string[] =>
  bank.filter((_, i) => (LETTERS.indexOf(mask[Math.floor(i / 6)] ?? 'A') >> (i % 6)) & 1).map((q) => q.id);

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
  return { game: { ...game, usedQuestionIds: recall(seen, game.exam) }, duel };
}
