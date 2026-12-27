import { describe, expect, it } from 'vitest';
import { REGIONS } from '../data/regions';
import { LANDS, parsePath, polygons, regionAt, ribbon, scatter, signedArea, solid } from './geometry';

const SQUARE = 'M0,0L10,0L10,10L0,10Z';
const HOLE = 'M3,3L3,7L7,7L7,3Z';

/** Üst yüzün yatay alanı ve yukarı bakmayan üçgen sayısı. */
function top(d: string) {
  const p = solid(parsePath(d), 0).getAttribute('position');
  let area = 0;
  let down = 0;
  for (let i = 0; i < p.count; i += 3) {
    const up = (p.getZ(i + 1) - p.getZ(i)) * (p.getX(i + 2) - p.getX(i)) - (p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i));
    if (up < -0.001) down++; // sıfır alanlı kıymıklarda yuvarlama payı
    area += up / 2;
  }
  return { area, down };
}

describe('3D harita geometrisi', () => {
  it('delikli şekli doğru üçgenler', () => {
    expect(polygons(parsePath(SQUARE + HOLE))[0].holes).toHaveLength(1);
    expect(top(SQUARE + HOLE).area).toBeCloseTo(84);
  });

  it('her bölgenin üst yüzü yukarı bakar ve alanı il sınırıyla aynıdır', () => {
    for (const r of REGIONS) {
      const { area, down } = top(r.d);
      const real = parsePath(r.d).reduce((s, x) => s + signedArea(x), 0);
      expect(down, r.id).toBe(0);
      expect(Math.abs(area - real) / real, r.id).toBeLessThan(0.005);
    }
  });

  it('duvar normalleri dışa bakar', () => {
    const g = solid(parsePath(SQUARE), 4);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < p.count; i++) { cx += p.getX(i) / p.count; cz += p.getZ(i) / p.count; }
    for (let i = 0; i < p.count; i++) {
      if (n.getY(i) === 0) expect((p.getX(i) - cx) * n.getX(i) + (p.getZ(i) - cz) * n.getZ(i)).toBeGreaterThan(0);
    }
  });

  it('dokunulan nokta doğru bölgeyi bulur', () => {
    for (const l of LANDS) for (const [x, y] of scatter(l, [-99, -99], 5)) expect(regionAt(x, y)).toBe(l.id);
    expect(regionAt(-500, -500)).toBeNull();
  });

  it('şerit köşelerde kopmaz ve sivri köşede uzamaz', () => {
    const p = ribbon(parsePath(SQUARE), 2).getAttribute('position');
    expect(p.count).toBe(24);
    for (let k = 0; k < 4; k++) { // her parçanın bittiği iç köşe, sonrakinin başladığı iç köşedir
      const [end, start] = [k * 6 + 2, ((k + 1) % 4) * 6 + 5];
      expect(p.getX(end)).toBeCloseTo(p.getX(start));
      expect(p.getZ(end)).toBeCloseTo(p.getZ(start));
    }
    expect(() => ribbon(LANDS.flatMap((l) => l.rings), 0, 15, { smooth: 5 })).not.toThrow(); // küçük adacıklar
    for (const l of LANDS) {
      const n = ribbon(l.rings, 3.4).getAttribute('position');
      for (let i = 0; i < n.count; i += 6) expect(Math.hypot(n.getX(i) - n.getX(i + 5), n.getZ(i) - n.getZ(i + 5))).toBeLessThan(3.4 * 1.5 + 0.01);
    }
  });
});
