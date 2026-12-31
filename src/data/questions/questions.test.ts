import { describe, expect, it } from 'vitest';
import type { Question } from '../../types';
import { CATEGORIES, byCategory, isValid, pickFrom, pickQuestion, questionsAt, questionStats } from './index';
import { pickYoungQuestion, youngQuestions } from './genc';

describe('soru paketi', () => {
  it('hiçbir soru elenmeden yüklenir ve tekrar içermez', () => {
    expect(questionsAt()).toHaveLength(1939);
    expect(questionsAt(5)).toHaveLength(1703);
    expect(questionsAt(4)).toHaveLength(1025);
    expect(questionsAt(3)).toHaveLength(800);
    expect(questionsAt(2)).toHaveLength(600);
    expect(questionsAt(1)).toHaveLength(432); // eski sürümle oynanan arkadaş maçı aynı kalır
    expect(new Set(questionsAt().map((q) => q.question)).size).toBe(questionsAt().length);
    for (const q of questionsAt()) expect(new Set(q.options).size, q.id).toBe(4);
  });
  it('her sorunun bölgesi ve kaynağı vardır', () => {
    for (const q of questionsAt()) {
      expect(['ortadogu', 'horasan', 'anadolu', 'kuzey', 'avrupa', 'dunya'], q.id).toContain(q.region);
      expect(q.source, q.id).toMatch((q.v ?? 1) >= 5 ? /^(Paket|Özgün): \S/ : /^(Wikipedia|Vikipedi): \S/);
    }
  });
  it('aynı konuyu aynı cevapla iki kez soran soru yoktur', () => {
    // Aynı doğru cevap + soruda ortak en az üç anlamlı kök
    const roots = (s: string) => new Set(s.toLocaleLowerCase('tr').split(/[^\p{L}\d]+/u).filter((w) => w.length > 3 && !/^(hangi|kimdir|nedir|neresidir|olan|adlı|kimin)/.test(w)).map((w) => w.slice(0, 5)));
    const fresh = questionsAt().filter((q) => (q.v ?? 1) >= 2);
    for (const a of fresh) for (const b of questionsAt()) {
      if (a.id === b.id || a.options[a.correctIndex] !== b.options[b.correctIndex] || !/\p{L}/u.test(a.options[a.correctIndex])) continue;
      const rb = roots(b.question);
      expect([...roots(a.question)].filter((w) => rb.has(w)).length, `${a.question} / ${b.question}`).toBeLessThan(3);
    }
  });
  it('her kategoride ve zorlukta soru vardır', () => {
    for (const s of Object.values(questionStats())) for (const n of Object.values(s)) expect(n).toBeGreaterThan(4);
  });
});

describe('Genç Bilge soruları', () => {
  it('1000 sorunun hepsi geçerlidir, kendi içinde ve genel paketle tekrar etmez', () => {
    const own = youngQuestions();
    expect(own).toHaveLength(1000);
    const main = new Set(questionsAt().map((q) => q.question));
    expect(new Set(own.map((q) => q.question)).size).toBe(own.length);
    for (const q of own) {
      expect(isValid(q) && new Set(q.options).size === 4, q.id).toBe(true);
      expect(main.has(q.question), q.question).toBe(false);
      expect(q.explanation, q.id).toBeTruthy();
    }
    for (const c of CATEGORIES) for (const d of ['easy', 'medium', 'hard'] as const) expect(own.some((q) => q.category === c && q.difficulty === d), `${c} ${d}`).toBe(true);
  });
  it('hiçbir kategori maçı kaplamaz ve aynı kategori art arda gelmez', () => {
    const used: string[] = [], seen: Record<string, number> = {};
    let last = '';
    for (let i = 0; i < 200; i++) {
      const { question: q } = pickYoungQuestion('medium', used);
      expect(q.category).not.toBe(last);
      last = q.category;
      used.push(q.id);
      if (i < 120) seen[q.category] = (seen[q.category] ?? 0) + 1;
    }
    expect(Object.keys(seen)).toHaveLength(6);
    expect(Math.max(...Object.values(seen))).toBeLessThan(120 * 0.45);
  });
});

describe('karışık sorular', () => {
  const LEVELS = ['easy', 'medium', 'medium', 'hard'] as const;
  /** Oyunu kapatıp açan oyuncu: her girişte 12 soru görür, gördükleri telefonda kalır. */
  const visits = (n: number, keep: string[] = []) => Array.from({ length: n }, () => {
    const now = Array.from({ length: 12 }, (_, i) => {
      const { question, back } = pickQuestion(LEVELS[i % 4], keep);
      expect(back).toBeNull();
      expect(keep).not.toContain(question.id);
      keep.push(question.id);
      return question;
    });
    return now;
  });
  it('oyuna 60 kez girip çıkan oyuncu aynı soruyu iki kez görmez', () => {
    const all = visits(60).flat().map((q) => q.id);
    expect(new Set(all).size).toBe(720);
  });
  it('ilk açılışta gelen sorular kişiden kişiye değişir', () => {
    const first = Array.from({ length: 200 }, () => visits(1)[0]);
    expect(new Set(first.map((qs) => qs[0].id)).size).toBeGreaterThan(120);
    expect(new Set(first.map((qs) => qs.map((q) => q.category).join())).size).toBeGreaterThan(190); // konu sırası da sabit değil
  }, 30_000);
  it('tarih maçı kaplamaz; bilim, coğrafya ve genel kültür daha sık gelir, son iki sorunun alanı tekrarlanmaz', () => {
    const seen: Record<string, number> = {};
    for (let i = 0; i < 100; i++) {
      const cats = visits(1)[0].map((q) => q.category);
      cats.forEach((c, k) => { seen[c] = (seen[c] ?? 0) + 1; expect(cats.slice(Math.max(0, k - 2), k)).not.toContain(c); });
    }
    const share = (c: string) => seen[c] / 1200;
    expect(share('history')).toBeLessThan(0.16);
    for (const c of ['science', 'geography', 'general']) expect(share(c), c).toBeGreaterThan(share('history'));
    for (const c of CATEGORIES) expect(share(c), c).toBeGreaterThan(0.07);
  });
});

describe('ortak seçim', () => {
  const q = (id: string, difficulty: Question['difficulty'], answer: string, category: Question['category'] = 'history') =>
    ({ id, difficulty, category, question: id, options: [answer, 'x', 'y', 'z'], correctIndex: 0 }) as unknown as Question;
  it('seçilen alanda o zorluk bittiyse tekrar yerine aynı alanın başka zorluğu gelir', () => {
    const bank = [q('a', 'hard', '1'), q('b', 'medium', '2'), q('c', 'hard', '3', 'art')];
    expect(pickFrom(bank, 'hard', ['a'], { ...byCategory, only: 'history' })).toMatchObject({ question: { id: 'b' }, back: null });
    expect(pickFrom(bank, 'hard', ['a', 'b'], { ...byCategory, only: 'history' }).question.id).toBe('a'); // hepsi bitti
  });
  it('cevabı az önce sorulanla aynı olan soru, başkası varken gelmez', () => {
    const bank = [q('a', 'easy', 'Osman Bey', 'art'), q('b', 'easy', 'osman bey'), q('c', 'easy', 'Kanuni')];
    for (let i = 0; i < 20; i++) expect(pickFrom(bank, 'easy', ['a'], byCategory).question.id).toBe('c');
  });
});
