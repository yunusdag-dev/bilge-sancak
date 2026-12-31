/** Arkadaş maçında sınav modu: motor (match.ts) tarafı. */
import { expect, it } from 'vitest';
import { applyMove, createMatch, digest, PROTO, replay, type Match, type MatchConfig, type Move } from './match';
import { attackableRegions, canSettle } from '../utils/engine';
import { any, mayAct, randomMove } from './testkit';
import { duelOf } from '../utils/round';
import { BANNERS } from '../data/banners';
import { EXAMS, KINDS, examQuestions } from '../data/questions/exam';
import { bankOf, seenMask, unmask } from '../utils/seen';
import { bankVersion } from '../data/questions';
import { hash32 } from '../utils/rng';
import { DUEL_SECONDS } from '../config/gameBalance';

const cfg = (seed: number, humans = 2, bots = 1, host = 0): MatchConfig => ({ seed, banners: BANNERS.slice(0, humans).map((b) => b.id), bots, length: 'short', qv: bankVersion(), host });
const settle = (m: Match): [number, Move] => {
  const seat = m.game.currentPlayer;
  return [seat, ['c', any(Object.keys(m.game.regions).filter((r) => canSettle(m.game, `p${seat}`, r)))]];
};
function choose(m: Match): [number, Move] {
  const seat = any(m.cfg.banners.map((_, i) => i).filter((i) => mayAct(m, i)));
  return [seat, randomMove(m, seat)];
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
      const [seat, mv] = choose(a);
      const question = duelOf(a, `p${seat}`)?.question;
      if (!applyMove(a, seat, mv, 'tr')) continue;
      if (mv[0] === 'q') asked[seat] = (asked[seat] ?? 0) + 1;
      expect(applyMove(b, seat, structuredClone(mv), 'en')).not.toBeNull();
      if (mv[0] === 'q' && question) expect(allowed.has(question.id), question.id).toBe(true);
      expect(b.duels.map((d) => d.question)).toEqual(a.duels.map((d) => d.question));
      expect(digest(b)).toBe(digest(a));
    }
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
    applyMove(m, 1, ['p'], 'tr');
    expect(m.duels[0].sides!.p0.seconds).toBeGreaterThanOrEqual(DUEL_SECONDS);
    expect(!!m.duels[0].question.exams).toBe(!!exam);
    applyMove(m, 0, ['q', 1, 1000], 'tr');
    expect(!!m.reports[0]).toBe(!!exam);
  }
});

it('sınav soruları değiştiyse PROTO artırılmalı: farklı listeli iki telefon aynı odaya giremez', () => {
  const print = hash32(JSON.stringify(KINDS.map((k) => bankOf(k, bankVersion()).map((q) => [q.id, q.subject ?? q.category, q.difficulty, q.question, q.options, q.correctIndex]))));
  // Bu satır kırılırsa: match.ts içindeki PROTO'yu bir artır, sonra buraya yeni [PROTO, özet] çiftini yaz.
  expect([PROTO, print]).toEqual([20, 732563108]);
});

it('görülmüş soru haritası eksiksiz geri açılır', () => {
  for (const kind of [null, ...KINDS]) {
    const bank = bankOf(kind, bankVersion());
    const seen = bank.filter((_, i) => i % 3 === 1 || i === bank.length - 1).map((q) => q.id);
    const mask = seenMask([...seen, 'yok'], bank);
    expect(mask).toMatch(/^[\w-]{1,600}$/);
    expect(unmask(mask, bank)).toEqual(seen);
  }
});

it('iki oyuncunun önceki maçlarda gördüğü sorular odada çıkmaz; bildirimlerin geliş sırası sonucu değiştirmez', () => {
  for (const kind of [null, 'genc'] as const) {
    const bank = bankOf(kind, bankVersion());
    const [mine, his] = [0, 1].map((k) => bank.filter((_, i) => i % 4 === k).map((q) => q.id));
    const tell = (ids: string[]): Move => ['w', kind ?? '', seenMask(ids, bank)];
    const [a, b] = [createMatch(cfg(77, 2, 1)), createMatch(cfg(77, 2, 1))];
    const both = (seat: number, mv: Move) => { for (const m of [a, b]) expect(applyMove(m, seat, mv, 'tr')).not.toBeNull(); };
    if (kind) both(0, ['e', kind]);
    expect(applyMove(a, 0, tell(mine), 'tr')).not.toBeNull(); expect(applyMove(a, 1, tell(his), 'tr')).not.toBeNull();
    expect(applyMove(b, 1, tell(his), 'tr')).not.toBeNull(); expect(applyMove(b, 0, tell(mine), 'tr')).not.toBeNull();
    expect(applyMove(a, 0, tell([]), 'tr')).toBeNull(); // bir kez bildirilir
    const asked = new Set<string>();
    for (let i = 0; i < 400 && a.game.phase !== 'ended'; i++) {
      const mv = a.game.phase === 'pickCapital' ? settle(a) : choose(a);
      if (!applyMove(a, ...mv, 'tr')) continue; // jokeri yok gibi: başka hamle denenir
      expect(applyMove(b, ...mv, 'tr')).not.toBeNull();
      expect(digest(a)).toBe(digest(b));
      a.duels.filter((d) => !d.pick).forEach((d) => asked.add(d.question.id));
    }
    expect(asked.size).toBeGreaterThan(5);
    for (const id of asked) expect([...mine, ...his], id).not.toContain(id);
  }
});

it('"hepsini gördüm" diyen oyuncu soruları bildiği birkaçına indiremez', () => {
  const bank = bankOf(null, bankVersion());
  const m = createMatch(cfg(5, 2, 0));
  applyMove(m, 0, ['w', '', seenMask(bank.slice(3).map((q) => q.id), bank)], 'tr');
  applyMove(m, 1, ['w', 'genc', 'ZZZZ'], 'tr'); // başka türün haritası sayılmaz
  while (m.game.phase === 'pickCapital') applyMove(m, ...settle(m), 'tr');
  expect(m.game.usedQuestionIds.length).toBeLessThanOrEqual(bank.length / 2);
});
