import { expect, it } from 'vitest';
import { distances } from './shore';

it('her noktanın en yakın karaya uzaklığını tam bulur', () => {
  const [w, h] = [37, 23];
  const land = new Uint8Array(w * h);
  const spots = [[3, 4], [30, 20], [18, 2], [19, 2]];
  for (const [x, y] of spots) land[y * w + x] = 1;
  const d = distances(land, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    expect(d[y * w + x]).toBeCloseTo(Math.min(...spots.map(([a, b]) => Math.hypot(a - x, b - y))), 4);
  }
});
