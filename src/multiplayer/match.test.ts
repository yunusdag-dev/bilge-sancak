import { expect, it } from 'vitest';
import { applyMove, botPending, createMatch, digest, replay, stepBot, uniqueBanners, type Match, type MatchConfig, type Move } from './match';
import { attackableRegions, canBuild } from '../utils/engine';
import { BANNERS } from '../data/banners';
import { JOKERS } from '../config/gameBalance';

const any = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const cfg = (seed: number, humans = 2, bots = 2): MatchConfig => ({ seed, banners: BANNERS.slice(0, humans).map((b) => b.id), bots, length: 'short', qv: 1 });

/** Sıradaki insan(lar)ın yapabileceği rastgele bir hamle. */
function choose(m: Match): [number, Move] {
  if (m.pending) return [Number(m.pending.attackerId.slice(1)), ['x', any(['assault', 'elite', 'raid'] as const)]];
  if (m.duel) {
    const open = Object.entries(m.duel.sides!).filter(([, s]) => !s.answer);
    const [id] = any(open);
    const seat = Number(id.slice(1));
    if (Math.random() < 0.3) return [seat, ['j', any(['fifty', 'time', 'swap', 'double'] as const)]];
    if (Math.random() < 0.1 && m.duel.attackerId === id && m.game.players[seat].retreats > 0) return [seat, ['r']];
    return [seat, ['q', Math.random() < 0.7 ? 1 : 0, Math.floor(Math.random() * 12000)]];
  }
  const g = m.game;
  const seat = g.currentPlayer;
  const id = g.players[seat].id;
  if (g.phase === 'pickCapital') return [seat, ['c', any(Object.keys(g.regions).filter((r) => !g.regions[r].owner))]];
  if (Math.random() < 0.2) return [seat, ['s', any(JOKERS)]];
  const mine = Object.keys(g.regions).filter((r) => canBuild(g, r));
  if (mine.length && Math.random() < 0.2) return [seat, ['b', any(mine)]];
  const targets = attackableRegions(g, id);
  if (!targets.length) return [seat, ['p']];
  const to = any(targets);
  return [seat, ['a', to, g.regions[to].hasFortress && g.players[seat].jokers.catapult ? 1 : 0]];
}

it.each([[1, 2, 0], [2, 2, 2], [3, 2, 4], [4, 3, 3], [5, 6, 0]])('seed %i (%i insan, %i bot): iki telefon her adımda aynı kalır', (seed, humans, bots) => {
  const a = createMatch(cfg(seed, humans, bots));
  const b = createMatch(cfg(seed, humans, bots));
  let steps = 0;
  while (a.game.phase !== 'ended') {
    expect(++steps).toBeLessThan(6000);
    if (botPending(a)) {
      stepBot(a, 'tr'); // yalnız bir telefon botu önceden oynatır; diğeri hamle gelince yetişir
      continue;
    }
    const [seat, mv] = choose(a);
    if (!applyMove(a, seat, mv, 'tr')) continue;
    expect(applyMove(b, seat, JSON.parse(JSON.stringify(mv)), 'en')).not.toBeNull();
    while (botPending(b) && !botPending(a)) stepBot(b, 'en');
    if (!botPending(a)) expect(digest(b)).toBe(digest(a));
  }
  while (botPending(b)) stepBot(b, 'en');
  expect(digest(b)).toBe(digest(a));
  const again = replay(a.cfg, a.log, 'tr')!;
  while (botPending(again)) stepBot(again, 'tr');
  expect(digest(again)).toBe(digest(a));
});

it('düelloda iki oyuncunun hamleleri hangi sırayla gelirse gelsin sonuç aynı', () => {
  for (let seed = 10; seed < 400; seed++) {
    const a = createMatch(cfg(seed, 2, 0));
    let guard = 0;
    while (a.game.phase !== 'ended' && !(a.duel && Object.keys(a.duel.sides!).length === 2) && guard++ < 400) applyMove(a, ...choose(a), 'tr');
    if (!a.duel || Object.keys(a.duel.sides!).length !== 2) continue;
    const b = replay(a.cfg, a.log, 'tr')!;
    const open = a.duel.sides!;
    const seats = Object.keys(open).filter((id) => !open[id].answer).map((id) => Number(id.slice(1)));
    if (seats.length < 2) continue;
    const moves = seats.map((s) => [['j', 'fifty'], ['q', 0, 3000 + s]] as Move[]);
    for (const i of [0, 1]) for (const mv of moves[i]) applyMove(a, seats[i], mv, 'tr');
    for (const mv of [0, 1]) for (const i of [1, 0]) applyMove(b, seats[i], moves[i][mv], 'tr');
    expect(digest(b)).toBe(digest(a));
    return;
  }
  throw new Error('iki insanlı düello bulunamadı');
});

it('sırası gelmeyen, bot adına veya geçersiz hamle reddedilir ve maç değişmez', () => {
  const m = createMatch(cfg(7));
  const before = digest(m);
  const seed = m.rng.s;
  for (const [seat, mv] of [[1, ['c', 'istanbul']], [2, ['c', 'istanbul']], [0, ['c', 'yok']], [0, ['p']], [0, ['q', 0, 1]], [9, ['p']]] as [number, Move][]) {
    expect(applyMove(m, seat, mv, 'tr')).toBeNull();
  }
  expect(digest(m)).toBe(before);
  expect(m.rng.s).toBe(seed);
});

it('kopan oyuncunun yerine bot oynar, dönünce geri alır', () => {
  const m = createMatch(cfg(11));
  applyMove(m, 0, ['c', 'istanbul'], 'tr');
  expect(applyMove(m, 1, ['t'], 'tr')).not.toBeNull(); // başkent seçmeden koptu
  expect(m.game.phase).toBe('play');
  expect(m.game.players[1].isBot).toBe(true);
  expect(applyMove(m, 1, ['u'], 'tr')).not.toBeNull();
  expect(m.game.players[1].isBot).toBe(false);
  expect(digest(replay(m.cfg, m.log, 'tr')!)).toBe(digest(m));
});

it('herhangi bir anda kopan ve dönen oyuncular maçı kilitlemez', () => {
  for (let seed = 500; seed < 530; seed++) {
    const a = createMatch(cfg(seed, 2, seed % 3));
    let steps = 0;
    while (a.game.phase !== 'ended') {
      expect(++steps).toBeLessThan(6000);
      const seat = Math.random() < 0.5 ? 0 : 1;
      const other = a.game.players[1 - seat];
      if (a.game.players[seat].isBot) applyMove(a, seat, ['u'], 'tr');
      else if (Math.random() < 0.08 && !other.isBot) applyMove(a, seat, ['t'], 'tr');
      if ((a.game.phase as string) === 'ended') break;
      if (botPending(a)) stepBot(a, 'tr');
      else applyMove(a, ...choose(a), 'tr');
    }
    const again = replay(a.cfg, a.log, 'tr')!;
    while (botPending(again)) stepBot(again, 'tr');
    expect(digest(again)).toBe(digest(a));
  }
});

it('aynı sancağı seçenlere farklı sancak verilir', () => {
  const out = uniqueBanners(['ottoman', 'ottoman', 'yok']);
  expect(new Set(out).size).toBe(3);
  expect(out[0]).toBe('ottoman');
});

it('kopan oyuncu geri dönünce rakibi soruyu değiştirse de düello sonuçlanır', () => {
  const m = createMatch(cfg(21));
  applyMove(m, 0, ['c', 'istanbul'], 'tr');
  applyMove(m, 1, ['c', 'paris'], 'tr');
  const near = attackableRegions(m.game, 'p0')[0];
  m.game.regions[near].owner = 'p1';
  applyMove(m, 1, ['t'], 'tr'); // koptu, yerine bot geçti
  expect(applyMove(m, 0, ['a', near, 0], 'tr')).not.toBeNull();
  expect(m.duel!.botResult).not.toBeNull();
  applyMove(m, 1, ['u'], 'tr'); // soru açıkken döndü
  expect(applyMove(m, 0, ['j', 'swap'], 'tr')).not.toBeNull();
  expect(m.duel!.botResult).not.toBeNull();
  expect(applyMove(m, 0, ['q', 1, 2000], 'tr')).not.toBeNull();
});
