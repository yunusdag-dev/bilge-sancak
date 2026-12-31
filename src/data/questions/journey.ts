/**
 * Fetih Yolculuğu'nun soruları: bütün bölümlerde ana paketin tamamı ve yalnızca yolculukta sorulan ek sorular, karışık.
 * Sorular bölümün geçtiği yere göre seçilmez: her bölüm her konudan sorar.
 * Ek sorular ana pakete katılmaz: arkadaş maçında iki telefonun soru listesi birebir aynı kalmalı.
 */
import type { Category, Difficulty, Question } from '../../types';
import { difficultyOf, isValid, mixed, pickFrom, questionsAt, type Picked } from './index';
import extra from './yolculuk.json';

export const EXTRA = Object.values(extra as unknown as Record<string, Question[]>).flat().filter(isValid);
const extraLevel = new Map(EXTRA.map((q) => [q.id, q.difficulty]));
/** Ana paketteki ve yolculuktaki her sorunun zorluğu. */
export const levelOf = (id: string) => extraLevel.get(id) ?? difficultyOf(id);

export const pickChapterQuestion = (difficulty: Difficulty, used: string[], only?: Category): Picked =>
  pickFrom([...questionsAt(), ...EXTRA], difficulty, used, { ...mixed, only });
