import { BANNERS } from '../data/banners';
import { CHAPTER_MAP } from '../data/journey';
import { REGION_MAP } from '../data/regions';
import { KINDS } from '../data/questions/exam';
import type { DuelState, GameState, Kind } from '../types';

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);

/** Kayıtlı maç bu sürümün haritası ve devletleriyle uyumlu mu? Bozuk kayıt oyunu açılmaz hale getirmesin. */
export function isPlayableGame(g: unknown): g is GameState {
  if (!isObj(g) || !Array.isArray(g.players) || !isObj(g.regions) || !Array.isArray(g.log) || !Array.isArray(g.usedQuestionIds)) return false;
  if (g.chapter !== undefined && !CHAPTER_MAP[g.chapter as string]) return false;
  if (g.exam !== undefined && !KINDS.includes(g.exam as Kind)) return false;
  const regions = g.regions;
  const ids = Object.keys(REGION_MAP);
  if (Object.keys(regions).length !== ids.length) return false;
  const players = new Set(g.players.map((p) => (isObj(p) ? p.id : null)));
  return g.players.length >= 2 && num(g.round) && num(g.maxRounds)
    && ['pickCapital', 'play', 'ended'].includes(g.phase as string)
    && isObj(g.orders) && num(g.currentPlayer) && !!g.players[g.currentPlayer as number]
    && g.players.every((p, i) => isObj(p) && p.id === `p${i}` && p.isBot === (i > 0) && num(p.gold) && num(p.retreats) && isObj(p.jokers)
      && BANNERS.some((b) => b.id === p.bannerId))
    && ids.every((id) => {
      const r = regions[id];
      return isObj(r) && num(r.shields) && (r.owner === null || players.has(r.owner as string));
    });
}

/** Savaşın ortasında kalan ama sorusu okunamayan maç, aynı turun emir aşamasından sürer. */
export function backToOrders(g: GameState): GameState {
  const { battles: _b, volley: _v, bouts: _o, taken: _t, front: _f, ...rest } = g;
  return { ...rest, orders: {} };
}

export function isPlayableDuel(d: unknown, g: GameState): d is DuelState {
  const has = (id: unknown) => g.players.some((p) => p.id === id);
  const c = isObj(d) ? d.contest : null;
  return isObj(d) && isObj(d.sides) && isObj((d.sides as Record<string, unknown>).p0) && isObj(d.bots) && Array.isArray(g.battles) && g.battles.some((b) => b.regionId === d.regionId && num(b.stage))
    && isObj(g.volley) && num(g.volley.n) && num(g.volley.seed) && Array.isArray(g.volley.fields) && (g.bouts === undefined || Array.isArray(g.bouts))
    && (d.phase !== 'contest' || (isObj(c) && Array.isArray(c.ids) && c.ids.every(has) && isObj(c.score) && isObj(c.bots) && num(c.total)))
    && (d.pick === undefined || (isObj(d.pick) && has(d.pick.by) && Array.isArray(d.pick.options)))
    && has(d.attackerId) && (d.defenderId === null || has(d.defenderId)) && !!REGION_MAP[d.regionId as string]
    && ['fort', 'breach', 'keep', 'storm', 'contest'].includes(d.phase as string) && num(d.seconds) && Array.isArray(d.used) && Array.isArray(d.removed)
    && isObj(d.question) && Array.isArray(d.question.options) && d.question.options.length === 4;
}
