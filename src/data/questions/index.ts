import type { Category, Difficulty, Question } from '../../types';
import { CATEGORY_WEIGHTS } from '../../config/gameBalance';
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
let edition = 0;
export function useBank(questions: Question[], v = versionOf(questions)) {
  // id sırası: aynı sürümü taşıyan her telefonda dizi birebir aynı olsun
  all = [...questions].sort((a, b) => (a.id < b.id ? -1 : 1));
  version = v;
  difficultyById = new Map(all.map((q) => [q.id, q.difficulty]));
  edition++;
}
useBank(embedded);

export const bankVersion = () => version;
/** Paket her değiştiğinde artar: pakete dayanan listeler yeniden kurulur. */
export const bankEdition = () => edition;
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

/** Bir alanda bu zorluğun sorulmamış sorusu kalmadıysa tekrar yerine bakılacak zorluklar. */
const NEAR: Record<Difficulty, Difficulty[]> = { easy: ['medium', 'hard'], medium: ['easy', 'hard'], hard: ['medium', 'easy'] };
/** Doğru cevabı son bu kadar sorudan birininkiyle aynı olan soru geriye atılır: farklı cümleyle aynı şey art arda sorulmasın. */
const APART = 40;
const answerOf = (q: Question) => q.options[q.correctIndex].trim().toLocaleLowerCase('tr');

export interface Picking<T extends Question> {
  /** Sorunun alanı: genel modlarda kategorisi, sınavda dersi. */
  topicOf: (q: T) => string;
  /** Alanın gelme ağırlığı; size: alanda bu an sorulabilecek soru sayısı. */
  weightOf: (topic: string, size: number) => number;
  /** Yalnızca bu alandan. */
  only?: string;
  /** Son bu kadar sorunun alanı geriye atılır (en az 1). */
  gap?: number;
}
/** back: havuz bittiği için yeniden karışıma giren, sorulmuşlar listesinden düşecek kimlikler. */
export interface Picked<T extends Question = Question> { question: T; back: Set<string> | null }

/**
 * Bütün modların ortak soru seçimi. `used` önceki maçları da içerir, eskiden yeniye:
 *   - Sorulmamış soru varken hiçbir soru tekrarlanmaz. Seçilen alanda o zorluk bittiyse aynı alanın başka zorluğu gelir.
 *   - Hepsi bittiyse yalnızca en eskiden sorulmuş yarısı yeniden karışır; az önce sorulan soru geri gelmez.
 *   - Aynı alan art arda gelmez, aynı cevap yakın aralıkla sorulmaz.
 */
export function pickFrom<T extends Question>(bank: T[], difficulty: Difficulty, used: string[], { topicOf, weightOf, only, gap = 1 }: Picking<T>): Picked<T> {
  const mine = only ? bank.filter((q) => topicOf(q) === only) : bank;
  const seen = new Set(used);
  const fresh = (d: Difficulty) => mine.filter((q) => q.difficulty === d && !seen.has(q.id));
  let pool = fresh(difficulty);
  if (!pool.length && only) pool = NEAR[difficulty].map(fresh).find((x) => x.length) ?? [];
  let back: Set<string> | null = null;
  if (!pool.length) {
    const level = new Map(mine.filter((q) => q.difficulty === difficulty).map((q) => [q.id, q]));
    const asked = used.filter((id) => level.has(id));
    back = new Set(asked.slice(0, Math.ceil(asked.length / 2)));
    pool = [...level.values()].filter((q) => back!.has(q.id));
  }
  if (!pool.length) pool = mine.length ? mine : bank;

  const recent = new Set(used.slice(-APART));
  const lately = used.slice(-gap);
  const topicsLately = new Map<string, string>();
  const answers = new Set<string>();
  for (const q of bank) if (recent.has(q.id)) { answers.add(answerOf(q)); if (lately.includes(q.id)) topicsLately.set(q.id, topicOf(q)); }
  const prefer = (ok: (q: T) => boolean) => { const some = pool.filter(ok); if (some.length) pool = some; };
  // Önce son sorununki, sonra ondan öncekiler: alan azsa hiç değilse art arda gelmesin
  for (const id of [...lately].reverse()) prefer((q) => topicOf(q) !== topicsLately.get(id));
  prefer((q) => !answers.has(answerOf(q)));

  const topics = new Map<string, T[]>();
  for (const q of pool) { const at = topics.get(topicOf(q)); if (at) at.push(q); else topics.set(topicOf(q), [q]); }
  const weights = [...topics].map(([topic, qs]) => ({ qs, w: weightOf(topic, qs.length) }));
  let roll = random() * weights.reduce((sum, x) => sum + x.w, 0);
  const { qs } = weights.find((x) => (roll -= x.w) < 0) ?? weights[weights.length - 1];
  return { question: qs[Math.floor(random() * qs.length)], back };
}

/** Kategorilerin ağırlığı: çok sorusu olan daha sık gelir ama maçı kaplamaz. */
export const byCategory = { topicOf: (q: Question) => q.category, weightOf: (_: string, size: number) => Math.sqrt(size) };

/** Genel sorular: tarih seyrekleşir, bilim, coğrafya ve genel kültür öne çıkar; aynı alan üç soruda bir kereden sık gelmez. */
export const mixed = { ...byCategory, weightOf: (c: string, size: number) => Math.sqrt(size) * CATEGORY_WEIGHTS[c as Category], gap: 2 };

/** Genel mod: bütün havuzdan. Zorluğu çağıran belirler (engine.ts: sharedDifficulty). */
export const pickQuestion = (difficulty: Difficulty, used: string[], v?: number, only?: Category): Picked =>
  pickFrom(questionsAt(v), difficulty, used, { ...mixed, only });
