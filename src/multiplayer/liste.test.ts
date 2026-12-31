/** Karşıdan gelen liste maçı baştan kurmadan işlenir; sonuç, baştan kurulmuş maçla birebir aynı olmalıdır. */
import { expect, it, vi } from 'vitest';
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
import { chooseBotCapital } from '../utils/botAI';
import { canAttack } from '../utils/engine';
import { duelOf } from '../utils/round';
import { applyMove, createMatch, digest, mergeLogs, replay, waitingFor, type Match, type Move } from './match';

const next = (m: Match, s: number, i: number): Move[] => {
  const d = duelOf(m, `p${s}`);
  if (m.game.phase === 'pickCapital') return m.game.currentPlayer === s ? [['c', chooseBotCapital(m.game, m.game.players[s])]] : [];
  if (d?.result) return [['x', 'assault']];
  if (d?.pick) return d.pick.by === `p${s}` ? [['f', '']] : [];
  if (d) return waitingFor(m, s) ? [['q', i % 4 ? 1 : 0, 3000 + i]] : [];
  const r = Object.keys(m.game.regions).filter((x) => canAttack(m.game, `p${s}`, x));
  return r.length ? [['a', r[i % r.length], 0], ['p']] : [['p']];
};

it('gelen liste geride, aynı ya da ileride olsa da sonuç baştan kurulanla aynıdır; bendeki maç bozulmaz', () => {
  const cfg = { seed: 11, banners: ['ottoman', 'habsburg', 'mamluk'], bots: 1, length: 'short' as const, qv: 5 };
  const full = createMatch(cfg);
  for (let i = 0; i < 900 && full.game.phase !== 'ended'; i++) for (const mv of next(full, i % 3, i)) if (applyMove(full, i % 3, mv, 'tr')) break;
  expect(full.log.length).toBeGreaterThan(40);
  const trust = { gone: () => true, told: {} };
  const n = full.log.length;
  for (const [mine, theirs] of [[0, n], [10, 30], [n - 5, n], [30, 10], [n, n], [n, 0]]) {
    const m = replay(cfg, full.log.slice(0, mine), 'tr')!;
    const before = digest(m);
    const got = mergeLogs(m, 0, 1, full.log.slice(0, theirs), 'tr', trust);
    expect(got).not.toBeNull();
    expect(digest(got!)).toBe(digest(replay(cfg, got!.log, 'tr')!));
    expect(got!.log.length).toBeGreaterThanOrEqual(mine);
    expect([m.log.length, digest(m)]).toEqual([mine, before]);
  }
});
