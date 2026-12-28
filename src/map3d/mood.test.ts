/** Havanın gidişatı doğru okuması: başa baş ortada, önde olan güneşte, geride kalan fırtınada. */
import { describe, expect, it } from 'vitest';
import { REGIONS } from '../data/regions';
import { newMatchState } from '../utils/engine';
import { RAIN_AT, standing, STORM_AT } from './mood';
import { flash } from './flash';

const table = (mine: number, theirs: number) => {
  const g = newMatchState(['ottoman', 'france', 'mamluk'], 0, 'medium', 'normal');
  g.phase = 'play';
  const free = REGIONS.map((r) => r.id);
  g.players.forEach((p, i) => { p.capitalId = free[0]; for (let k = 0; k < (i ? theirs : mine); k++) g.regions[free.shift()!].owner = p.id; });
  return g;
};
describe('hava', () => {
  it('başkent seçilirken ve izleyicide nötrdür', () => {
    expect(standing({ ...table(9, 1), phase: 'pickCapital' }, 'ottoman')).toBe(0);
    expect(standing(table(9, 1), 'habsburg')).toBe(0);
  });
  it('gidişatı izler', () => {
    expect(Math.abs(standing(table(6, 6), 'ottoman'))).toBeLessThan(0.3);
    expect(standing(table(15, 4), 'ottoman')).toBeGreaterThan(0.6);
    expect(standing(table(3, 9), 'ottoman')).toBeLessThan(STORM_AT);
    expect(standing(table(8, 5), 'ottoman')).toBeGreaterThan(standing(table(6, 5), 'ottoman'));
  });
  it('başkentin suru delinince bozar', () => {
    const g = table(6, 6);
    const before = standing(g, 'ottoman');
    g.regions[g.players[0].capitalId!].breach = 'p1';
    expect(standing(g, 'ottoman')).toBeLessThan(before);
    expect(standing(g, 'ottoman')).toBeLessThan(RAIN_AT + 0.3);
  });
  it('elenen oyuncuda en karanlık, rakip kalmayınca en açık', () => {
    const g = table(5, 5);
    g.players[0].alive = false;
    expect(standing(g, 'ottoman')).toBe(-1);
    g.players[0].alive = true;
    g.players[1].alive = g.players[2].alive = false;
    expect(standing(g, 'ottoman')).toBe(1);
  });
  it('şimşek seyrek ve ölçülüdür', () => {
    const on = Array.from({ length: 9500 }, (_, i) => flash(i / 1000));
    expect(Math.max(...on)).toBeLessThanOrEqual(0.8);
    expect(on.filter((v) => v > 0).length / 9500).toBeLessThan(0.06);
  });
});
