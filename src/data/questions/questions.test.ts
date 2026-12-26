import { describe, expect, it } from 'vitest';
import { questionsAt, questionStats } from './index';

describe('soru paketi', () => {
  it('hiçbir soru elenmeden yüklenir ve tekrar içermez', () => {
    expect(questionsAt()).toHaveLength(432);
    expect(new Set(questionsAt().map((q) => q.question)).size).toBe(questionsAt().length);
    for (const q of questionsAt()) expect(new Set(q.options).size, q.id).toBe(4);
  });
  it('her kategoride ve zorlukta soru vardır', () => {
    for (const s of Object.values(questionStats())) for (const n of Object.values(s)) expect(n).toBeGreaterThan(4);
  });
});
