import { describe, expect, it } from 'vitest';
import { REGION_MAP, REGIONS } from '../data/regions';
import { soilAt, soilOf, wayAt } from './march';
import { dustOf } from './Pawn';
import { SOILS } from './march';

describe('sefer yolu', () => {
  it('çıkış yerinden başlar, hedefte biter ve az kavislenir', () => {
    for (const r of REGIONS) for (const id of r.neighbors) {
      const to = REGION_MAP[id];
      const [a, b, m] = [wayAt(r, to, 0), wayAt(r, to, 1), wayAt(r, to, 0.5)];
      expect([a.x, a.y, b.x, b.y].map(Math.round)).toEqual([r.cx, r.cy, to.cx, to.cy].map(Math.round));
      const far = Math.hypot(to.cx - r.cx, to.cy - r.cy);
      expect(Math.hypot(m.x - (r.cx + to.cx) / 2, m.y - (r.cy + to.cy) / 2)).toBeLessThan(far * 0.15);
    }
  });
  it('toz bastığı toprağa göredir: kuzeyde kar, çölde kum, denizde su', () => {
    expect([soilOf('arkhangelsk'), soilOf('cairo'), soilOf('ankara'), soilOf('paris'), soilOf(null)]).toEqual(['kar', 'kum', 'toprak', 'cayir', 'su']);
    const dust = dustOf(REGION_MAP.morea, REGION_MAP.cyrenaica, (x, y) => SOILS[soilAt(x, y)]);
    expect(dust.trail.some((g) => g.tint === SOILS.su.dust)).toBe(true); // yol denizden geçer
    expect(dust.trail.every((g) => g.at < 0.1) && dust.burst.every((g) => g.at >= 0)).toBe(true);
  });
});
