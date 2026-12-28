import { describe, expect, it } from 'vitest';
import { bladeClash, explosion, stoneCrack } from './synth';

const RATE = 48000;
const loud = (d: Float32Array, from: number, to: number) => Math.sqrt(d.slice(from * RATE, to * RATE).reduce((s, v) => s + v * v, 0) / ((to - from) * RATE));

describe('dosyasız savaş sesleri', () => {
  for (const [name, make] of Object.entries({ explosion, stoneCrack, bladeClash })) {
    it(`${name}: bozulmaz, taşmaz, sessizlikle biter`, () => {
      for (const seed of [5, 42, 79]) {
        const d = make(RATE, seed);
        expect(d.every(Number.isFinite)).toBe(true);
        expect(Math.max(...Array.from(d, Math.abs))).toBeLessThanOrEqual(1);
        expect(Math.abs(d[d.length - 1])).toBeLessThan(0.01);
        expect(loud(d, 0, 0.2)).toBeGreaterThan(loud(d, d.length / RATE - 0.2, d.length / RATE) * 4);
      }
    });
  }
  it('her tohum başka bir ses verir', () => {
    expect(explosion(RATE, 5).slice(0, 400)).not.toEqual(explosion(RATE, 42).slice(0, 400));
  });
});
