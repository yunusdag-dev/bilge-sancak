import { expect, it } from 'vitest';
import { fbm } from './noise';

it('0 ile 1 arasında kalır, kenarları birleşir, hep aynı çıkar', () => {
  const n = 64;
  const v = fbm(n, [[4, 0.6], [16, 0.4]], 11);
  expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...v)).toBeLessThanOrEqual(1);
  // Sarmada bir noktadan ötekine geçiş, içeridekinden sert değildir
  let [inner, seam] = [0, 0];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const step = Math.abs(v[y * n + x] - v[y * n + ((x + 1) % n)]);
    if (x === n - 1) seam = Math.max(seam, step); else inner = Math.max(inner, step);
  }
  expect(seam).toBeLessThanOrEqual(inner * 1.05);
  expect(fbm(n, [[4, 0.6], [16, 0.4]], 11)).toEqual(v);
});
