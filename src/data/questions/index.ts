import type { Category, Difficulty, Question } from '../../types';
import history from './tarih.json';
import geography from './cografya.json';
import general from './genel-kultur.json';
import science from './bilim-teknoloji.json';
import sports from './futbol-spor.json';
import art from './kultur-sanat.json';

/**
 * 300 soruluk paket mimarisi:
 * Her kategori dosyası (tarih.json, ...) aynı şemada bir dizidir. Tam paketi yüklemek için
 * ilgili JSON dosyasının içeriğini 50 soruya tamamlamanız yeterlidir (20 easy / 20 medium / 10 hard).
 * Yeni bir kategori dosyası eklemek için yukarıya import edip SOURCES listesine koyun.
 */
export const QUOTA: Record<Difficulty, number> = { easy: 20, medium: 20, hard: 10 };
export const CATEGORIES: Category[] = ['history', 'geography', 'general', 'science', 'sports', 'art'];

const SOURCES = [history, geography, general, science, sports, art] as unknown as Question[][];

function isValid(q: Question): boolean {
  return (
    q &&
    typeof q.id === 'string' &&
    Array.isArray(q.options) &&
    q.options.length === 4 &&
    q.correctIndex >= 0 &&
    q.correctIndex < 4
  );
}

/** Tüm kaynakları birleştirir, bozuk veya yinelenen id'leri eler. */
export function mergeQuestions(sources: Question[][]): Question[] {
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const src of sources) {
    for (const q of src) {
      if (!isValid(q) || seen.has(q.id)) {
        if (import.meta.env.DEV) console.warn('[questions] atlandı:', q?.id);
        continue;
      }
      seen.add(q.id);
      out.push(q);
    }
  }
  return out;
}

export const ALL_QUESTIONS: Question[] = mergeQuestions(SOURCES);

const DIFFICULTY_BY_ID = new Map(ALL_QUESTIONS.map((q) => [q.id, q.difficulty]));
export const difficultyOf = (id: string) => DIFFICULTY_BY_ID.get(id);

/** Kategori / zorluk bazında paketin ne kadar dolu olduğunu raporlar. */
export function questionStats() {
  const stats: Record<string, Record<Difficulty, number>> = {};
  for (const c of CATEGORIES) stats[c] = { easy: 0, medium: 0, hard: 0 };
  for (const q of ALL_QUESTIONS) stats[q.category][q.difficulty]++;
  return stats;
}

/** Kullanılmamış bir soru seçer; havuz biterse o zorluk için sıfırlar. */
export function pickQuestion(
  difficulty: Difficulty,
  used: string[],
): { question: Question; resetPool: boolean } {
  const usedSet = new Set(used);
  let pool = ALL_QUESTIONS.filter((q) => q.difficulty === difficulty && !usedSet.has(q.id));
  let resetPool = false;
  if (pool.length === 0) {
    pool = ALL_QUESTIONS.filter((q) => q.difficulty === difficulty);
    resetPool = true;
  }
  if (pool.length === 0) pool = ALL_QUESTIONS;
  return { question: pool[Math.floor(Math.random() * pool.length)], resetPool };
}
