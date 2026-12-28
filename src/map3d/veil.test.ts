import { describe, expect, it } from 'vitest';
import { veilStep } from './Water';

/** Bu kare hızında perde kaç saniyede açılır? */
function opens(fps: number) {
  let [open, t] = [0, 0];
  while (open < 1) { open += veilStep(1 / fps, t * 1000); t += 1 / fps; }
  return t;
}

describe('bulut perdesi', () => {
  it('akıcı telefonda 1,9 saniyede açılır', () => { for (const fps of [30, 60, 120]) expect(opens(fps)).toBeCloseTo(1.9, 0); });
  it('çok yavaş telefonda da harita bulutun altında kalmaz', () => { for (const fps of [2, 5, 10, 15]) expect(opens(fps)).toBeLessThan(5.5); });
  it('açılıştaki tek ağır kare perdeyi atlatmaz', () => { expect(veilStep(2, 100)).toBeLessThan(0.03); });
});
