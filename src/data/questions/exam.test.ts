import { describe, expect, it } from 'vitest';
import { EXAMS, SUBJECT_CATEGORY, examQuestions, pickExamQuestion } from './exam';
import { questionsAt } from './index';
import own from './sinav.json';
import tags from './sinav-etiket.json';
import { DUEL_SECONDS, EXAM_WEIGHTS } from '../../config/gameBalance';
import { expertCategory, markReport, newGameState } from '../../utils/engine';
import { BANNERS } from '../banners';
import { isPlayableGame } from '../../utils/save';
import { openStage } from '../../utils/turn';
import { REGION_MAP } from '../regions';
import type { Difficulty, Exam, Kind, Question } from '../../types';
import { youngQuestions } from './genc';

const LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];
const answer = (q: Question) => q.options[q.correctIndex];

/** Cevabın sözü soruda geçer ama ele vermez: ayırt etmek yine bilgi ister (ör. Ay ve Güneş tutulması). */
const FAIR = new Set(['science-m-096', 'sinav-turkce-004', 'sinav-tarih-147', 'sinav-kimya-049', 'genc-general-042', 'genc-science-332', 'genc-geography-030']);

describe('sınav soruları', () => {
  it('1587 sorunun hepsi yüklenir; dört farklı şıkkı, açıklaması ve kaynağı vardır', () => {
    expect(own).toHaveLength(1587);
    const all = new Map(EXAMS.flatMap((e) => examQuestions(e)).map((q) => [q.id, q]));
    for (const { id } of own) expect(all.has(id), id).toBe(true);
    for (const q of all.values()) {
      expect(new Set(q.options.map((o) => o.toLocaleLowerCase('tr'))).size, q.id).toBe(4);
      expect(q.source, q.id).toMatch(/^(Vikipedi: \S|Wikipedia: \S|Paket: \S|Özgün: \S|https:\/\/)/);
    }
    for (const q of own) expect(q.explanation, q.id).toBeTruthy();
  });
  it('her sınavda sınavın her dersinden soru, her zorluktan en az 40 soru vardır', () => {
    for (const e of EXAMS) {
      const qs = examQuestions(e);
      expect(new Set(qs.map((q) => q.subject))).toEqual(new Set(Object.keys(EXAM_WEIGHTS[e])));
      for (const d of LEVELS) expect(qs.filter((q) => q.difficulty === d).length, `${e} ${d}`).toBeGreaterThanOrEqual(40);
    }
  });
  it('ana pakete karışmaz ve etiketli eski soruların hepsi pakette durur', () => {
    const bank = new Set(questionsAt().map((q) => q.id));
    for (const q of own) expect(bank.has(q.id)).toBe(false);
    for (const id of Object.values(tags).flat()) expect(bank.has(id), id).toBe(true);
    expect(new Set(Object.values(tags).flat()).size).toBe(Object.values(tags).flat().length);
  });
  it('soru metni kendi cevabını ele vermez', () => {
    const words = (s: string) => s.toLocaleLowerCase('tr').split(/[^\p{L}\d]+/u).filter((w) => w.length > 4);
    for (const q of [...own as unknown as Question[], ...youngQuestions(), ...questionsAt().filter((x) => x.v === 5)]) {
      const text = q.question.toLocaleLowerCase('tr');
      // Başka şıkta da geçen söz ("bölgesi", "madde") ele vermez
      const others = q.options.filter((_, i) => i !== q.correctIndex).flatMap(words);
      const a = words(answer(q)).filter((w) => !others.some((o) => o.slice(0, 5) === w.slice(0, 5)));
      if (a.length && !FAIR.has(q.id)) expect(a.every((w) => text.includes(w.slice(0, Math.max(5, w.length - 2)))), `${q.question} > ${answer(q)}`).toBe(false);
    }
  });
});

describe('sınav sorusu seçimi', () => {
  it('istenen zorluktan, yalnızca o sınavdan gelir; havuz bitmeden tekrar etmez', () => {
    for (const e of EXAMS) for (const d of LEVELS) {
      const size = examQuestions(e).filter((q) => q.difficulty === d).length;
      const used: string[] = [];
      for (let i = 0; i < size; i++) {
        const { question, back } = pickExamQuestion(e, d, used);
        expect(back).toBeNull();
        expect(question.difficulty).toBe(d);
        expect(question.exams).toContain(e);
        expect(used).not.toContain(question.id);
        used.push(question.id);
      }
      const { question, back } = pickExamQuestion(e, d, used);
      expect(back!.has(question.id)).toBe(true); // en eskiden sorulan yarıdan
      expect(back!.has(used[used.length - 1])).toBe(false);
    }
  });
  it('her seferinde başka sırayla gelir ve aynı ders art arda çıkmaz', () => {
    const run = () => {
      const used: string[] = [], subjects: string[] = [];
      for (let i = 0; i < 25; i++) { const { question } = pickExamQuestion('tyt', 'medium', used); used.push(question.id); subjects.push(question.subject); }
      for (let i = 1; i < subjects.length; i++) expect(subjects[i]).not.toBe(subjects[i - 1]);
      return used.join();
    };
    expect(run()).not.toBe(run());
  });
});

describe('sınav modunda maç', () => {
  const game = (exam?: Kind, banner = 'ottoman') => newGameState('1v1', banner, 'medium', 'normal', exam);
  const duel = (exam?: Exam) => {
    const g = game(exam);
    g.phase = 'play';
    const [a, b] = Object.values(REGION_MAP).find((r) => r.neighbors.length > 1)!.neighbors;
    g.regions[a].owner = 'p0'; g.regions[b].owner = 'p1';
    return { g, d: openStage(g, { attackerId: 'p0', regionId: b, fromId: a, stage: 1, siege: false }) };
  };
  it('sorular seçilen sınavdan gelir, genel modda sınav sorusu çıkmaz', () => {
    for (let i = 0; i < 60; i++) {
      for (const e of EXAMS) {
        const { g, d } = duel(e);
        expect(d.question.exams).toContain(e);
        expect(d.question.category === SUBJECT_CATEGORY[d.question.subject!] || !d.question.id.startsWith('sinav-')).toBe(true);
        expect(g.usedQuestionIds).toEqual([d.question.id]);
      }
      expect(duel().d.question.subject).toBeUndefined();
    }
  });
  it('süre iki modda da 30 saniyedir, spor uzmanı devletin bonusu boşa gitmez', () => {
    expect(DUEL_SECONDS).toBe(30);
    const sports = BANNERS.find((b) => b.perk.category === 'sports')!.perk;
    expect(expertCategory(sports)).toBe('sports');
    expect(expertCategory(sports, 'tyt')).toBe('general');
  });
  it('karne yalnızca sınav modunda, dersine göre tutulur', () => {
    const { g, d } = duel('ayt');
    markReport(g, d.question, true);
    markReport(g, d.question, false);
    expect(g.report).toEqual({ [d.question.subject!]: [2, 1] });
    const plain = duel();
    markReport(plain.g, plain.d.question, true);
    expect(plain.g.report).toBeUndefined();
  });
  it('kayıt: bilinmeyen sınav adıyla gelen maç açılmaz', () => {
    expect(isPlayableGame(game('tyt'))).toBe(true);
    expect(isPlayableGame(game('genc'))).toBe(true);
    expect(isPlayableGame({ ...game(), exam: 'lgs' })).toBe(false);
  });
});
