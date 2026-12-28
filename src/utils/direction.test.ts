import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = new Map<string, string>();
beforeEach(() => {
  m.clear();
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

describe('ekran yönü', () => {
  it('ilk kurulumda ve bozuk kayıtta dik durur', async () => {
    const { parseDirection, useDirection } = await import('./direction');
    expect(useDirection.getState().direction).toBe('portrait');
    expect(parseDirection('ters')).toBe('portrait');
  });

  it('seçim saklanır, sonraki açılışta hatırlanır', async () => {
    (await import('./direction')).setDirection('landscape');
    vi.resetModules();
    expect((await import('./direction')).useDirection.getState().direction).toBe('landscape');
  });

  it('depolama kapalıysa oyunu durdurmaz', async () => {
    const no = () => { throw new Error('kapalı'); };
    vi.stubGlobal('localStorage', { getItem: no, setItem: no });
    const { setDirection, useDirection } = await import('./direction');
    expect(() => setDirection('auto')).not.toThrow();
    expect(useDirection.getState().direction).toBe('auto');
  });
});
