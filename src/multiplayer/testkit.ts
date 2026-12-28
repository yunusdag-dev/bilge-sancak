/** Yalnızca testler: arkadaş maçında bir koltuğun yapabileceği rastgele hamle. */
import type { Match, Move } from './match';
import { attackableRegions, canBuild, canSettle } from '../utils/engine';
import { canOrder, duelOf } from '../utils/round';
import { JOKERS } from '../config/gameBalance';

export const any = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Bu koltuktan şu an hamle bekleniyor mu? */
export function mayAct(m: Match, seat: number): boolean {
  const { game: g } = m;
  const p = g.players[seat];
  if (p.isBot || g.phase === 'ended') return false;
  if (g.phase === 'pickCapital') return g.currentPlayer === seat;
  const duel = duelOf(m, p.id);
  if (duel?.pick) return duel.pick.by === p.id;
  return duel ? !!duel.result || !duel.sides![p.id].answer : canOrder(g, p.id);
}

/** Denenecek hamle; motor geçersiz bulursa (ör. jokeri yok) yeniden seçilir. */
export function randomMove(m: Match, seat: number, skill = 0.7): Move {
  const { game: g } = m;
  const id = g.players[seat].id;
  if (g.phase === 'pickCapital') return ['c', any(Object.keys(g.regions).filter((r) => canSettle(g, id, r)))];
  const duel = duelOf(m, id);
  if (duel?.result) return ['x', any(['assault', 'elite', 'raid'] as const)];
  if (duel?.pick) return ['f', any(['', ...duel.pick.options] as const)];
  if (duel) {
    if (Math.random() < 0.25) return ['j', any(['fifty', 'time', 'swap', 'double'] as const)];
    if (Math.random() < 0.08) return ['r'];
    return ['q', Math.random() < skill ? 1 : 0, Math.floor(Math.random() * 15000)];
  }
  if (Math.random() < 0.15) return ['s', any(JOKERS)];
  const mine = Object.keys(g.regions).filter((r) => canBuild(g, id, r));
  if (mine.length && Math.random() < 0.2) return ['b', any(mine)];
  const targets = attackableRegions(g, id);
  if (!targets.length || Math.random() < 0.05) return ['p'];
  const to = any(targets);
  return ['a', to, g.regions[to].hasFortress && g.players[seat].jokers.catapult ? 1 : 0];
}
