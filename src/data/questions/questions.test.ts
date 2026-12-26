import { describe, expect, it } from 'vitest';
import { ALL_QUESTIONS, questionStats } from './index';

describe('soru paketi', () => {
  it('hiçbir soru elenmeden yüklenir ve tekrar içermez', () => {
    expect(ALL_QUESTIONS).toHaveLength(432);
    expect(new Set(ALL_QUESTIONS.map((q) => q.question)).size).toBe(ALL_QUESTIONS.length);
    for (const q of ALL_QUESTIONS) expect(new Set(q.options).size, q.id).toBe(4);
  });
  it('her kategoride ve zorlukta soru vardır', () => {
    for (const s of Object.values(questionStats())) for (const n of Object.values(s)) expect(n).toBeGreaterThan(4);
  });
});
