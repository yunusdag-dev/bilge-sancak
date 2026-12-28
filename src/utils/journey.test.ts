import { describe, expect, it } from 'vitest';
import { CHAPTERS, CHAPTER_MAP } from '../data/journey';
import { BANNERS } from '../data/banners';
import { REGIONS, REGION_MAP } from '../data/regions';
import { questionsAt } from '../data/questions';
import { TAGS, levelOf, localQuestions, pickChapterQuestion } from '../data/questions/journey';
import { JOURNEY_LEVELS, JOURNEY_SEEN_MAX } from '../config/gameBalance';
import { attackableRegions, canAttack, inPlay, regionCount } from './engine';
import { openStage, startAttack } from './turn';
import { examQuestions } from '../data/questions/exam';
import { chooseBotAction, settleRest } from './botAI';
import { isUnlocked, newChapterGame, newJourney, nextChapter, readJourney, recordChapter, starsOf } from './journey';
import { withRng } from './rng';

const levels = CHAPTERS.map((c) => JOURNEY_LEVELS[c.id]);
const start = (id: string, banner = 'ottoman') => { const g = newChapterGame(id, banner, []); settleRest(g, 'tr'); return g; };

describe('bölümler', () => {
  it.each(CHAPTERS.map((c) => [c.id, c] as const))('%s: alan tek parça, başkentler alanın içinde ve birbirine bitişik değil', (id, c) => {
    const seen = new Set([[...c.area][0]]);
    for (const r of seen) for (const n of REGION_MAP[r].neighbors) if (c.area.has(n)) seen.add(n);
    expect(seen.size).toBe(c.area.size);
    for (const b of BANNERS) {
      const g = start(id, b.id);
      expect(g.players).toHaveLength(JOURNEY_LEVELS[id].bots + 1);
      expect(new Set(g.players.map((p) => p.bannerId)).size).toBe(g.players.length);
      expect(g.phase).toBe('play');
      for (const p of g.players) {
        expect(c.area.has(p.capitalId!)).toBe(true);
        expect(attackableRegions(g, p.id).length).toBeGreaterThan(1);
        expect(REGION_MAP[p.capitalId!].neighbors.some((n) => g.regions[n].isCapital)).toBe(false);
        if (c.seats) expect(regionCount(g, p.id)).toBe(1); // eşit başlangıç
      }
    }
  });
  it('her bölümde bot daha bilgili, soru daha zor, maç daha uzun; soru türü hiç azalmaz', () => {
    for (let i = 1; i < levels.length; i++) {
      const [a, b] = [levels[i - 1], levels[i]];
      for (const d of ['easy', 'medium', 'hard'] as const) expect(b.knows[d]).toBeGreaterThan(a.knows[d]);
      expect(b.harder).toBeGreaterThan(a.harder);
      expect(b.rounds).toBeGreaterThan(a.rounds);
      expect(['easy', 'medium', 'hard'].indexOf(b.botLevel)).toBeGreaterThanOrEqual(['easy', 'medium', 'hard'].indexOf(a.botLevel));
      for (const c of a.categories) expect(b.categories).toContain(c);
    }
    expect(levels[levels.length - 1].categories.length).toBeGreaterThan(levels[0].categories.length);
  });
  it('bölüm alanının dışına ne oyuncu ne bot saldırabilir', () => {
    const g = start('ortadogu');
    const [out, inside] = REGIONS.flatMap((r) => (inPlay(g, r.id) ? [] : r.neighbors.filter((n) => inPlay(g, n)).map((n) => [r.id, n])))[0];
    g.regions[inside].owner = 'p0';
    expect(canAttack(g, 'p0', out)).toBe(false);
    expect(startAttack(g, 'p0', out, false)).toBeNull();
    expect(canAttack({ ...g, chapter: undefined }, 'p0', out)).toBe(true); // aynı harita düelloda serbest
    for (let i = 0; i < 200; i++) {
      const act = chooseBotAction(g, g.players[1]);
      if (act.type === 'attack') expect(inPlay(g, act.regionId)).toBe(true);
    }
  });
});

describe('bölüm soruları', () => {
  it('etiketlenen her soru pakette vardır ve ek soruların kimliği çakışmaz', () => {
    const bank = new Map(questionsAt().map((q) => [q.id, q]));
    for (const ids of Object.values(TAGS)) {
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(bank.has(id), id).toBe(true);
    }
    const texts = new Set(questionsAt().map((q) => q.question));
    const extra = CHAPTERS.flatMap((c) => (c.tag ? localQuestions(c.tag, JOURNEY_LEVELS.cihan.categories).filter((q) => !bank.has(q.id)) : []));
    expect(extra).toHaveLength(49);
    for (const q of extra) {
      expect(texts.has(q.question), q.question).toBe(false);
      expect(new Set(q.options).size, q.id).toBe(4);
      expect(levelOf(q.id)).toBe(q.difficulty);
    }
  });
  it.each(CHAPTERS.filter((c) => c.tag).map((c) => [c.id, c] as const))('%s: soruların çoğu bölgeden gelir, kapalı kategori hiç sorulmaz, tekrar olmaz', (id, c) => {
    const { categories, localShare } = JOURNEY_LEVELS[id];
    const local = new Set(localQuestions(c.tag!, categories).map((q) => q.id));
    let hits = 0;
    let n = 0;
    for (let run = 0; run < 60; run++) withRng({ s: run * 7919 }, () => {
      const used: string[] = [];
      for (let i = 0; i < 12; i++) {
        const { question: q, resetPool } = pickChapterQuestion(c, (['easy', 'medium', 'hard'] as const)[i % 3], used);
        expect(resetPool).toBe(false);
        expect(categories).toContain(q.category);
        expect(used).not.toContain(q.id);
        used.push(q.id);
        hits += +local.has(q.id);
        n++;
      }
    });
    expect(hits / n).toBeGreaterThan(localShare - 0.1);
  });
});

describe('ilerleme', () => {
  const done = (id: string, mine: number, winner = 'p0') => {
    const g = start(id);
    const free = [...CHAPTER_MAP[id]!.area].filter((r) => !g.regions[r].owner);
    for (const r of free.slice(0, mine)) g.regions[r].owner = 'p0';
    return Object.assign(g, { phase: 'ended', winnerId: winner });
  };
  it('kazanınca yalnızca sıradaki bölüm açılır, kaybedince hiçbiri', () => {
    const j = newJourney();
    expect(CHAPTERS.filter((c) => isUnlocked(j, c.id)).map((c) => c.id)).toEqual(['ortadogu']);
    expect(isUnlocked(recordChapter(j, done('ortadogu', 0, 'p1')), 'horasan')).toBe(false);
    const won = recordChapter(j, done('ortadogu', 5));
    expect(CHAPTERS.filter((c) => isUnlocked(won, c.id)).map((c) => c.id)).toEqual(['ortadogu', 'horasan']);
    expect(nextChapter('ortadogu')!.id).toBe('horasan');
    expect(nextChapter('cihan')).toBeUndefined();
  });
  it('en iyi yıldız kalır, aynı maç iki kez işlense de sonuç değişmez', () => {
    const best = done('ortadogu', 6);
    expect(starsOf(best)).toBe(3);
    expect(starsOf(done('ortadogu', 0))).toBe(1);
    const once = recordChapter(newJourney(), best);
    expect(recordChapter(once, best)).toEqual(once);
    expect(recordChapter(once, done('ortadogu', 0)).stars.ortadogu).toBe(3);
  });
  it('görülen sorular hatırlanır, sonraki seferde yeniden sorulmaz, liste büyüyüp gitmez', () => {
    const g = done('ortadogu', 3);
    g.usedQuestionIds = ['history-e-007'];
    const j = recordChapter({ ...newJourney(), seen: Array.from({ length: JOURNEY_SEEN_MAX }, (_, i) => `eski-${i}`) }, g);
    expect(j.seen).toHaveLength(JOURNEY_SEEN_MAX);
    expect(newChapterGame('ortadogu', 'france', j.seen).usedQuestionIds).toEqual(['history-e-007']);
  });
  it('sınavlı bölüm: sorular sınavdan, zorluk bölümden gelir; yıldız sayılır, genel soru listesi bozulmaz', () => {
    for (const c of CHAPTERS) for (const exam of ['kpss', 'tyt', 'ayt'] as const) {
      const g = newChapterGame(c.id, 'ottoman', [], exam);
      settleRest(g, 'tr');
      const ids = new Set(examQuestions(exam).map((q) => q.id));
      const target = attackableRegions(g, 'p0')[0];
      for (let i = 0; i < 15; i++) expect(ids.has(openStage(g, { attackerId: 'p0', regionId: target, fromId: g.players[0].capitalId!, stage: 1, siege: false }).question.id)).toBe(true);
      expect(new Set(g.usedQuestionIds).size).toBe(15);
    }
    const g = Object.assign(done('ortadogu', 6), { exam: 'kpss', usedQuestionIds: ['x'] });
    expect(recordChapter({ ...newJourney(), seen: ['history-e-007'] }, g)).toMatchObject({ stars: { ortadogu: 3 }, seen: ['history-e-007'] });
  });
  it('bozuk kayıttan yalnızca geçerli olan alınır; bölüm atlanamaz', () => {
    expect(readJourney(null)).toEqual(newJourney());
    expect(readJourney({ bannerId: 'yok', stars: 'x', seen: 5 })).toEqual(newJourney());
    expect(readJourney({ bannerId: 'russia', stars: { ortadogu: 9, avrupa: 3 }, seen: ['a', 1], exam: 'lgs' })).toEqual({ bannerId: 'russia', stars: { ortadogu: 3 }, seen: ['a'], exam: null });
    expect(readJourney({ exam: 'tyt' }).exam).toBe('tyt');
  });
});
