/** Arkadaş maçında sınav modu: motor (match.ts) tarafı. */
import { expect, it } from 'vitest';
import { applyMove, botPending, createMatch, digest, PROTO, replay, stepBot, type Match, type MatchConfig, type Move } from './match';
import { attackableRegions, canSettle } from '../utils/engine';
import { BANNERS } from '../data/banners';
import { EXAMS, examQuestions } from '../data/questions/exam';
import { bankVersion } from '../data/questions';
import { hash32 } from '../utils/rng';
import { DUEL_SECONDS, EXAM_SECONDS } from '../config/gameBalance';

const any = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const cfg = (seed: number, humans = 2, bots = 1, host = 0): MatchConfig => ({ seed, banners: BANNERS.slice(0, humans).map((b) => b.id), bots, length: 'short', qv: bankVersion(), host });
const settle = (m: Match): [number, Move] => {
  const seat = m.game.currentPlayer;
  return [seat, ['c', any(Object.keys(m.game.regions).filter((r) => canSettle(m.game, `p${seat}`, r)))]];
};
function choose(m: Match): [number, Move] {
  if (m.game.phase === 'pickCapital') return settle(m);
  if (m.pending) return [Number(m.pending.attackerId.slice(1)), ['x', any(['assault', 'elite', 'raid'] as const)]];
  if (m.duel) {
    const seat = Number(any(Object.entries(m.duel.sides!).filter(([, s]) => !s.answer))[0].slice(1));
    if (Math.random() < 0.15) return [seat, ['j', any(['fifty', 'time', 'swap'] as const)]];
    return [seat, ['q', Math.random() < 0.65 ? 1 : 0, Math.floor(Math.random() * 15000)]];
  }
  const seat = m.game.currentPlayer;
  const targets = attackableRegions(m.game, `p${seat}`);
  return targets.length ? [seat, ['a', any(targets), 0]] : [seat, ['p']];
}

it.each(EXAMS)('%s: iki telefon maç boyunca aynı soruları görür, hepsi o sınavdandır, karneler ayrıdır', (exam) => {
  const allowed = new Set(examQuestions(exam, bankVersion()).map((q) => q.id));
  for (const humans of [2, 3]) {
    const c = cfg(700 + humans, humans);
    const a = createMatch(c), b = createMatch(c);
    for (const m of [a, b]) expect(applyMove(m, 0, ['e', exam], 'tr')).not.toBeNull();
    const asked: Record<number, number> = {};
    for (let i = 0; a.game.phase !== 'ended'; i++) {
      expect(i).toBeLessThan(6000);
      if (botPending(a)) { stepBot(a, 'tr'); continue; }
      const [seat, mv] = choose(a);
      const question = a.duel?.question;
      if (!applyMove(a, seat, mv, 'tr')) continue;
      if (mv[0] === 'q') asked[seat] = (asked[seat] ?? 0) + 1;
      expect(applyMove(b, seat, structuredClone(mv), 'en')).not.toBeNull();
      if (question) expect(allowed.has(question.id), question.id).toBe(true);
      expect(b.duel?.question).toEqual(a.duel?.question);
      if (!botPending(a)) { while (botPending(b)) stepBot(b, 'en'); expect(digest(b)).toBe(digest(a)); }
    }
    while (botPending(b)) stepBot(b, 'en');
    expect(b.reports).toEqual(a.reports);
    for (const [seat, n] of Object.entries(asked)) expect(Object.values(a.reports[Number(seat)]!).reduce((s, r) => s + r![0], 0)).toBe(n);
    const again = replay(a.cfg, a.log, 'tr')!; // kopup dönen oyuncu karnesini de geri alır
    expect(again.reports).toEqual(a.reports);
    expect(again.game.exam).toBe(exam);
  }
});

it('sınav seçimini yalnızca ev sahibi, bir kez ve oyun başlamadan yapar', () => {
  const m = createMatch(cfg(5, 2, 0, 1));
  expect(applyMove(m, 0, ['e', 'kpss'], 'tr')).toBeNull();
  expect(applyMove(m, 1, ['e', 'lgs' as never], 'tr')).toBeNull();
  expect(applyMove(m, 1, ['e', 'tyt'], 'tr')).not.toBeNull();
  expect(applyMove(m, 1, ['e', 'ayt'], 'tr')).toBeNull();
  expect(m.game.exam).toBe('tyt');
  const late = createMatch(cfg(5, 2, 0));
  while (late.game.phase === 'pickCapital') applyMove(late, ...settle(late), 'tr');
  expect(applyMove(late, 0, ['e', 'kpss'], 'tr')).toBeNull();
});

it('seçim rakibin başkent hamlesinden önce de sonra da ulaşsa maç aynıdır', () => {
  for (let seed = 1; seed < 30; seed++) {
    const a = createMatch(cfg(seed, 2, 2, 1)), b = createMatch(cfg(seed, 2, 2, 1));
    const first = settle(a);
    applyMove(a, 1, ['e', 'ayt'], 'tr'); applyMove(a, ...first, 'tr');
    applyMove(b, ...first, 'tr'); applyMove(b, 1, ['e', 'ayt'], 'tr');
    expect(digest(a)).toBe(digest(b));
    const second = settle(a);
    applyMove(a, ...second, 'tr'); applyMove(b, ...second, 'tr');
    for (let i = 0; i < 40 && a.game.phase === 'play'; i++) {
      if (botPending(a)) { stepBot(a, 'tr'); stepBot(b, 'tr'); continue; }
      const [seat, mv] = choose(a);
      if (applyMove(a, seat, mv, 'tr')) applyMove(b, seat, mv, 'tr');
      expect(digest(a)).toBe(digest(b));
    }
  }
});

it('süre sınavda uzar; genel arkadaş maçında sınav sorusu ve karne yoktur', () => {
  for (const exam of [undefined, 'kpss'] as const) {
    const m = createMatch(cfg(9, 2, 0));
    if (exam) applyMove(m, 0, ['e', exam], 'tr');
    while (m.game.phase === 'pickCapital') applyMove(m, ...settle(m), 'tr');
    applyMove(m, 0, ['a', any(attackableRegions(m.game, 'p0')), 0], 'tr');
    expect(m.duel!.sides!.p0.seconds).toBeGreaterThanOrEqual(DUEL_SECONDS + (exam ? EXAM_SECONDS : 0));
    expect(!!m.duel!.question.exams).toBe(!!exam);
    applyMove(m, 0, ['q', 1, 1000], 'tr');
    expect(!!m.reports[0]).toBe(!!exam);
  }
});

it('sınav soruları değiştiyse PROTO artırılmalı: farklı listeli iki telefon aynı odaya giremez', () => {
  const print = hash32(JSON.stringify(EXAMS.map((e) => examQuestions(e, bankVersion()).map((q) => [q.id, q.subject, q.difficulty, q.question, q.options, q.correctIndex]))));
  // Bu satır kırılırsa: match.ts içindeki PROTO'yu bir artır, sonra buraya yeni [PROTO, özet] çiftini yaz.
  expect([PROTO, print]).toEqual([7, 3578546890]);
});
