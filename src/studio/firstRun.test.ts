import { afterEach, describe, expect, it, vi } from 'vitest';
import { markTrailerSeen, trailerSeen } from './firstRun';

afterEach(() => vi.unstubAllGlobals());

describe('oyunun jeneriği', () => {
  it('ilk açılışta gösterilir, izlendikten sonra bir daha gösterilmez', () => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
    expect(trailerSeen()).toBe(false);
    markTrailerSeen();
    expect(trailerSeen()).toBe(true);
  });

  it('depolama kapalıysa oyunu durdurmaz ve her açılışta çıkmaz', () => {
    const no = () => { throw new Error('kapalı'); };
    vi.stubGlobal('localStorage', { getItem: no, setItem: no });
    expect(trailerSeen()).toBe(true);
    expect(markTrailerSeen).not.toThrow();
  });
});
