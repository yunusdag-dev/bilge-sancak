import { describe, expect, it } from 'vitest';
import { questionsAt, questionStats } from './index';

describe('soru paketi', () => {
  it('hiçbir soru elenmeden yüklenir ve tekrar içermez', () => {
    expect(questionsAt()).toHaveLength(1025);
    expect(questionsAt(3)).toHaveLength(800);
    expect(questionsAt(2)).toHaveLength(600);
    expect(questionsAt(1)).toHaveLength(432); // eski sürümle oynanan arkadaş maçı aynı kalır
    expect(new Set(questionsAt().map((q) => q.question)).size).toBe(questionsAt().length);
    for (const q of questionsAt()) expect(new Set(q.options).size, q.id).toBe(4);
  });
  it('her sorunun bölgesi ve kaynağı vardır', () => {
    for (const q of questionsAt()) {
      expect(['ortadogu', 'horasan', 'anadolu', 'kuzey', 'avrupa', 'dunya'], q.id).toContain(q.region);
      expect(q.source, q.id).toMatch(/^(Wikipedia|Vikipedi): \S/);
    }
  });
  it('aynı konuyu aynı cevapla iki kez soran soru yoktur', () => {
    // Aynı doğru cevap + soruda ortak en az üç anlamlı kök
    const roots = (s: string) => new Set(s.toLocaleLowerCase('tr').split(/[^\p{L}\d]+/u).filter((w) => w.length > 3 && !/^(hangi|kimdir|nedir|neresidir|olan|adlı|kimin)/.test(w)).map((w) => w.slice(0, 5)));
    const fresh = questionsAt().filter((q) => (q.v ?? 1) >= 2);
    for (const a of fresh) for (const b of questionsAt()) {
      if (a.id === b.id || a.options[a.correctIndex] !== b.options[b.correctIndex]) continue;
      const rb = roots(b.question);
      expect([...roots(a.question)].filter((w) => rb.has(w)).length, `${a.question} / ${b.question}`).toBeLessThan(3);
    }
  });
  it('her kategoride ve zorlukta soru vardır', () => {
    for (const s of Object.values(questionStats())) for (const n of Object.values(s)) expect(n).toBeGreaterThan(4);
  });
});
