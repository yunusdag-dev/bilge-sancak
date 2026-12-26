import type { Category, Difficulty, Question } from '../../types';
import { random } from '../../utils/rng';
import history from './tarih.json';
import geography from './cografya.json';
import general from './genel-kultur.json';
import science from './bilim-teknoloji.json';
import sports from './futbol-spor.json';
import art from './kultur-sanat.json';

/**
 * Her kategori dosyası aynı şemada bir dizidir. Yeni soru eklemek için:
 * node scripts/import-questions.mjs sorular.json --yaz
 */
export const CATEGORIES: Category[] = ['history', 'geography', 'general', 'science', 'sports', 'art'];

const SOURCES = [history, geography, general, science, sports, art] as unknown as Question[][];

/** Paket internetten de gelebildiği için biçim sıkı denetlenir. */
export function isValid(q: Question): boolean {
  const text = (x: unknown, max: number) => typeof x === 'string' && x.length > 0 && x.length <= max;
  return !!q && text(q.id, 40) && text(q.question, 400)
    && CATEGORIES.includes(q.category) && ['easy', 'medium', 'hard'].includes(q.difficulty)
    && Array.isArray(q.options) && q.options.length === 4 && q.options.every((o) => text(o, 160))
    && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4
    && (q.explanation === undefined || typeof q.explanation === 'string');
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

const embedded = mergeQuestions(SOURCES);
const versionOf = (qs: Question[]) => qs.reduce((v, q) => Math.max(v, q.v ?? 1, q.x ?? 1), 1);
export const EMBEDDED_V = versionOf(embedded);

/** Kullanımdaki paket: gömülü sorular ya da indirilmiş daha yeni sürüm. */
let all: Question[] = [];
let version = 1;
let difficultyById = new Map<string, Difficulty>();
export function useBank(questions: Question[], v = versionOf(questions)) {
  // id sırası: aynı sürümü taşıyan her telefonda dizi birebir aynı olsun
  all = [...questions].sort((a, b) => (a.id < b.id ? -1 : 1));
  version = v;
  difficultyById = new Map(all.map((q) => [q.id, q.difficulty]));
}
useBank(embedded);

export const bankVersion = () => version;
/** v sürümünde geçerli sorular. Arkadaş maçında iki telefonun ortak sürümü kullanılır. */
export const questionsAt = (v = version) => all.filter((q) => (q.v ?? 1) <= v && !(q.x && q.x <= v));
export const difficultyOf = (id: string) => difficultyById.get(id);

/** Kategori / zorluk bazında paketin ne kadar dolu olduğunu raporlar. */
export function questionStats() {
  const stats: Record<string, Record<Difficulty, number>> = {};
  for (const c of CATEGORIES) stats[c] = { easy: 0, medium: 0, hard: 0 };
  for (const q of questionsAt()) stats[q.category][q.difficulty]++;
  return stats;
}

/** Kullanılmamış bir soru seçer; havuz biterse o zorluk için sıfırlar. */
export function pickQuestion(
  difficulty: Difficulty,
  used: string[],
  v?: number,
): { question: Question; resetPool: boolean } {
  const usedSet = new Set(used);
  const bank = questionsAt(v);
  let pool = bank.filter((q) => q.difficulty === difficulty && !usedSet.has(q.id));
  let resetPool = false;
  if (pool.length === 0) {
    pool = bank.filter((q) => q.difficulty === difficulty);
    resetPool = true;
  }
  if (pool.length === 0) pool = bank;
  return { question: pool[Math.floor(random() * pool.length)], resetPool };
}
