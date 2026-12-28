/** Oyuncunun gidişatı: -1 (çok kötü) .. 0 (başa baş) .. 1 (çok iyi). Haritanın havası buna göre değişir; kurallara etkisi yoktur. */
import type { GameState } from '../types';
import { scoreOf } from '../utils/engine';

const CAPITAL_IN_DANGER = 0.4;
/** Yağmurun ve şimşeğin başladığı eşikler. */
export const RAIN_AT = -0.3;
export const STORM_AT = -0.65;

export function standing(g: GameState, bannerId?: string): number {
  if (g.phase === 'pickCapital') return 0;
  const me = g.players.find((p) => p.bannerId === bannerId);
  if (!me) return 0;
  if (!me.alive) return -1;
  const rivals = g.players.filter((p) => p !== me && p.alive).map((p) => Math.max(1, scoreOf(g, p)));
  if (!rivals.length) return 1;
  const mine = Math.max(1, scoreOf(g, me));
  const mean = rivals.reduce((a, b) => a + b, 0) / rivals.length;
  const lead = 0.45 * Math.log2(mine / mean) + 0.3 * Math.log2(mine / Math.max(...rivals));
  const home = me.capitalId ? g.regions[me.capitalId] : null;
  const danger = home && (home.breach || home.owner !== me.id) ? CAPITAL_IN_DANGER : 0;
  return Math.max(-1, Math.min(1, lead - danger));
}
