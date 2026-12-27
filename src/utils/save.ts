import { BANNERS } from '../data/banners';
import { CHAPTER_MAP } from '../data/journey';
import { REGION_MAP } from '../data/regions';
import { EXAMS } from '../data/questions/exam';
import type { DuelState, Exam, GameState } from '../types';

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);

/** Kayıtlı maç bu sürümün haritası ve devletleriyle uyumlu mu? Bozuk kayıt oyunu açılmaz hale getirmesin. */
export function isPlayableGame(g: unknown): g is GameState {
  if (!isObj(g) || !Array.isArray(g.players) || !isObj(g.regions) || !Array.isArray(g.log) || !Array.isArray(g.usedQuestionIds)) return false;
  if (g.chapter !== undefined && !CHAPTER_MAP[g.chapter as string]) return false;
  if (g.exam !== undefined && !EXAMS.includes(g.exam as Exam)) return false;
  const regions = g.regions;
  const ids = Object.keys(REGION_MAP);
  if (Object.keys(regions).length !== ids.length) return false;
  const players = new Set(g.players.map((p) => (isObj(p) ? p.id : null)));
  return g.players.length >= 2 && num(g.round) && num(g.maxRounds)
    && ['pickCapital', 'play', 'ended'].includes(g.phase as string)
    && num(g.currentPlayer) && !!g.players[g.currentPlayer as number]
    && g.players.every((p, i) => isObj(p) && p.id === `p${i}` && p.isBot === (i > 0) && num(p.gold) && num(p.retreats) && isObj(p.jokers)
      && BANNERS.some((b) => b.id === p.bannerId))
    && ids.every((id) => {
      const r = regions[id];
      return isObj(r) && num(r.shields) && (r.owner === null || players.has(r.owner as string));
    });
}

export function isPlayableDuel(d: unknown, g: GameState): d is DuelState {
  const has = (id: unknown) => g.players.some((p) => p.id === id);
  return isObj(d) && has(d.attackerId) && (d.defenderId === null || has(d.defenderId)) && !!REGION_MAP[d.regionId as string]
    && ['fort', 'breach', 'keep', 'storm'].includes(d.phase as string) && num(d.seconds) && Array.isArray(d.used) && Array.isArray(d.removed)
    && isObj(d.question) && Array.isArray(d.question.options) && d.question.options.length === 4;
}
