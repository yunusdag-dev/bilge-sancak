/**
 * Genç Bilge: ortaokul-lise düzeyindeki sorular (genc-bilge.json). Ana pakete katılmaz, yalnızca bu modda sorulur.
 * Arkadaş maçında iki telefonun listesi aynı olmalı: dosya değişince multiplayer/match.ts içindeki PROTO artırılır.
 */
import type { Category, Difficulty, Question } from '../../types';
import { byCategory, isValid, pickFrom, type Picked } from './index';
import own from './genc-bilge.json';

const BANK = (own as unknown as Question[]).filter(isValid).sort((a, b) => (a.id < b.id ? -1 : 1));
export const youngQuestions = () => BANK;

export const pickYoungQuestion = (difficulty: Difficulty, used: string[], only?: Category): Picked =>
  pickFrom(BANK, difficulty, used, { ...byCategory, only });
