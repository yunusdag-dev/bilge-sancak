/**
 * Fetih Yolculuğu'nun soruları: ana paketteki soruların bölge etiketleri ve yalnızca yolculukta sorulan ek sorular.
 * Etiketler ayrı tutulur; böylece ana paketin biçimi değişmez ve internetten güncellenen pakette de geçerli kalır.
 * Ek sorular ana pakete katılmaz: arkadaş maçında iki telefonun soru listesi birebir aynı kalmalı.
 */
import type { Category, Difficulty, Question, QuestionRegion } from '../../types';
import type { Chapter } from '../journey';
import { JOURNEY_LEVELS } from '../../config/gameBalance';
import { random } from '../../utils/rng';
import { difficultyOf, isValid, pickQuestion, questionsAt, varied } from './index';
import extra from './yolculuk.json';

export type RegionTag = Exclude<QuestionRegion, 'dunya'>;

const C = { h: 'history', g: 'geography', n: 'general', s: 'science', p: 'sports', a: 'art' } as const;
/** "h-e-003" -> "history-e-003" */
const ids = (list: string) => list.trim().split(/\s+/).map((x) => `${C[x[0] as keyof typeof C]}${x.slice(1)}`);

export const TAGS: Record<RegionTag, string[]> = {
  ortadogu: ids(`h-e-007 h-h-005 h-e-012 h-e-017 h-m-022 h-h-011 g-m-006 g-e-016 g-m-023 g-h-012 g-m-026 g-e-003 n-e-006 n-m-008
    a-h-003 a-m-010 a-h-012 a-m-033 a-e-024 s-h-004 s-h-005`),
  horasan: ids(`h-h-003 h-m-006 h-h-006 h-h-012 h-m-013 h-m-016 h-e-020 h-h-014 h-m-026 h-e-029 h-e-025 h-h-009
    g-m-007 g-h-004 g-h-005 g-m-029 g-h-002 g-h-015 g-m-018 a-m-004 a-m-009 a-m-036 a-h-016 a-h-025 a-m-049 a-m-054 a-e-045 s-h-005 s-h-006 s-h-007`),
  anadolu: ids(`h-e-003 h-m-004 h-h-001 h-e-004 h-e-006 h-m-007 h-e-008 h-e-010 h-m-012 h-h-007 h-h-008 h-e-014 h-m-017 h-e-016 h-e-018 h-m-018
    h-m-019 h-m-020 h-m-021 h-h-010 h-e-021 h-e-022 h-e-023 h-m-024 h-e-024 h-m-027 h-h-013 h-e-026 h-m-029 h-e-030
    g-e-001 g-m-002 g-e-009 g-e-010 g-e-012 g-e-015 g-e-018 g-e-020 g-m-020 n-e-005 n-e-013
    a-m-001 a-m-002 a-h-001 a-e-003 a-e-004 a-m-006 a-h-004 a-m-008 a-e-007 a-e-009 a-h-007 a-h-011 a-e-020 a-m-023 a-h-013 a-m-027 a-m-029 a-e-027
    a-h-017 a-m-035 a-e-033 a-m-041 a-e-038 a-e-041 a-m-047 a-e-046 a-e-047 a-e-049 a-e-050 a-e-051 a-m-050 a-m-051 a-m-053
    a-h-002 a-m-015 a-m-016 a-e-017 a-e-018 a-e-019 a-m-019 a-e-032 a-e-035 a-e-042 a-m-044 a-h-022 a-e-048
    p-m-001 p-m-005 p-e-005 p-m-009 p-e-006 p-m-011`),
  kuzey: ids(`h-m-005 g-e-002 g-h-001 g-e-005 g-m-003 g-m-012 g-m-025 g-m-027 g-h-014 g-m-028 g-h-002
    a-m-007 a-e-010 a-h-010 a-m-021 a-e-022 a-m-026 a-e-026 a-h-018 a-e-031 a-e-039 a-h-023 a-h-027 n-m-018 n-h-009 s-h-001 s-m-004 s-h-016 s-e-023`),
  avrupa: ids(`h-m-001 h-m-002 h-h-002 h-e-005 h-h-004 h-m-009 h-m-010 h-m-014 h-e-013 h-e-015 h-e-019 h-m-023 h-e-028 h-m-031
    g-m-014 g-m-015 g-e-017 g-e-021 g-e-023 g-e-024 g-e-028 g-m-030 n-e-007 n-m-006 n-m-007 n-m-009 n-e-012 n-h-005 n-m-012 n-m-019
    a-m-003 a-e-001 a-m-005 a-e-002 a-e-005 a-e-006 a-h-005 a-e-008 a-m-011 a-m-012 a-h-006 a-m-014 a-e-011 a-e-012 a-m-017 a-e-014 a-h-009 a-m-020
    a-e-021 a-m-022 a-m-024 a-m-025 a-m-028 a-e-025 a-h-015 a-e-028 a-e-029 a-m-031 a-e-030 a-h-019 a-m-034 a-m-037 a-m-038 a-h-020 a-m-039 a-e-034
    a-e-040 a-e-043 a-m-045 a-m-046 a-h-024 a-h-028 a-m-052 a-m-055 p-e-003 p-h-001 p-h-003 p-m-007 p-e-011 s-m-009 s-m-013 s-m-026 s-e-027`),
};

const EXTRA = Object.fromEntries(Object.entries(extra as unknown as Record<string, Question[]>).map(([k, qs]) => [k, qs.filter(isValid)])) as Partial<Record<RegionTag, Question[]>>;
const extraLevel = new Map(Object.values(EXTRA).flat().map((q) => [q.id, q.difficulty]));
/** Ana paketteki ve yolculuktaki her sorunun zorluğu. */
export const levelOf = (id: string) => extraLevel.get(id) ?? difficultyOf(id);

const tagSets = Object.fromEntries(Object.entries(TAGS).map(([k, v]) => [k, new Set(v)])) as Record<RegionTag, Set<string>>;
/** Bölümün kendi bölgesine ait, o bölümde açık kategorilerdeki sorular. */
export const localQuestions = (tag: RegionTag, categories: readonly string[]) =>
  [...questionsAt().filter((q) => q.region === tag || tagSets[tag].has(q.id)), ...(EXTRA[tag] ?? [])].filter((q) => categories.includes(q.category));

/**
 * Bölümün sorusu: önce bölgeye özgü ve daha önce sorulmamış olanlar; o zorlukta kalmadıysa
 * bölümün açık kategorilerinden genel sorular, onlar da bittiyse normal seçim (havuz sıfırlanır).
 */
export function pickChapterQuestion(chapter: Chapter, difficulty: Difficulty, used: string[], category?: Category): { question: Question; resetPool: boolean } {
  const { localShare, categories: all } = JOURNEY_LEVELS[chapter.id];
  const categories = category ? [category] : all;
  const seen = new Set(used);
  const fits = (q: Question) => q.difficulty === difficulty && !seen.has(q.id);
  const local = chapter.tag && random() < localShare ? localQuestions(chapter.tag, categories).filter(fits) : [];
  const pool = varied(local.length ? local : questionsAt().filter((q) => fits(q) && categories.includes(q.category)), used);
  return pool.length ? { question: pool[Math.floor(random() * pool.length)], resetPool: false } : pickQuestion(difficulty, used, undefined, category);
}
